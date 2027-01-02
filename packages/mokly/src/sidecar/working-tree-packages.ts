import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import { uncommittable } from "./ignored-files.js";
import type { ModulePaths } from "./module-paths.js";
import type { PackageLocation } from "./package-lookup.js";
import { inside, logical } from "./path-scope.js";
import { PhysicalInputs } from "./physical-inputs.js";
import { ownerPackage } from "./postcss-package-copy.js";
import { bareSpecifier, packageName } from "./specifier.js";
import { realFile, repositoryRoot } from "./working-tree-evidence.js";
import { readWorkingFile } from "./working-tree-reads.js";

export interface Request {
  specifier: string;
  /** The file that Node selects for the specifier. */
  file: string;
  importer: string;
}

export interface WorkingFile {
  root: string;
  file: string;
  /** The workspace package that the import names, when the base has it too. */
  owner: PackageLocation | undefined;
}

/** A file of the working tree, or nothing for a file of this side or of an installed package. */
export function working(
  paths: ModulePaths,
  request: Request,
): WorkingFile | undefined {
  const file = realFile(request.file);
  if (inside(paths.sourceRoot, file) || paths.dependencyDirectory(file)) return;
  const root = repositoryRoot(paths, file);
  return root === undefined
    ? undefined
    : { root, file, owner: namedOwner(paths, root, file, request) };
}

/** The workspace package of `file` when the request names a package, also by a `#` name. */
function namedOwner(
  paths: ModulePaths,
  root: string,
  file: string,
  { specifier, importer }: Request,
): PackageLocation | undefined {
  const bare = bareSpecifier(specifier) && !path.isAbsolute(specifier);
  if (!bare && !specifier.startsWith("#")) return;
  let owner = ownerPackage(new PhysicalInputs(), path.dirname(file));
  const named =
    bare && importer && linkedPackage(importer, packageName(specifier));
  // A build can have a manifest of its own, which no commit has.
  while (owner) {
    const own = path.join(owner.directory, "package.json");
    if (fs.existsSync(sideFile(paths, root, own)) || !uncommittable(root, own))
      break;
    const outer = ownerPackage(
      new PhysicalInputs(),
      path.dirname(owner.directory),
    );
    if (
      !outer ||
      !inside(root, outer.directory) ||
      !(
        outer.directory === named ||
        String(outer.manifest.values("name")[0]) ===
          String(owner.manifest.values("name")[0])
      )
    )
      break;
    owner = outer;
  }
  if (bare || !owner) return owner;
  const parent = realFile(importer);
  const own = inside(paths.sourceRoot, parent)
    ? path.join(root, logical(paths.sourceRoot, parent))
    : parent;
  // A `#` name of the package itself is a path in it.
  return inside(owner.directory, own) ? undefined : owner;
}

/** The folder of this side for a package folder of the working tree, or nothing without one. */
export function basePackage(
  paths: ModulePaths,
  folder: string,
): string | undefined {
  const root = repositoryRoot(paths, folder);
  if (root === undefined || inside(paths.sourceRoot, folder)) return;
  const base = sideFile(paths, root, folder);
  return fs.existsSync(path.join(base, "package.json")) ? base : undefined;
}

/**
 * The folder of this side for the package that the import names, when its manifest selects files
 * in another way than the one of the working tree, which gave the file. A setup gives the file of
 * this side with the path that the working tree selects.
 */
export function otherManifest(
  paths: ModulePaths,
  request: Request,
): string | undefined {
  const { specifier, file } = request;
  if (!bareSpecifier(specifier)) return;
  const owner = inside(paths.sourceRoot, file)
    ? paths.repositoryRoots
        .filter((root) => root !== paths.sourceRoot)
        .map((root) => path.join(root, logical(paths.sourceRoot, file)))
        .filter((file) => fs.existsSync(file))
        .map((file) => working(paths, { ...request, file })?.owner)
        .find(
          (owner) =>
            owner?.manifest.values("name")[0] === packageName(specifier),
        )
    : working(paths, request)?.owner;
  const base = owner && basePackage(paths, owner.directory);
  // Node keeps the manifest that it read first.
  if (base) readWorkingFile(path.join(owner.directory, "package.json"));
  const [own, other] = [base, owner?.directory].map((folder) => {
    const { exports, main } = folder ? readManifest(folder) : {};
    return JSON.stringify([exports, main]);
  });
  return own === other ? undefined : base;
}

/** The real folder of the package that Node finds for an importer. */
export function linkedPackage(
  importer: string,
  name: string,
): string | undefined {
  const link = (createRequire(importer).resolve.paths("package") ?? [])
    .map((folder) => path.join(folder, name))
    .find((link) => fs.existsSync(link));
  return link && fs.realpathSync.native(link);
}

/** The folders of the workspace packages that the manifest of a package names. */
export function dependencies(paths: ModulePaths, folder: string): string[] {
  const names = Object.entries(readManifest(folder))
    .filter(([field]) => /dependencies$/i.test(field))
    .flatMap(([, packages]) => Object.keys(packages ?? {}));
  return names.flatMap((name) => {
    const real = linkedPackage(path.join(folder, "package.json"), name);
    return real && repositoryRoot(paths, real) ? [real] : [];
  });
}

function readManifest(folder: string): Record<string, unknown> {
  const file = path.join(folder, "package.json");
  const text = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  return JSON.parse(text) as Record<string, unknown>;
}

export function sideFile(
  paths: ModulePaths,
  root: string,
  file: string,
): string {
  return path.join(paths.sourceRoot, logical(root, file));
}
