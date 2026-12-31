import { existsSync, realpathSync } from "node:fs";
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
import { inside, logical } from "./path-scope.js";
import { viteMissingImport } from "./vite-lookup-paths.js";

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

interface ResolveOptions {
  paths?: string[];
  /** Node gives this option only after it ran the hooks for the request. */
  conditions?: unknown;
}

/** The arguments of the function with which Node finds the file of a `require`. */
type FilenameArguments = [
  request: string,
  parent?: { filename?: string | null },
  isMain?: boolean,
  options?: ResolveOptions,
];

type Find = (request: string, options?: ResolveOptions) => string;

interface Request {
  request: string;
  importer: string;
  options: ResolveOptions | undefined;
  /** The answer of Node alone. */
  find: Find;
}

/** The registered hooks, with the newest one first, as Node runs them. */
const hooks: BaseHook[] = [];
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
  registerHooks({ resolve, load });
  hooks.unshift({ resolve, basePaths });
  if (installed) return;
  installed = true;
  const conditions = resolveConditions();
  if (conditions) answerResolve(conditions);
}

/**
 * The conditions of a `require`, or nothing when `require.resolve` runs the
 * hooks itself. Node does so from 24.15 on. The newest hook runs first, and it
 * ends each request, so no hook of the project sees one.
 */
function resolveConditions(): string[] | undefined {
  let conditions: string[] | undefined;
  const probe = registerHooks({
    resolve(_specifier, context) {
      conditions = Array.from(context.conditions);
      return { url: "node:module", format: "builtin", shortCircuit: true };
    },
  });
  try {
    const require = createRequire(import.meta.url);
    try {
      require.resolve(fileURLToPath(import.meta.url));
    } catch {
      // Without a hook, a resolver of the project can refuse the request.
    }
    if (conditions) return undefined;
    require("node:module");
    return conditions;
  } finally {
    probe.deregister();
  }
}

function answerResolve(conditions: string[]): void {
  const native: unknown = Reflect.get(nodeModule, "_resolveFilename");
  if (typeof native !== "function") return;
  Reflect.set(nodeModule, "_resolveFilename", (...args: FilenameArguments) => {
    const [request, parent, isMain, options] = args;
    // Only `require.resolve` gives `false` without the conditions of the hooks.
    const active =
      isMain === false && !options?.conditions ? activeHooks() : [];
    const importer = parent?.filename;
    if (!active.length || !importer || isBuiltin(request))
      return Reflect.apply(native, nodeModule, args);
    const find: Find = (request, options) =>
      String(
        Reflect.apply(native, nodeModule, [request, parent, false, options]),
      );
    return baseFile(active, conditions, { request, importer, options, find });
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
 * sources, the hooks answer first. With `paths`, and for another importer, Node
 * finds the file, and the hooks only map a repository file that the base has.
 */
function baseFile(
  active: readonly ActiveHook[],
  conditions: string[],
  call: Request,
): string {
  const { request, importer, options, find } = call;
  let found: string | undefined;
  if (
    options?.paths ||
    !active.some(({ paths }) => baseSource(paths, importer))
  ) {
    found = options?.paths ? findInPaths(active, call) : find(request, options);
    const real = realFile(found);
    if (!active.some(({ paths }) => hasBaseFile(paths, real))) return found;
  }
  try {
    // The hooks do not know `paths`, so they only get the file.
    return runHooks(active, conditions, {
      ...call,
      request: (options?.paths && found) || request,
    });
  } catch {
    // The error of Node names the request. A load of the file has its own check.
    return found ?? find(request, options);
  }
}

/** Search the folders of the installation when the folders of the base have no result. */
function findInPaths(
  active: readonly ActiveHook[],
  { request, options, find }: Request,
): string {
  try {
    return find(request, options);
  } catch (error) {
    if (!viteMissingImport(error)) throw error;
    const folders = options?.paths?.map((folder) => {
      for (const { paths } of active)
        if (paths.dependencyRoot && inside(paths.sourceRoot, folder))
          return path.join(
            paths.dependencyRoot,
            logical(paths.sourceRoot, folder),
          );
      return folder;
    });
    try {
      return find(request, { ...options, paths: folders ?? [] });
    } catch {
      throw error;
    }
  }
}

function runHooks(
  active: readonly ActiveHook[],
  conditions: string[],
  { request, importer, options, find }: Request,
): string {
  let [name, foundUrl] = ["", ""];
  const next = (
    [hook, ...rest]: readonly ActiveHook[],
    specifier: string,
    context: ResolveHookContext,
  ): ResolveFnOutput => {
    if (hook)
      return hook.resolve(specifier, context, (specifier, changed) =>
        next(rest, specifier, { ...context, ...changed }),
      );
    name = find(specifier, options);
    foundUrl = isBuiltin(name) ? `node:${name}` : pathToFileURL(name).href;
    return { url: foundUrl };
  };
  const { url } = next(active, request, {
    conditions,
    importAttributes: {},
    parentURL: pathToFileURL(importer).href,
  });
  return url === foundUrl ? name : fileURLToPath(url);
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

/** Whether the base has the repository file of another side, such as the working tree. */
function hasBaseFile(paths: ModulePaths, real: string): boolean {
  if (
    inside(paths.sourceRoot, real) ||
    real.split(path.sep).includes("node_modules") ||
    paths.dependencyDirectory(real)
  )
    return false;
  const root = paths.repositoryRoots.find((root) => inside(root, real));
  return (
    root !== undefined &&
    existsSync(path.join(paths.sourceRoot, logical(root, real)))
  );
}
