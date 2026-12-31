import fs from "node:fs";
import path from "node:path";

import type { FolderLink as GeneratedFolderLink } from "../generated/sidecar/FolderLink.js";
import type { MainLoad } from "../generated/sidecar/MainLoad.js";
import type { WrittenFile } from "../generated/sidecar/WrittenFile.js";

import { fileDigest } from "./file-digests.js";
import { pathState } from "./file-states.js";
import { inside, logical, sourceFile } from "./path-scope.js";
import {
  mergeStorybookInputs,
  observeStorybookInput,
} from "./storybook-inputs.js";
import type { StorybookInputs } from "./storybook-inputs.js";
import {
  folderNames,
  isFolderLink,
  pathContent,
  remadeSince,
  treeContents,
} from "./storybook-main-folders.js";
import type { FolderLink, PathContent } from "./storybook-main-folders.js";
import type { MainMessage } from "./storybook-main-messages.js";
import {
  changedSince,
  goneFrom,
  linked,
  physical,
} from "./storybook-main-paths.js";
import { changedFolders } from "./storybook-main-walk-changes.js";
import type { FolderChanges } from "./storybook-main-walk-changes.js";
import { walkedContent } from "./storybook-main-walk.js";
import type { FolderWalk } from "./storybook-main-walk.js";

/** The files of one load, kept outside its worker so that they outlive it. */
export class MainReads {
  readonly #inputs: StorybookInputs = new Map();
  readonly #whole: StorybookInputs = new Map();
  readonly #before: StorybookInputs = new Map();
  readonly #written = new Set<string>();
  readonly #found = new Map<string, PathContent>();
  readonly #left = new Map<string, PathContent>();
  readonly #started = Date.now();
  /** The folders before the first process or thread of the load. */
  walk: FolderWalk | undefined;
  #helped = false;
  #running = 0;

  add(message: Exclude<MainMessage, { kind: "result" }>): void {
    if (message.kind === "input")
      this.#read(this.#inputs, message.file, message.digest);
    else if (message.kind === "read")
      for (const file of message.files)
        this.#read(this.#whole, file, message.digest);
    else if (message.kind === "write")
      for (const file of message.files) {
        this.#written.add(file);
        // A path below that the load left before can be gone after this change.
        for (const left of this.#left.keys())
          if (inside(file, left)) {
            this.#written.add(left);
            this.#left.delete(left);
          }
      }
    else if (message.kind === "found") {
      // Later, a process or a thread can have changed the path first.
      if (!this.#helped)
        for (const [file, content] of message.contents)
          this.#found.set(file, content);
    } else if (message.kind === "walk") this.walk = message.walk;
    else if (message.kind === "left")
      for (const [file, content] of message.contents)
        this.#leave(file, content);
    else {
      this.#helped = true;
      this.#running += message.running ? 1 : -1;
    }
  }

  #read(inputs: StorybookInputs, file: string, digest: string | null): void {
    observeStorybookInput(inputs, file, digest);
    if (!this.#changed(file, new Set([digest])))
      observeStorybookInput(this.#before, file, digest);
  }

  /** Whether a process of the load runs now. */
  get running(): boolean {
    return this.#running > 0;
  }

  /** All files. The first version of a file that the load opened is that of the open. */
  inputs(): StorybookInputs {
    mergeStorybookInputs(this.#inputs, this.#whole);
    return new Map(
      [...this.#inputs].sort(([left], [right]) =>
        left < right ? -1 : left > right ? 1 : 0,
      ),
    );
  }

  /**
   * The files that the load did not change itself. A process of the load that
   * still runs can change each file later.
   */
  unwrittenInputs(): StorybookInputs {
    if (this.running) return new Map();
    const inputs = this.inputs();
    for (const [file, versions] of inputs)
      if (this.#changed(file, versions)) inputs.delete(file);
    return inputs;
  }

  /** Keep what the load left at `file`, also as a name in the folder above it. */
  #leave(file: string, content: PathContent): void {
    const names = this.#left.get(path.dirname(file));
    if (names instanceof Set) {
      if (content === null) names.delete(path.basename(file));
      else names.add(path.basename(file));
    }
    this.#left.set(file, content);
  }

  /**
   * What the load left at the paths that it changed. The state of a path that is missing here is
   * known only at the end of the load.
   */
  #kept(root: string, changes?: FolderChanges): Map<string, PathContent> {
    if (!this.#helped) {
      for (const file of this.#written)
        if (!this.#left.has(file)) {
          const content = pathContent(file);
          if (typeof content === "string" || isFolderLink(content))
            this.#leave(file, content);
        }
      return this.#left;
    }
    // A process or a thread can change each path after the call that is known.
    const folders = new Set(this.#written);
    for (const [file, content] of this.#left)
      if (content instanceof Set) folders.add(file);
    for (const file of this.#inputs.keys())
      for (
        let folder = path.dirname(file);
        folder !== root && inside(root, folder);
        folder = path.dirname(folder)
      )
        if (!folders.has(folder) && remadeSince(folder, this.#started))
          folders.add(folder);
    const contents = new Map(changes?.contents);
    for (const folder of folders) {
      if (sourceFile(root, folder) && folderNames(folder))
        for (const [file, content] of treeContents(folder))
          contents.set(file, content);
      const link = pathContent(folder);
      if (isFolderLink(link)) contents.set(folder, link);
    }
    return contents;
  }

  /**
   * What the load read in `root`, and the files and folders there that it changed itself,
   * as it left them. Take it after the worker ended. Without it, Serve cannot
   * tell such a change from an edit.
   */
  async load(root: string): Promise<MainLoad> {
    const inputs = this.inputs();
    const changes =
      this.walk && (await changedFolders(this.walk, root, this.#started));
    const kept = this.#kept(root, changes);
    const written: WrittenFile[] = [];
    const links: string[] = [];
    const folders: MainLoad["folders"] = {};
    const folderLinks: NonNullable<MainLoad["folderLinks"]> = {};
    const files = new Set(this.#written);
    for (const [file, versions] of inputs)
      if (this.#changed(file, versions)) files.add(file);
    for (const [file, content] of kept)
      if ((content !== null || this.#helped) && file !== root) files.add(file);
    if (!this.#helped)
      for (const [file, content] of this.#found)
        if (content !== null && goneFrom(path.dirname(file), file))
          files.add(file);
    for (const file of files) {
      if (!inside(root, file)) continue;
      const left = kept.get(file);
      if (left instanceof Set) {
        folders[logical(root, file)] = [...left].sort();
        continue;
      }
      if (isFolderLink(left)) {
        folderLinks[logical(root, file)] = this.#leading(file, left, kept);
        continue;
      }
      const now = pathState(file);
      if (now === null && fs.existsSync(file)) continue;
      const digest = await fileDigest(file).catch(() => undefined);
      if (digest === undefined) continue;
      if (digest !== null && linked(file)) links.push(logical(root, file));
      const state = left === undefined ? now : left;
      // Another program can change the file after the load left it.
      const same = pathState(file) === state;
      written.push({
        path: logical(root, file),
        digest: same ? digest : null,
        state,
      });
    }
    const reads = [...inputs.keys()].filter((file) => inside(root, file));
    return {
      sourceRoot: root,
      inputs: Object.fromEntries(
        reads.map((file) => [
          logical(root, file),
          [...(this.#before.get(file) ?? [])],
        ]),
      ),
      written,
      links,
      folders,
      found: this.#foundAt(root, files),
      folderLinks,
      entries: Object.fromEntries(
        [...(changes?.entries ?? [])].map(([folder, entries]) => [
          logical(root, folder),
          entries,
        ]),
      ),
    };
  }

  /** What the load found at each of `files` in `root` before it first changed them. */
  #foundAt(root: string, files: ReadonlySet<string>): MainLoad["found"] {
    const found: MainLoad["found"] = {};
    if (this.#helped && !this.walk) return found;
    for (const file of files) {
      const content = this.#foundContent(file);
      if (content !== undefined && inside(root, file))
        found[logical(root, file)] =
          content instanceof Set ? [...content].sort() : content;
    }
    return found;
  }

  #foundContent(file: string): PathContent | undefined {
    const content = this.#found.get(file);
    return content === undefined && this.walk
      ? walkedContent(this.walk, file)
      : content;
  }

  /**
   * The link at `file`, with a mark when the load made the folder behind it too. The next load
   * makes another one there, which is no edit.
   */
  #leading(
    file: string,
    link: FolderLink,
    kept: ReadonlyMap<string, PathContent>,
  ): GeneratedFolderLink {
    const real = physical(path.resolve(path.dirname(file), link.target));
    const content = kept.get(real);
    if (content === null) return { ...link, folder: "" };
    let made = content instanceof Set;
    if (this.#helped && !this.#written.has(real)) {
      const found = this.walk && walkedContent(this.walk, file);
      const same = isFolderLink(found) && found.folder === link.folder;
      made = !same && (made || remadeSince(real, this.#started));
    }
    if (!made) return link;
    const now = pathContent(file);
    const held = isFolderLink(now) && now.target === link.target;
    return { ...(held ? now : link), made };
  }

  /**
   * Whether the load changed a file that it read, or a link or a folder on the
   * way to it. When the load ran a process or a thread, each file that changed
   * since the start of the load counts.
   */
  #changed(file: string, versions: ReadonlySet<string | null>): boolean {
    if (this.#helped && changedSince(file, this.#started, versions))
      return true;
    if (this.#written.size === 0) return false;
    const written = (name: string): boolean =>
      this.#written.has(name) ||
      (name !== path.dirname(name) && written(path.dirname(name)));
    return written(file) || written(physical(file));
  }
}
