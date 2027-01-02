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
  private readonly routes = new Map<string, readonly string[]>();
  private readonly files = new Map<string, string | undefined>();
  private readonly folders = new Map<string, ReadonlySet<string>>();
  private readonly chains = new Map<string, readonly string[]>();

  constructor(private readonly paths: ModulePaths) {}

  /**
   * The paths of one import to the module `selected`, or none when it needs no link.
   * `candidates` gives each file that the compiler tries, in its order. The first file that
   * exists is the way. A way to another module is not the one that the compiler used, so it
   * has no path.
   *
   * A side without the link takes the next file. When that is the same module, the import
   * needs no link.
   */
  of(
    request: readonly unknown[],
    selected: string,
    candidates: () => Iterable<string>,
  ): readonly string[] {
    const key = JSON.stringify([...request, selected]);
    let route = this.routes.get(key);
    if (!route) {
      try {
        route = this.route(selected, candidates());
      } catch {
        // A way that Mokly cannot read gives no path.
        route = [];
      }
      this.routes.set(key, route);
    }
    return route;
  }

  private route(
    selected: string,
    candidates: Iterable<string>,
  ): readonly string[] {
    let route: readonly string[] | undefined;
    for (const candidate of candidates) {
      // Most imports name the real path of their module.
      if (candidate === selected) return [];
      const file = this.file(candidate);
      if (file === undefined) continue;
      const module = this.file(selected);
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
      this.files.set(
        candidate,
        this.listed(candidate) ? realFile(candidate) : undefined,
      );
    return this.files.get(candidate);
  }

  /** Whether a folder can have a path. One list is faster than a read of each absent path. */
  private listed(candidate: string): boolean {
    const folder = path.dirname(candidate);
    let names = this.folders.get(folder);
    if (!names) this.folders.set(folder, (names = entryNames(folder)));
    const name = path.basename(candidate).toLowerCase();
    // A filesystem can find another spelling of a name that is not ASCII.
    return names.has(name) || !/^[ -~]*$/.test(name);
  }

  /** The path and each path to which its links lead, until one has no link or is installed. */
  private links(file: string): readonly string[] {
    let passed = this.chains.get(file);
    if (!passed) this.chains.set(file, (passed = this.chain(file)));
    return passed;
  }

  private chain(file: string): string[] {
    return [...linkedPaths(this.paths.sourceRoot, file)].map(
      ({ file }) => file,
    );
  }
}

/** A path through a link, with that link. */
interface LinkedPath {
  file: string;
  link: string;
}

/**
 * The path `file` and each path to which its links lead, until one has no link, or is installed
 * or outside `root`.
 */
export function* linkedPaths(
  root: string,
  file: string,
): Generator<LinkedPath> {
  for (
    let passed = 0;
    passed < LINK_LIMIT && sourceFile(root, file);
    passed++
  ) {
    const next = linkedFile(root, file);
    if (!next) return;
    yield { file, link: next.link };
    file = next.file;
  }
}

/** The path to which the first link of `file` below `root` leads, or none without a link. */
function linkedFile(root: string, file: string): LinkedPath | undefined {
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
      return { file: path.join(at, ...parts.slice(index + 1)), link: entry };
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

function entryNames(folder: string): ReadonlySet<string> {
  try {
    return new Set(fs.readdirSync(folder).map((name) => name.toLowerCase()));
  } catch (error) {
    if (missingFile(error)) return new Set();
    throw error;
  }
}
