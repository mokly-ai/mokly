import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import { uncommittable } from "./ignored-files.js";
import type { ModulePaths } from "./module-paths.js";
import type { PackageLocation } from "./package-lookup.js";
import { inside, logical, sourceFile } from "./path-scope.js";
import { PhysicalInputs } from "./physical-inputs.js";
import { ownerPackage } from "./postcss-package-copy.js";
import { bareSpecifier } from "./specifier.js";
import { withNativeFiles } from "./storybook-vite-files.js";
import { wroteFile } from "./vite-written-files.js";
import {
  keepEvidence,
  keepReplaced,
  realFile,
  repositoryRoot,
} from "./working-tree-evidence.js";
import { digestOf, readWorkingFile } from "./working-tree-reads.js";

interface Request {
  specifier: string;
  /** The file that Node selects for the specifier. */
  file: string;
  importer: string;
}

/** Whether the base loads a file of the working tree, and the files that were compared for it. */
interface Decision {
  loads: boolean;
  compared: readonly string[];
}

interface WorkingFile {
  root: string;
  file: string;
  /** The workspace package that the import names, when the base has it too. */
  owner: PackageLocation | undefined;
}

/** What the files of a package folder of the base say about the one of the working tree. */
interface Comparison {
  /** The compared files of the working tree, up to the first changed one. */
  files: string[];
  changed: string | undefined;
}

const comparisons = new Map<string, Comparison>();
/**
 * The unchanged packages whose build the base takes from the working tree, with the compared
 * files that prove it.
 */
const builds = new Map<string, readonly string[]>();

/**
 * Give the file of this side with `mapped`, or nothing when the base loads `file` of the working
 * tree, which `specifier` selects for `importer`. An unchanged package keeps its build. Otherwise
 * the source of this side comes first, and then a file that no commit can have.
 */
export function baseFile(
  paths: ModulePaths,
  request: Request,
  mapped: () => string,
): string | undefined {
  const file = realFile(request.file);
  const root = repositoryRoot(paths, file)!;
  const loads = (decision: Decision | undefined) => {
    // The bytes of a file that this process writes can differ in each run.
    if (decision?.loads && !wroteFile(file))
      keepEvidence(paths, file, [file, ...decision.compared]);
    return !!decision?.loads;
  };
  const build = withNativeFiles(() =>
    unchangedBuild(paths, { ...request, file }),
  );
  if (loads(build)) return undefined;
  try {
    const own = mapped();
    if (own !== sideFile(paths, root, file)) keepReplaced(root, file);
    if (build) keepEvidence(paths, own, build.compared);
    return own;
  } catch (error) {
    let loaded = false;
    try {
      loaded =
        wroteFile(file) ||
        loads(withNativeFiles(() => workingFile(paths, request)));
    } finally {
      if (!loaded) keepReplaced(root, file);
    }
    if (loaded) return undefined;
    throw error;
  }
}

/** The file of this side for one that Node selects for a setup. Only a base can take another one. */
export function setupFile(
  paths: ModulePaths,
  specifier: string,
  file: string,
): string {
  const mapped = () =>
    paths.resolveSync(file, specifier, undefined, { mappedTargetHint: true });
  if (paths.repositoryRoots.every((root) => root === paths.sourceRoot))
    return mapped();
  return working(paths, specifier, realFile(file))
    ? (baseFile(paths, { specifier, file, importer: "" }, mapped) ?? file)
    : mapped();
}

/**
 * Whether the base takes a build from the working tree before it looks for a source, or nothing
 * for another file. The packages that the manifest names count too, because a build can hold their
 * code.
 */
function unchangedBuild(
  paths: ModulePaths,
  { specifier, file, importer }: Request,
): Decision | undefined {
  const parent = realFile(importer);
  const found = working(paths, specifier, file);
  if (!found) return undefined;
  const inBase = fs.existsSync(sideFile(paths, found.root, file));
  const build = [...builds].find(
    ([folder]) => inside(folder, file) && inside(folder, parent),
  );
  // The build can name a file that is new in the package. The base does not have such a file.
  if (build) {
    const [folder, compared] = build;
    return {
      loads: inBase || uncommittable(found.root, file, folder),
      compared,
    };
  }
  if (!found.owner || inBase || !uncommittable(found.root, file))
    return undefined;
  const { directory } = found.owner;
  const packages = new Set([directory]);
  const compared: string[] = [];
  for (const folder of packages) {
    const { files, changed } = comparison(paths, found.root, folder);
    compared.push(...files);
    if (changed !== undefined) return { loads: false, compared };
    for (const name of dependencies(folder, found.root)) packages.add(name);
  }
  builds.set(directory, compared);
  return { loads: true, compared };
}

/**
 * Whether the base loads `file` of the working tree, which it lacks. No commit has a file that Git
 * ignores. A build of a workspace package stands for the base only when the package did not change.
 */
export function workingFile(
  paths: ModulePaths,
  { specifier, file }: Pick<Request, "specifier" | "file">,
): Decision | undefined {
  const found = working(paths, specifier, realFile(file));
  if (!found || !uncommittable(found.root, found.file)) return undefined;
  const { root, owner } = found;
  if (!owner) return { loads: true, compared: [] };
  const { directory, manifest } = owner;
  const own = path.join(directory, "package.json");
  if (!fs.existsSync(sideFile(paths, root, own)))
    return { loads: uncommittable(root, own), compared: [] };
  const { files, changed } = comparison(paths, root, directory);
  if (changed === undefined) {
    builds.set(directory, files);
    return { loads: true, compared: files };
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
  const root = repositoryRoot(paths, folder);
  if (root === undefined || inside(paths.sourceRoot, folder)) return;
  const base = sideFile(paths, root, folder);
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
  const root = repositoryRoot(paths, file);
  if (root === undefined) return;
  const named = bareSpecifier(specifier) && !path.isAbsolute(specifier);
  const owner = named
    ? ownerPackage(new PhysicalInputs(), path.dirname(file))
    : undefined;
  return { root, file, owner };
}

/** Compare each file of the base folder. A changed one has other bytes, or none. */
function comparison(
  paths: ModulePaths,
  root: string,
  folder: string,
): Comparison {
  const known = comparisons.get(folder);
  if (known) return known;
  const base = sideFile(paths, root, folder);
  const names = fs.existsSync(path.join(base, "package.json"))
    ? fs
        .readdirSync(base, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) =>
          path.relative(base, path.join(entry.parentPath, entry.name)),
        )
        .sort()
    : ["package.json"];
  const files = names.map((name) => path.join(folder, name));
  const first = files.findIndex(
    (file) => !equal(file, sideFile(paths, root, file)),
  );
  const result = {
    files: first < 0 ? files : files.slice(0, first + 1),
    changed: files[first],
  };
  comparisons.set(folder, result);
  return result;
}

/** Whether both files exist with equal bytes. */
function equal(file: string, other: string): boolean {
  const digest = readWorkingFile(file);
  return (
    digest !== null &&
    fs.existsSync(other) &&
    digest === digestOf(fs.readFileSync(other))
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

function sideFile(paths: ModulePaths, root: string, file: string): string {
  return path.join(paths.sourceRoot, logical(root, file));
}
