import path from "node:path";

import { inside, sourceFile } from "./path-scope.js";
import {
  folderNames,
  pathContent,
  treeContents,
} from "./storybook-main-folders.js";
import type { PathContent } from "./storybook-main-folders.js";
import { physical } from "./storybook-main-reads.js";
import type { MainMessage } from "./storybook-main-reads.js";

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
  /** The paths whose content before the first change of the load is known. */
  readonly #found = new Set<string>();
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
    this.#found.add(folder);
    this.#post({ kind: "found", contents: new Map([[folder, null]]) });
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
   * they are, so only the end of the copy shows what it changed.
   */
  beforeCopy(files: readonly string[]): void {
    const target = mergeTarget(files);
    if (target === undefined) {
      this.before(files);
      return;
    }
    this.#find([target]);
    const merge = this.#merges.get(target);
    if (merge) merge.running++;
    else
      this.#merges.set(target, {
        before: new Map(treeContents(target)),
        running: 1,
      });
  }

  afterCopy(files: readonly string[]): void {
    const target = files.map(physical).find((file) => this.#merges.has(file));
    const merge = target === undefined ? undefined : this.#merges.get(target);
    if (target === undefined || !merge) {
      this.after(files);
      return;
    }
    if (--merge.running === 0) this.#merges.delete(target);
    const changed = new Map<string, PathContent>();
    for (const [file, content] of treeContents(target)) {
      const last = merge.before.get(file);
      const same =
        content instanceof Set
          ? last instanceof Set && last.size > 0
          : last === content;
      if (!same) changed.set(file, content);
    }
    this.#post({ kind: "write", files: [...changed.keys()] });
    this.#left(changed);
  }

  /** Keep what is at `files` and below them, unless the load changed a path before. */
  #find(files: readonly string[]): void {
    const found = new Map<string, PathContent>();
    const keep = (file: string, content: PathContent) => {
      if (this.#found.has(file)) return;
      this.#found.add(file);
      found.set(file, content);
    };
    for (const file of new Set(files)) {
      if (!sourceFile(this.#root, file)) continue;
      const folder = path.dirname(file);
      const names = this.#found.has(folder) ? undefined : folderNames(folder);
      if (names) keep(folder, names);
      for (const [name, content] of treeContents(file)) keep(name, content);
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
      this.#found.add(file);
    }
    this.#post({ kind: "left", contents });
  }
}

/** The real folder with entries at the path of a copy. */
function mergeTarget(files: readonly string[]): string | undefined {
  return files.map(physical).find((file) => folderNames(file)?.size);
}
