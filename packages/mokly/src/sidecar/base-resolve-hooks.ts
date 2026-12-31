import { realpathSync } from "node:fs";
import nodeModule, {
  createRequire,
  isBuiltin,
  registerHooks,
} from "node:module";
import type {
  LoadHookSync,
  ResolveFnOutput,
  ResolveHookContext,
  ResolveHookSync,
} from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import type { ModulePaths } from "./module-paths.js";
import { inside } from "./path-scope.js";

/** The paths of the base that a hook serves now, or nothing on another side. */
type BasePaths = () => ModulePaths | undefined;

interface BaseHook {
  resolve: ResolveHookSync;
  basePaths: BasePaths;
}

interface ActiveHook {
  resolve: ResolveHookSync;
  paths: ModulePaths;
}

/** The arguments of the function with which Node finds the file of a `require`. */
type FilenameArguments = [
  request: string,
  parent?: { filename?: string | null },
  isMain?: boolean,
  options?: { paths?: string[] },
];

/** The registered hooks, with the newest one first, as Node runs them. */
const hooks: BaseHook[] = [];
/** Whether Node now finds a file for a hook that already ran. */
let forwarded = false;
let installed = false;

/**
 * Register module hooks. In a release where `require.resolve` runs no module
 * hook, the resolve hook also answers that call, but only on the base. Node
 * alone finds no package there, because the base sources hold no installation.
 */
export function registerBaseHooks(
  basePaths: BasePaths,
  { resolve, load }: { resolve: ResolveHookSync; load: LoadHookSync },
): void {
  registerHooks({
    resolve: (specifier, context, nextResolve) =>
      during(false, () =>
        resolve(specifier, context, (...args) =>
          during(true, () => nextResolve(...args)),
        ),
      ),
    load,
  });
  hooks.unshift({ resolve, basePaths });
  if (installed) return;
  installed = true;
  if (!resolveRunsHooks()) answerResolve();
}

function during<T>(next: boolean, run: () => T): T {
  const previous = forwarded;
  forwarded = next;
  try {
    return run();
  } finally {
    forwarded = previous;
  }
}

/** Node 24.15 is the first release that runs the hooks for `require.resolve`. */
function resolveRunsHooks(): boolean {
  let ran = false;
  const probe = registerHooks({
    resolve(specifier, context, nextResolve) {
      ran = true;
      return nextResolve(specifier, context);
    },
  });
  try {
    const file = fileURLToPath(import.meta.url);
    createRequire(file).resolve(file);
  } finally {
    probe.deregister();
  }
  return ran;
}

function answerResolve(): void {
  const native: unknown = Reflect.get(nodeModule, "_resolveFilename");
  if (typeof native !== "function") return;
  Reflect.set(nodeModule, "_resolveFilename", (...args: FilenameArguments) => {
    const [request, parent, , options] = args;
    const find = () => String(Reflect.apply(native, nodeModule, args));
    const active = forwarded ? [] : activeHooks();
    if (!active.length || !parent?.filename || isBuiltin(request))
      return find();
    if (!options?.paths)
      return baseFile(active, request, parent.filename, find);
    for (const folder of options.paths) {
      const importer = path.resolve(folder, "index.js");
      try {
        return baseFile(active, request, importer, () =>
          during(true, () => createRequire(importer).resolve(request)),
        );
      } catch {
        // The next folder can still have the package.
      }
    }
    return find();
  });
}

function activeHooks(): ActiveHook[] {
  return hooks.flatMap(({ resolve, basePaths }) => {
    const paths = basePaths();
    return paths ? [{ resolve, paths }] : [];
  });
}

/**
 * The file that an importer gets on the base. For an importer in the base
 * sources, the hooks answer first. Node alone finds the file for any other
 * importer, and the hooks only map a repository file to the base.
 */
function baseFile(
  active: readonly ActiveHook[],
  request: string,
  importer: string,
  find: () => string,
): string {
  if (!active.some(({ paths }) => baseSource(paths, importer))) {
    const file = find();
    if (!active.some(({ paths }) => otherSource(paths, realFile(file))))
      return file;
  }
  try {
    return fileURLToPath(
      runHooks(active, request, find, {
        conditions: ["require", "node", "module-sync", "node-addons"],
        importAttributes: {},
        parentURL: pathToFileURL(importer).href,
      }).url,
    );
  } catch {
    // The error of Node names the request. A load of the file has its own check.
    return find();
  }
}

function runHooks(
  [hook, ...rest]: readonly ActiveHook[],
  specifier: string,
  find: () => string,
  context: ResolveHookContext,
): ResolveFnOutput {
  if (!hook) return { url: pathToFileURL(find()).href };
  return hook.resolve(specifier, context, (specifier, changed) =>
    runHooks(rest, specifier, find, { ...context, ...changed }),
  );
}

/** The real path of a file, or the name itself when only a loader knows it. */
function realFile(file: string): string {
  try {
    return realpathSync.native(file);
  } catch {
    return file;
  }
}

function baseSource(paths: ModulePaths, file: string): boolean {
  return inside(paths.sourceRoot, file) && paths.repositoryOwned(file);
}

/** Whether a file is a repository file of another side, such as the working tree. */
function otherSource(paths: ModulePaths, real: string): boolean {
  return (
    !inside(paths.sourceRoot, real) &&
    !real.split(path.sep).includes("node_modules") &&
    !paths.dependencyDirectory(real) &&
    paths.repositoryRoots.some((root) => inside(root, real))
  );
}
