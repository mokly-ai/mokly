import fs from "node:fs";
import path from "node:path";

import { uncommittable } from "./ignored-files.js";
import type { ModulePaths } from "./module-paths.js";
import { inside, logical } from "./path-scope.js";
import { withNativeFiles } from "./storybook-vite-files.js";
import { wroteFile } from "./vite-written-files.js";
import {
  keepEvidence,
  keepReplaced,
  realFile,
  repositoryRoot,
} from "./working-tree-evidence.js";
import { dependencies, sideFile, working } from "./working-tree-packages.js";
import type { Request } from "./working-tree-packages.js";
import { digestOf, readWorkingFile } from "./working-tree-reads.js";

/** Whether the base loads a file of the working tree, and the files that were compared for it. */
interface Decision {
  loads: boolean;
  compared: readonly string[];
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
      keepEvidence(paths, file, file, [file, ...decision.compared]);
    return !!decision?.loads;
  };
  const build = withNativeFiles(() => unchangedBuild(paths, request));
  if (loads(build)) return undefined;
  const replaced = (refused = false) => {
    replaceFile(paths, request);
    // The importer can handle the error, and then only its own evidence tells about the load.
    // The bytes of a file that a commit can have do not decide.
    if (build || refused)
      keepEvidence(
        paths,
        realFile(request.importer),
        file,
        build ? [file, ...build.compared] : [],
      );
  };
  try {
    const own = mapped();
    if (own !== sideFile(paths, root, file)) replaced();
    return own;
  } catch (error) {
    let loaded = false;
    try {
      loaded =
        wroteFile(file) ||
        loads(withNativeFiles(() => workingFile(paths, request)));
    } finally {
      if (!loaded) replaced(true);
    }
    if (loaded) return undefined;
    throw error;
  }
}

/** Keep that the importer on the base gets another file or an error in place of the file. */
export function replaceFile(
  paths: ModulePaths,
  { file, importer }: Request,
): void {
  const real = realFile(file);
  const root = repositoryRoot(paths, real);
  if (root !== undefined) keepReplaced(realFile(importer), logical(root, real));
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
  const request = { specifier, file, importer: "" };
  return working(paths, request)
    ? (baseFile(paths, request, mapped) ?? file)
    : mapped();
}

/**
 * Whether the base takes a build from the working tree before it looks for a source, or nothing
 * for another file. The packages that the manifest names count too, because a build can hold their
 * code.
 */
function unchangedBuild(
  paths: ModulePaths,
  request: Request,
): Decision | undefined {
  const parent = realFile(request.importer);
  const found = working(paths, request);
  if (!found) return undefined;
  const { file } = found;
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
    const { files, changed } = comparison(paths, folder);
    compared.push(...files);
    if (changed !== undefined) return { loads: false, compared };
    for (const name of dependencies(paths, folder)) packages.add(name);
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
  request: Request,
): Decision | undefined {
  const found = working(paths, request);
  if (!found || !uncommittable(found.root, found.file)) return undefined;
  const { root, owner } = found;
  if (!owner) return { loads: true, compared: [] };
  const { directory, manifest } = owner;
  const own = path.join(directory, "package.json");
  if (!fs.existsSync(sideFile(paths, root, own)))
    return { loads: uncommittable(root, own), compared: [] };
  const { files, changed } = comparison(paths, directory);
  if (changed === undefined) {
    builds.set(directory, files);
    return { loads: true, compared: files };
  }
  const name = String(manifest.values("name")[0]);
  throw new Error(
    `module ${logical(root, found.file)} has no build in this side and no source that Node can load, and ${logical(root, changed)} of its package ${name} differs; set moduleResolution.sourcePackages for ${name}, or give the package a source that Node can load`,
  );
}

/** Compare each file of the base folder. A changed one has other bytes, or none. */
function comparison(paths: ModulePaths, folder: string): Comparison {
  const known = comparisons.get(folder);
  if (known) return known;
  const root = repositoryRoot(paths, folder)!;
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
