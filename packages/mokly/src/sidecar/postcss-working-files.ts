import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import type { ModulePaths } from "./module-paths.js";
import type { PackageLocation } from "./package-lookup.js";
import { inside, logical, sourceFile } from "./path-scope.js";
import { PhysicalInputs } from "./physical-inputs.js";
import { uncommittable } from "./postcss-ignored-files.js";
import { ownerPackage } from "./postcss-package-copy.js";
import { bareSpecifier } from "./specifier.js";

interface WorkingFile {
  root: string;
  file: string;
  /** The workspace package that the import names, when the base has it too. */
  owner: PackageLocation | undefined;
}

/** The first changed file of each package folder of the working tree, or nothing. */
const changes = new Map<string, string | undefined>();
/** The unchanged packages whose build the base takes from the working tree. */
const builds = new Set<string>();

/**
 * Whether the base takes a build from the working tree before it looks for a source. The packages
 * that the manifest names count too, because a build can hold their code.
 */
export function unchangedBuild(
  paths: ModulePaths,
  specifier: string,
  file: string,
  importer: string,
): boolean {
  const real = realFile(file);
  const parent = realFile(importer);
  const found = working(paths, specifier, real);
  if (!found) return false;
  const inBase = fs.existsSync(baseFile(paths, found.root, real));
  const build = [...builds].find(
    (folder) => inside(folder, real) && inside(folder, parent),
  );
  // The build can name a file that is new in the package. The base does not have such a file.
  if (build) return inBase || uncommittable(found.root, real, build);
  if (!found.owner || inBase || !uncommittable(found.root, real)) return false;
  const { directory } = found.owner;
  const packages = new Set([directory]);
  for (const folder of packages) {
    if (changedFile(paths, found.root, folder) !== undefined) return false;
    for (const name of dependencies(folder, found.root)) packages.add(name);
  }
  builds.add(directory);
  return true;
}

/**
 * Whether the base loads `file` of the working tree, which it lacks. No commit has a file that Git
 * ignores. A build of a workspace package stands for the base only when the package did not change.
 */
export function workingFile(
  paths: ModulePaths,
  specifier: string,
  file: string,
): boolean {
  const found = working(paths, specifier, realFile(file));
  if (!found || !uncommittable(found.root, found.file)) return false;
  const { root, owner } = found;
  if (!owner) return true;
  const { directory, manifest } = owner;
  const own = path.join(directory, "package.json");
  if (!fs.existsSync(baseFile(paths, root, own)))
    return uncommittable(root, own);
  const changed = changedFile(paths, root, directory);
  if (changed === undefined) {
    builds.add(directory);
    return true;
  }
  const name = String(manifest.values("name")[0]);
  throw new Error(
    `module ${logical(root, found.file)} has no build in this side and no source that Node can load, and ${logical(root, changed)} of its package ${name} differs; set moduleResolution.sourcePackages for ${name}, or give the package a source that Node can load`,
  );
}

/** The folder of this side for a package folder of the working tree, or nothing without one. */
export function basePackage(
  paths: ModulePaths,
  folder: string,
): string | undefined {
  const root = paths.repositoryRoots.find((root) => sourceFile(root, folder));
  if (root === undefined || inside(paths.sourceRoot, folder)) return;
  const base = baseFile(paths, root, folder);
  return fs.existsSync(path.join(base, "package.json")) ? base : undefined;
}

/**
 * The folder of this side for the package that the import names, when its manifest selects files
 * in another way than the one of the working tree, which gave `file`.
 */
export function otherManifest(
  paths: ModulePaths,
  specifier: string,
  file: string,
): string | undefined {
  const owner = working(paths, specifier, realFile(file))?.owner;
  const base = owner && basePackage(paths, owner.directory);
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

/** A file of the working tree, or nothing for a file of this side or of an installed package. */
function working(
  paths: ModulePaths,
  specifier: string,
  file: string,
): WorkingFile | undefined {
  if (inside(paths.sourceRoot, file) || paths.dependencyDirectory(file)) return;
  const root = paths.repositoryRoots.find((root) => sourceFile(root, file));
  if (root === undefined) return;
  const named = bareSpecifier(specifier) && !path.isAbsolute(specifier);
  const owner = named
    ? ownerPackage(new PhysicalInputs(), path.dirname(file))
    : undefined;
  return { root, file, owner };
}

/** The first file of the base folder that the working tree lacks or holds with other bytes. */
function changedFile(
  paths: ModulePaths,
  root: string,
  folder: string,
): string | undefined {
  if (changes.has(folder)) return changes.get(folder);
  const base = baseFile(paths, root, folder);
  const names = fs.existsSync(path.join(base, "package.json"))
    ? fs
        .readdirSync(base, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) =>
          path.relative(base, path.join(entry.parentPath, entry.name)),
        )
        .sort()
    : ["package.json"];
  const changed = names
    .map((name) => path.join(folder, name))
    .find((file) => !equal(file, baseFile(paths, root, file)));
  changes.set(folder, changed);
  return changed;
}

/** Whether both files exist with equal bytes. Each read is an input of the stylesheet. */
function equal(file: string, other: string): boolean {
  return (
    [file, other].every((file) => fs.existsSync(file)) &&
    fs.readFileSync(file).equals(fs.readFileSync(other))
  );
}

/** The folders of the workspace packages that the manifest of a package names. */
function dependencies(folder: string, root: string): string[] {
  const names = Object.entries(readManifest(folder))
    .filter(([field]) => /dependencies$/i.test(field))
    .flatMap(([, packages]) => Object.keys(packages ?? {}));
  return names.flatMap((name) => {
    const real = linkedPackage(path.join(folder, "package.json"), name);
    return real && sourceFile(root, real) ? [real] : [];
  });
}

function readManifest(folder: string): Record<string, unknown> {
  const file = path.join(folder, "package.json");
  const text = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  return JSON.parse(text) as Record<string, unknown>;
}

function baseFile(paths: ModulePaths, root: string, file: string): string {
  return path.join(paths.sourceRoot, logical(root, file));
}

function realFile(file: string): string {
  return fs.existsSync(file) ? fs.realpathSync.native(file) : file;
}
