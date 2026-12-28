import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { missingFile } from "./file-digests.js";
import type { LayoutFacts } from "./layout-facts.js";
import { OutsideRootsError } from "./module-path-errors.js";
import type { ModulePaths } from "./module-paths.js";
import { inside, logical, sourceFile } from "./path-scope.js";
import type { PhysicalInputs } from "./physical-inputs.js";
import type { LayoutFile } from "./workspace-layouts.js";

type LocatedFile =
  /** A repository path on this side, which can be absent, and the path that reaches it. */
  | { kind: "source"; file: string; selected: string }
  /** A present entry of the installation, and its folder on this side. */
  | {
      kind: "installed";
      file: string;
      real: string;
      directory: string;
      named: boolean;
    }
  | { kind: "absent"; file: string; named: boolean }
  /** A path that this side does not hold, and the link that leaves the side. */
  | { kind: "outside"; link?: string };

type Located<Kind> = Extract<LocatedFile, { kind: Kind }>;

/** What one check of a path of this side found. */
export type FileProbe =
  | { kind: "file"; real: string }
  | { kind: "absent" }
  /** `vacant` is a place of this side that holds no regular file, such as a folder. */
  | { kind: "unavailable"; real: string | undefined; vacant?: boolean };

interface InstalledRead {
  layout?: LayoutFile;
  digest: string | null;
}

/** Locate files of this side by their written path, also below `node_modules`. */
export class WorkspaceFiles {
  /** The digest or the absence of each installation file that has a logical name. */
  readonly installed = new Map<string, string | null>();
  private readonly located = new Map<string, LocatedFile>();
  private readonly contents = new Map<string, InstalledRead>();
  /** The target of each path that decided a location, by the written path. */
  private readonly links = new Map<string, Map<string, string | undefined>>();

  constructor(private readonly paths: ModulePaths) {}

  locate(file: string): LocatedFile {
    let located = this.located.get(file);
    if (!located) {
      const links = new Map<string, string | undefined>();
      this.links.set(file, links);
      const follow = (path: string) => {
        links.set(path, undefined);
        const real = realPath(path);
        links.set(path, real);
        return real;
      };
      try {
        located = this.find(file, follow);
      } catch {
        located = { kind: "outside", link: file };
      }
      this.located.set(file, located);
    }
    return located;
  }

  /** Give a layout lookup the links that decided the location of a file. */
  recordLinks(file: string, facts: LayoutFacts): void {
    for (const [path, real] of this.links.get(file) ?? [])
      facts.link(path, real);
  }

  /** Read a file outside the repository sources, and record what can change it. */
  read(
    located: Exclude<LocatedFile, { kind: "source" }>,
    capture: PhysicalInputs,
    facts: LayoutFacts,
  ): LayoutFile | undefined {
    if (located.kind === "outside") {
      if (located.link !== undefined) capture.canonicalFile(located.link);
      return undefined;
    }
    const { file } = located;
    let read = this.contents.get(file);
    try {
      if (!read) {
        read =
          located.kind === "absent"
            ? this.absent(located, capture)
            : this.present(located, capture);
        this.contents.set(file, read);
      }
      return read.layout;
    } finally {
      facts.content(file, read?.digest, read?.layout?.text);
    }
  }

  private absent(
    { file, named }: Located<"absent">,
    capture: PhysicalInputs,
  ): InstalledRead {
    if (named) this.installed.set(file, null);
    if (capture.file(file, true)?.kind === "file") capture.complete = false;
    return { digest: null };
  }

  private present(
    { file, real, directory, named }: Located<"installed">,
    capture: PhysicalInputs,
  ): InstalledRead {
    if (!fs.statSync(real).isFile()) {
      recordFolder(file, capture);
      return { digest: null };
    }
    const observed = capture.file(file, true);
    const bytes = fs.readFileSync(real);
    const digest = createHash("sha256").update(bytes).digest("hex");
    if (named) this.installed.set(file, digest);
    if (observed?.kind !== "file" || observed.digest !== digest)
      capture.complete = false;
    return { layout: { directory, text: bytes.toString("utf8") }, digest };
  }

  private find(
    written: string,
    follow: (file: string) => string | undefined,
  ): LocatedFile {
    const { sourceRoot, dependencyRoots } = this.paths;
    const file = inside(sourceRoot, written)
      ? written
      : (this.mapped(written) ?? written);
    if (sourceFile(sourceRoot, file))
      return { kind: "source", file, selected: file };
    if (
      !inside(sourceRoot, file) &&
      !dependencyRoots.some((root) => inside(root, file))
    )
      return { kind: "outside" };

    const selected = this.selected(file, follow);
    const folder = packageFolder(selected);
    const linked = this.source(follow(folder));
    if (linked !== undefined && folder !== selected)
      return {
        kind: "source",
        file: path.join(linked, path.relative(folder, selected)),
        selected,
      };
    const real = follow(selected);
    const source = this.source(real);
    if (source !== undefined) return { kind: "source", file: source, selected };
    const reached = real ?? reachedPath(selected);
    if (!this.allowed(selected, reached))
      return { kind: "outside", link: selected };
    const named = this.named(reached);
    return real === undefined
      ? { kind: "absent", file: selected, named }
      : {
          kind: "installed",
          file: selected,
          real,
          directory: path.dirname(this.side(real)),
          named,
        };
  }

  /** A tracked dependency file of a Git base wins over the selected installation. */
  private selected(
    file: string,
    follow: (file: string) => string | undefined,
  ): string {
    const { sourceRoot, dependencyRoot } = this.paths;
    return dependencyRoot === undefined ||
      dependencyRoot === sourceRoot ||
      !inside(sourceRoot, file) ||
      follow(file) !== undefined
      ? file
      : path.resolve(dependencyRoot, logical(sourceRoot, file));
  }

  /** The repository path on this side of a real path outside `node_modules`. */
  private source(real: string | undefined): string | undefined {
    if (real === undefined) return undefined;
    const { sourceRoot } = this.paths;
    if (inside(sourceRoot, real))
      return sourceFile(sourceRoot, real) ? real : undefined;
    return real.split(path.sep).includes("node_modules")
      ? undefined
      : this.mapped(real);
  }

  private mapped(file: string): string | undefined {
    const root = this.paths.repositoryRoots.find((root) => inside(root, file));
    return root && path.resolve(this.paths.sourceRoot, logical(root, file));
  }

  /** A link can lead to its own `node_modules` folder or to a selected root. */
  private allowed(selected: string, real: string): boolean {
    const { sourceRoot, dependencyRoot, dependencyRoots } = this.paths;
    if (dependencyRoot !== sourceRoot && inside(sourceRoot, real)) return true;
    const own = this.paths.dependencyDirectory(selected);
    const roots = [own === undefined ? undefined : reachedPath(own)];
    return [...roots, ...dependencyRoots].some(
      (root) => root !== undefined && inside(root, real),
    );
  }

  /**
   * Whether a file can be a named input. A nested `node_modules` folder can be
   * a link to a folder that has no logical name.
   */
  private named(real: string): boolean {
    try {
      this.paths.location(real);
      return true;
    } catch (error) {
      if (error instanceof OutsideRootsError) return false;
      throw error;
    }
  }

  private side(real: string): string {
    const { sourceRoot, dependencyRoot } = this.paths;
    return dependencyRoot !== undefined &&
      !inside(sourceRoot, real) &&
      inside(dependencyRoot, real)
      ? path.resolve(sourceRoot, logical(dependencyRoot, real))
      : real;
  }
}

/**
 * A folder can become a file, and a file that it holds then disappears. The
 * evidence of a Serve edit accepts no folder list. A folder that gives no proof
 * ends the reuse, and the lookup goes on to its next candidate.
 */
export function recordFolder(folder: string, capture: PhysicalInputs): void {
  let held: string | undefined;
  try {
    held = fs
      .readdirSync(folder, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map(({ name }) => name)
      .sort()[0];
  } catch {
    capture.complete = false;
    return;
  }
  if (held === undefined) capture.directory(folder);
  else if (capture.canonicalFile(path.join(folder, held)) === undefined)
    capture.complete = false;
}

/** The folder of the innermost package on a path below `node_modules`. */
function packageFolder(file: string): string {
  const parts = file.split(path.sep);
  const name = parts.lastIndexOf("node_modules") + 1;
  return parts
    .slice(0, name + (parts[name]?.startsWith("@") ? 2 : 1))
    .join(path.sep);
}

function realPath(file: string): string | undefined {
  try {
    return fs.realpathSync.native(file);
  } catch (error) {
    if (missingFile(error)) return undefined;
    throw error;
  }
}

/** The real path of a file, or the path that it would have in its nearest existing folder. */
function reachedPath(file: string): string {
  const parent = path.dirname(file);
  return (
    realPath(file) ??
    (parent === file
      ? file
      : path.join(reachedPath(parent), path.basename(file)))
  );
}
