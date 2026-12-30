import fs from "node:fs";
import path from "node:path";

import { missingFile } from "./file-digests.js";
import type { ModulePaths } from "./module-paths.js";
import { inside, sourceFile } from "./path-scope.js";

/** The operating systems stop at a similar count. */
const LINK_LIMIT = 40;

/**
 * The paths through a symbolic link of the repository by which imports reach their modules.
 * A compiler gives only the real path of a module, so each import repeats the lookup.
 */
export class LinkRoutes {
  private readonly written = new Set<string>();
  private readonly known = new Set<string>();
  private readonly files = new Map<string, string | undefined>();
  private readonly chains = new Map<string, readonly string[]>();

  constructor(private readonly paths: ModulePaths) {}

  /** The sorted logical names of the paths. */
  get names(): string[] {
    return [...this.written].map((file) => this.paths.name(file)).sort();
  }

  /**
   * Record the way of one import to the module `selected`. `candidates` gives each file that
   * the compiler tries, in its order. The first file that exists is the way. A way to another
   * module is not the one that the compiler used, so it records nothing.
   *
   * A side without the link takes the next file. When that is the same module, the import
   * needs no link and records nothing. `used` is asked last, because most imports use no link.
   */
  add(
    request: readonly unknown[],
    selected: string,
    candidates: () => Iterable<string>,
    used: () => boolean = () => true,
  ): void {
    const key = JSON.stringify([...request, selected]);
    if (this.known.has(key)) return;
    this.known.add(key);
    try {
      const links = this.route(selected, candidates());
      if (!links.length) return;
      if (used()) for (const file of links) this.written.add(file);
      else this.known.delete(key);
    } catch {
      // A way that Mokly cannot read gives no path.
    }
  }

  private route(
    selected: string,
    candidates: Iterable<string>,
  ): readonly string[] {
    const tried: string[] = [];
    for (const candidate of candidates) {
      // An import that names the real path needs no link, and most imports do.
      if (candidate === selected) return [];
      tried.push(candidate);
    }
    const module = this.file(selected);
    let route: readonly string[] | undefined;
    for (const candidate of tried) {
      const file = this.file(candidate);
      if (file === undefined) continue;
      const links = this.links(candidate);
      if (route && links.length) continue;
      if (route) return file === module ? [] : route;
      if (file !== module || !links.length) return [];
      route = links;
    }
    return route ?? [];
  }

  /** The real path of a file, or nothing for a folder and an absent path. */
  private file(candidate: string): string | undefined {
    if (!this.files.has(candidate))
      this.files.set(candidate, realFile(candidate));
    return this.files.get(candidate);
  }

  /** The path and each path to which its links lead, until one has no link or is installed. */
  private links(file: string): readonly string[] {
    let passed = this.chains.get(file);
    if (!passed) this.chains.set(file, (passed = this.chain(file)));
    return passed;
  }

  private chain(file: string): string[] {
    const { sourceRoot } = this.paths;
    const passed: string[] = [];
    while (passed.length < LINK_LIMIT && sourceFile(sourceRoot, file)) {
      const next = linkedFile(sourceRoot, file);
      if (next === undefined) break;
      passed.push(file);
      file = next;
    }
    return passed;
  }
}

/** The path to which the first link of `file` below `root` leads, or none without a link. */
function linkedFile(root: string, file: string): string | undefined {
  const parts = path.relative(root, file).split(path.sep);
  let folder = root;
  for (const [index, part] of parts.entries()) {
    const entry = path.join(folder, part);
    if (fs.lstatSync(entry).isSymbolicLink()) {
      const target = path.resolve(folder, fs.readlinkSync(entry));
      // A link can write the source root in another form.
      const at = inside(root, target)
        ? target
        : path.join(
            fs.realpathSync.native(path.dirname(target)),
            path.basename(target),
          );
      return path.join(at, ...parts.slice(index + 1));
    }
    folder = entry;
  }
  return undefined;
}

function realFile(file: string): string | undefined {
  try {
    return fs.statSync(file, { throwIfNoEntry: false })?.isFile()
      ? fs.realpathSync.native(file)
      : undefined;
  } catch (error) {
    if (missingFile(error)) return undefined;
    throw error;
  }
}
