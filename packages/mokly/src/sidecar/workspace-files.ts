import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { missingFile } from "./file-digests.js";
import type { ModulePaths } from "./module-paths.js";
import { inside, logical, sourceFile } from "./path-scope.js";
import type { PhysicalInputs } from "./physical-inputs.js";
import type { LayoutFile } from "./workspace-layouts.js";

type LocatedFile =
  /** A repository path on this side, which can be absent, and the path that reaches it. */
  | { kind: "source"; file: string; selected: string }
  /** A present entry of the installation, and its folder on this side. */
  | { kind: "installed"; file: string; real: string; directory: string }
  | { kind: "absent"; file: string }
  /** A path that this side does not hold. */
  | { kind: "outside" };

/** Locate files of this side by their written path, also below `node_modules`. */
export class WorkspaceFiles {
  /** The digest or the absence of each file that a read found in the installation. */
  readonly installed = new Map<string, string | null>();
  private readonly located = new Map<string, LocatedFile>();
  private readonly contents = new Map<string, LayoutFile | undefined>();

  constructor(private readonly paths: ModulePaths) {}

  locate(file: string): LocatedFile {
    let located = this.located.get(file);
    if (!located) {
      located = this.find(file);
      this.located.set(file, located);
    }
    return located;
  }

  /** Read a file outside the repository sources, and record what can change it. */
  read(
    located: Exclude<LocatedFile, { kind: "source" }>,
    capture: PhysicalInputs,
  ): LayoutFile | undefined {
    if (located.kind === "outside") {
      capture.complete = false;
      return undefined;
    }
    const { file } = located;
    if (!this.contents.has(file))
      this.contents.set(
        file,
        located.kind === "absent"
          ? this.absent(file, capture)
          : this.present(file, located.real, located.directory, capture),
      );
    return this.contents.get(file);
  }

  private absent(file: string, capture: PhysicalInputs): undefined {
    this.installed.set(file, null);
    if (capture.file(file, true)?.kind !== "absent") capture.complete = false;
  }

  private present(
    file: string,
    real: string,
    directory: string,
    capture: PhysicalInputs,
  ): LayoutFile | undefined {
    if (!fs.statSync(real).isFile()) {
      // A folder can become a file. A file that it holds shows this change.
      const manifest = capture.file(path.join(file, "package.json"));
      if (manifest?.kind !== "file") capture.directory(file);
      return undefined;
    }
    const bytes = fs.readFileSync(real);
    const digest = createHash("sha256").update(bytes).digest("hex");
    this.installed.set(file, digest);
    const observed = capture.file(file, true);
    if (observed?.kind !== "file" || observed.digest !== digest)
      capture.complete = false;
    return { directory, text: bytes.toString("utf8") };
  }

  private find(written: string): LocatedFile {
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

    const selected = this.selected(file);
    const folder = packageFolder(selected);
    const linked = this.source(realPath(folder));
    if (linked !== undefined && folder !== selected)
      return {
        kind: "source",
        file: path.join(linked, path.relative(folder, selected)),
        selected,
      };
    const real = realPath(selected);
    if (real === undefined) return { kind: "absent", file: selected };
    const source = this.source(real);
    if (source !== undefined) return { kind: "source", file: source, selected };
    return this.allowed(selected, real)
      ? {
          kind: "installed",
          file: selected,
          real,
          directory: path.dirname(this.side(real)),
        }
      : { kind: "outside" };
  }

  /** A tracked dependency file of a Git base wins over the selected installation. */
  private selected(file: string): string {
    const { sourceRoot, dependencyRoot } = this.paths;
    return dependencyRoot === undefined ||
      dependencyRoot === sourceRoot ||
      !inside(sourceRoot, file) ||
      realPath(file) !== undefined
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
    const roots = [own === undefined ? undefined : realPath(own)];
    return [...roots, ...dependencyRoots].some(
      (root) => root !== undefined && inside(root, real),
    );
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
