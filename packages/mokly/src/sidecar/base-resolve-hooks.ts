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
import {
  answerPaths,
  chainedHook,
  searchPaths,
  sideFile,
} from "./resolve-paths.js";
import type { Parent, ResolveOptions } from "./resolve-paths.js";
import { viteMissingImport } from "./vite-lookup-paths.js";
import { nodeFile } from "./vite-node-files.js";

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
  parent?: Parent,
  isMain?: boolean,
  options?: ResolveOptions,
];

interface Request {
  request: string;
  importer: string;
  parent: Parent;
  options: ResolveOptions | undefined;
  /** The answer of Node alone. */
  find: (request: string, options?: ResolveOptions, from?: Parent) => string;
}

/** The registered hooks, with the newest one first, as Node runs them. */
const hooks: BaseHook[] = [];
let answered = false;
/** What `resolveConditions` found in this release. */
let release: { conditions: string[] | undefined } | undefined;

/** Register module hooks, which `answerResolve` also uses on a base. */
export function registerBaseHooks(
  basePaths: BasePaths,
  { resolve, load }: { resolve: ResolveHookSync; load: LoadHookSync },
): void {
  registerHooks({ resolve: chainedHook(resolve), load });
  hooks.unshift({ resolve, basePaths });
}

/**
 * Let Mokly answer `require.resolve`. Where that call runs no module hook, Node alone
 * finds no package on a base, because the base sources hold no installation, and the
 * working tree needs nothing. Where it runs the hooks, they do not know its `paths`.
 */
export function answerResolve(base: boolean): void {
  if (answered) return;
  release ??= { conditions: resolveConditions() };
  const { conditions } = release;
  if (conditions && !base) return;
  answered = true;
  const native: unknown = Reflect.get(nodeModule, "_resolveFilename");
  if (typeof native !== "function") return;
  if (!conditions)
    return answerPaths(native, () => activeHooks().map(({ paths }) => paths));
  Reflect.set(nodeModule, "_resolveFilename", (...args: FilenameArguments) => {
    const active = activeHooks();
    const [request, parent, isMain, options] = args;
    const importer = parent?.filename;
    if (
      !active.length ||
      !importer ||
      isBuiltin(request) ||
      !publicResolve(args)
    )
      return Reflect.apply(native, nodeModule, args);
    return baseFile(active, conditions, {
      request,
      importer,
      parent,
      options,
      find: (request, options, from = parent) =>
        String(
          Reflect.apply(native, nodeModule, [request, from, isMain, options]),
        ),
    });
  });
}

/**
 * Whether the call comes from `require.resolve`. It always gives four arguments,
 * with `false` as the third one. The load of a module gives the conditions too,
 * and a tool that calls the function itself gives fewer arguments.
 */
function publicResolve(args: FilenameArguments): boolean {
  return args.length > 3 && args[2] === false && !args[3]?.conditions;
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
    load: () => ({ format: "builtin", source: "", shortCircuit: true }),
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

function activeHooks(): ActiveHook[] {
  return hooks.flatMap(({ resolve, basePaths }) => {
    const paths = basePaths();
    return paths ? [{ resolve, paths }] : [];
  });
}

/**
 * The file that an importer gets on the base. Node answers first, and the hooks
 * map a repository file of another side that the base has. An importer in the base
 * sources gets a package of the installation from the hooks. A folder above the
 * base can also have that package, so another answer of Node does not count.
 */
function baseFile(
  active: readonly ActiveHook[],
  conditions: string[],
  call: Request,
): string {
  const { request, importer, options, find } = call;
  // With an option, the caller tells where to search, and the hooks do not know it.
  // Node looks up a `#` name without `paths`.
  const chosen =
    !request.startsWith("#") &&
    Object.values(options ?? {}).some((value) => value != null);
  const hooked =
    !chosen && active.some(({ paths }) => baseSource(paths, importer));
  let found: string | undefined;
  try {
    if (chosen && options?.paths)
      found = searchPaths(
        active.map(({ paths }) => paths),
        { paths: options.paths, parent: call.parent },
        (paths, parent) => find(request, { ...options, paths }, parent),
        (file) => mapFile(active, conditions, call, file),
      );
    found ??= find(request, options);
  } catch (error) {
    if (!hooked || !viteMissingImport(error)) throw error;
    try {
      return runHooks(active, conditions, call);
    } catch {
      // The error of Node names the request, and not the installation.
      throw error;
    }
  }
  if (isBuiltin(found)) return found;
  const real = realFile(found);
  if (active.some(({ paths }) => inside(paths.sourceRoot, real))) return found;
  const mapped = active.some(({ paths }) => hasBaseFile(paths, real));
  if (!mapped && !hooked) return found;
  try {
    return mapped
      ? mapFile(active, conditions, call, found)
      : runHooks(active, conditions, call);
  } catch {
    // A load of the file has its own check.
    return found;
  }
}

/** The base file for a file that Node found. The hooks only record it. */
function mapFile(
  active: readonly ActiveHook[],
  conditions: string[],
  call: Request,
  found: string,
): string {
  const context = requestContext(conditions, call);
  const paths = active.map(({ paths }) => paths);
  const file = sideFile(paths, call.request, found, context);
  return runHooks(active, conditions, {
    ...call,
    request: file,
    find: () => file,
  });
}

function requestContext(
  conditions: string[],
  { importer }: Request,
): ResolveHookContext {
  const parentURL = pathToFileURL(importer).href;
  return { conditions, importAttributes: {}, parentURL };
}

function runHooks(
  active: readonly ActiveHook[],
  conditions: string[],
  call: Request,
): string {
  const { request, options, find } = call;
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
  const { url } = next(active, request, requestContext(conditions, call));
  return url === foundUrl ? name : fileURLToPath(url);
}

/** The real path of a file without the query of `tsx`, or the name itself without a file. */
function realFile(name: string): string {
  const file = nodeFile(pathToFileURL(name).href) ?? name;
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
