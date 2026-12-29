import path from "node:path";

import { inside, sourceFile } from "./path-scope.js";
import {
  folderNames,
  pathContent,
  treeContents,
} from "./storybook-main-folders.js";
import type { PathContent } from "./storybook-main-folders.js";
import type { MainMessage } from "./storybook-main-reads.js";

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

  constructor(root: string, post: (message: MainMessage) => void) {
    this.#root = root;
    this.#post = post;
  }

  /** The first read of a file in a folder that the load changed shows what the load left there. */
  see(file: string): void {
    if (this.#seen.has(file)) return;
    this.#seen.add(file);
    if ([...this.#folders].some((folder) => inside(folder, file)))
      this.#left([file]);
  }

  /** The load changes `files` next. When `made` is true, it only makes missing folders there. */
  before(files: readonly string[], made = false): void {
    const found = new Map<string, PathContent>();
    const keep = (file: string, content: PathContent) => {
      if (this.#found.has(file)) return;
      this.#found.add(file);
      found.set(file, content);
    };
    const changed = new Set(files);
    for (const file of changed) {
      if (!sourceFile(this.#root, file)) continue;
      const folder = path.dirname(file);
      const names = this.#found.has(folder) ? undefined : folderNames(folder);
      if (names) keep(folder, names);
      for (const [name, content] of treeContents(file)) keep(name, content);
    }
    if (found.size > 0) this.#post({ kind: "found", contents: found });
    if (!made) this.#post({ kind: "write", files: [...changed] });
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
    this.#left(changed);
    const below = (file: string) =>
      changed.some(
        (folder) => this.#folders.has(folder) && inside(folder, file),
      );
    this.#left([...this.#seen].filter(below));
  }

  #left(files: readonly string[]): void {
    const contents = new Map<string, PathContent>();
    for (const file of files) {
      const content = pathContent(file);
      if (typeof content !== "string") this.#folders.add(file);
      const known =
        content instanceof Set && sourceFile(this.#root, file)
          ? treeContents(file)
          : content === undefined
            ? []
            : [[file, content] as const];
      for (const [name, state] of known) {
        contents.set(name, state);
        this.#found.add(name);
        if (typeof state === "string") this.#seen.add(name);
      }
    }
    this.#post({ kind: "left", contents });
  }
}
