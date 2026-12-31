import path from "node:path";

import { inside, sourceFile } from "./path-scope.js";
import {
  copiedContents,
  folderNames,
  pathContent,
  sameContent,
  treeContents,
} from "./storybook-main-folders.js";
import type { PathContent } from "./storybook-main-folders.js";
import type { MainMessage } from "./storybook-main-messages.js";
import { physical } from "./storybook-main-paths.js";

/** A folder with entries before the first of the running copies into it. */
interface Merge {
  before: ReadonlyMap<string, PathContent>;
  running: number;
}

/** Follows what the calls of one `main.*` load change, in its worker. */
export class MainChanges {
  readonly #root: string;
  readonly #post: (message: MainMessage) => void;
  /** The files whose state the parent has since the load changed a folder above them. */
  readonly #seen = new Set<string>();
  /** The paths that the load changed and that held no file then. */
  readonly #folders = new Set<string>();
  /** What each path held before the first change of the load, when it is known. */
  readonly #found = new Map<string, PathContent | undefined>();
  readonly #merges = new Map<string, Merge>();

  constructor(root: string, post: (message: MainMessage) => void) {
    this.#root = root;
    this.#post = post;
  }

  /** The first read of a file in a folder that the load changed shows what the load left there. */
  see(file: string): void {
    if (this.#seen.has(file)) return;
    this.#seen.add(file);
    if ([...this.#folders].some((folder) => inside(folder, file)))
      this.#left(new Map([[file, pathContent(file)]]));
  }

  /** The load changes `files` next, with each path below them. */
  before(files: readonly string[]): void {
    this.#find(files);
    this.#post({ kind: "write", files: [...new Set(files)] });
  }

  /** The load makes the missing folders `files` next. Until then, it changed nothing there. */
  beforeMake(files: readonly string[]): void {
    this.#find(files);
  }

  /** The load made a folder at `folder`, where nothing was before. */
  made(folder: string): void {
    if (this.#found.has(folder)) return;
    this.#keep([[folder, null]]);
    this.after([folder]);
  }

  /** The load changed `files`, or tried to. */
  after(files: readonly string[]): void {
    const changed = [...new Set(files)];
    this.#leftBelow(changed);
    const below = (file: string) =>
      changed.some(
        (folder) => this.#folders.has(folder) && inside(folder, file),
      );
    this.#leftBelow([...this.#seen].filter(below));
  }

  /**
   * The load copies to `files` next. A copy into a folder with entries leaves the other entries as
   * they are, so only the end of the copy shows what it changed. A path that `source` does not
   * have is no part of the copy. A file that the load read counts as changed.
   */
  beforeCopy(files: readonly string[], source: string): void {
    const target = mergeTarget(files);
    if (target === undefined) {
      this.before(files);
      return;
    }
    const entries = [...copiedContents(source, target)];
    this.#keep(entries);
    const merge = this.#merges.get(target);
    if (merge) merge.running++;
    else
      this.#merges.set(target, {
        before: new Map(entries),
        running: 1,
      });
  }

  afterCopy(files: readonly string[], source: string): void {
    const target = files.map(physical).find((file) => this.#merges.has(file));
    const merge = target === undefined ? undefined : this.#merges.get(target);
    if (target === undefined || !merge) {
      this.after(files);
      return;
    }
    if (--merge.running === 0) this.#merges.delete(target);
    const changed = new Map<string, PathContent>();
    for (const [file, content] of copiedContents(source, target)) {
      const last = merge.before.get(file);
      const same =
        content instanceof Set
          ? last instanceof Set && last.size > 0
          : sameContent(last, content) && !this.#seen.has(file);
      if (!same) changed.set(file, content);
    }
    this.#post({ kind: "write", files: [...changed.keys()] });
    this.#left(changed);
  }

  /** Keep what is at `files` and below them. */
  #find(files: readonly string[]): void {
    for (const file of new Set(files)) {
      if (!sourceFile(this.#root, file)) continue;
      const folder = path.dirname(file);
      const names = this.#found.has(folder) ? undefined : folderNames(folder);
      if (names) this.#keep([[folder, names]]);
      this.#keep(treeContents(file));
    }
  }

  /** Keep each of `contents`, unless the load changed its path before. */
  #keep(contents: Iterable<[string, PathContent]>): void {
    const found = new Map<string, PathContent>();
    for (const [file, content] of contents) {
      if (this.#found.has(file)) continue;
      this.#found.set(file, content);
      found.set(file, content);
    }
    if (found.size > 0) this.#post({ kind: "found", contents: found });
  }

  #leftBelow(files: readonly string[]): void {
    const contents = new Map<string, PathContent | undefined>();
    for (const file of files) {
      const content = pathContent(file);
      contents.set(file, content);
      if (content instanceof Set && sourceFile(this.#root, file))
        for (const [name, state] of treeContents(file))
          contents.set(name, state);
    }
    this.#left(contents);
  }

  #left(files: ReadonlyMap<string, PathContent | undefined>): void {
    const contents = new Map<string, PathContent>();
    for (const [file, content] of files) {
      if (typeof content === "string") this.#seen.add(file);
      else this.#folders.add(file);
      if (content === undefined) continue;
      contents.set(file, content);
      // A path of a folder that the load made was not there before, also when no call named it.
      const folder = this.#found.get(path.dirname(file));
      if (folder === null || (folder && !hasName(folder, file)))
        this.#keep([[file, null]]);
      if (!this.#found.has(file)) this.#found.set(file, undefined);
    }
    this.#post({ kind: "left", contents });
  }
}

function hasName(folder: PathContent, file: string): boolean {
  return folder instanceof Set && folder.has(path.basename(file));
}

/** The real folder with entries at the path of a copy. */
function mergeTarget(files: readonly string[]): string | undefined {
  return files.map(physical).find((file) => folderNames(file)?.size);
}
