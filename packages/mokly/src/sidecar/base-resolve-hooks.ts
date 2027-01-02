import { realpathSync } from "node:fs";
import nodeModule, {
  createRequire,
  isBuiltin,
  registerHooks,
} from "node:module";
import type { LoadHookSync } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

import { earlyLookups } from "./early-lookups.js";
import {
  recordFile,
  requestContext,
  runHooks,
  searched,
  selectedFile,
} from "./hook-requests.js";
import type { ActiveHook, Request } from "./hook-requests.js";
import { sideLoad } from "./late-answers.js";
import type { ModulePaths } from "./module-paths.js";
import { inside } from "./path-scope.js";
import {
  answerPaths,
  chainedHook,
  hasBaseFile,
  searchPaths,
  sideFile,
} from "./resolve-paths.js";
import type { Parent, ResolveOptions } from "./resolve-paths.js";
import { viteMissingImport } from "./vite-lookup-paths.js";
import { moduleUrl, nodeFile } from "./vite-node-files.js";
import { recordReactPath } from "./vite-setup-react.js";

/** The side that a hook serves now, with the paths of a base, or nothing outside its work. */
type HookSide = () => { base?: ModulePaths | undefined } | undefined;

interface SideHook extends ActiveHook {
  side: HookSide;
}

interface ActiveBase extends ActiveHook {
  paths: ModulePaths;
}

/** The arguments of the function with which Node finds the file of a `require`. */
type FilenameArguments = [
  request: string,
  parent?: Parent,
  isMain?: boolean,
  options?: ResolveOptions,
];

/** The registered hooks, with the newest one first, as Node runs them. */
const hooks: SideHook[] = [];
let answered = false;
/** Whether the hooks run now for a call of the working tree. Their own calls get Node. */
let running = false;

/** Register module hooks, which `answerResolve` also uses. */
export function registerSideHooks(
  side: HookSide,
  { load, ...hook }: ActiveHook & { load?: LoadHookSync },
): void {
  registerHooks({ resolve: chainedHook(hook.resolve), ...sideLoad(load) });
  hooks.unshift({ ...hook, side });
}

/**
 * Let Mokly answer `require.resolve`. Where that call runs no module hook, Node alone
 * finds no package of the installation on a base and none of the package roots, and Mokly
 * does not see the file that it finds. Where it runs the hooks, they do not know its `paths`.
 */
export function answerResolve(): void {
  if (answered) return;
  answered = true;
  const native = earlyLookups(() => servedBase() !== undefined);
  if (!native) return;
  const conditions = resolveConditions();
  if (!conditions)
    return answerPaths(
      native,
      () => activeBases().map(({ paths }) => paths),
      () => decided(activeBases()),
    );
  const answer = (...args: FilenameArguments) => {
    const active = hooks.filter(({ side }) => side());
    const [request, parent, isMain, options] = args;
    const importer = parent?.filename;
    if (
      running ||
      !active.length ||
      !importer ||
      isBuiltin(request) ||
      !publicResolve(args)
    )
      return Reflect.apply(native, nodeModule, args);
    const call: Request = {
      request,
      importer,
      parent,
      options,
      find: (request, options, from = parent) =>
        String(
          Reflect.apply(native, nodeModule, [request, from, isMain, options]),
        ),
    };
    // A resolver that the project installed later gets each error of Node first, and it can
    // change the name of a request, so that this name is not the one that the file asks for.
    const last = Reflect.get(nodeModule, "_resolveFilename") === answer;
    const find = (active: readonly SideHook[]) => {
      const bases = activeBases(active);
      if (bases.length) return baseFile(bases, conditions, call);
      return workingFile(active, conditions, call, last, () =>
        Reflect.apply(native, nodeModule, args),
      );
    };
    const file = last
      ? selectedFile(active, conditions, call, find)
      : find(active);
    recordReactPath(request, moduleUrl(importer), moduleUrl(String(file)));
    return file;
  };
  Reflect.set(nodeModule, "_resolveFilename", answer);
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

/** The paths of the base that a hook serves now. */
export const servedBase = () => activeBases()[0]?.paths;

function activeBases(from: readonly SideHook[] = hooks): ActiveBase[] {
  return from.flatMap(({ side, ...hook }) => {
    const paths = side()?.base;
    return paths ? [{ ...hook, paths }] : [];
  });
}

const decided = (active: readonly ActiveHook[]): boolean =>
  active.some(({ decides }) => decides);

/**
 * The file that an importer gets in the working tree. Node answers each call that it can
 * answer, and `native` gives its exact answer. `fallback` tells whether the hooks can look for
 * a package that Node does not find. Otherwise, they only record the names that Node tried.
 */
function workingFile(
  active: readonly ActiveHook[],
  conditions: string[],
  call: Request,
  fallback: boolean,
  native: () => unknown,
): unknown {
  running = true;
  try {
    const found = native();
    if (typeof found === "string") recordFile(active, conditions, call, found);
    return found;
  } catch (error) {
    if (searched(call) || !viteMissingImport(error)) throw error;
    const find = () => {
      throw error;
    };
    try {
      const found = runHooks(
        active,
        conditions,
        fallback ? call : { ...call, find },
      );
      if (fallback) return found;
    } catch {
      // The error of Node names the request.
    }
    throw error;
  } finally {
    running = false;
  }
}

/**
 * The file that an importer gets on the base. Node answers first, and the hooks
 * map a repository file of another side that the base has. An importer in the base
 * sources gets a package of the installation from the hooks. A folder above the
 * base can also have that package, so another answer of Node does not count.
 */
function baseFile(
  active: readonly ActiveBase[],
  conditions: string[],
  call: Request,
): string {
  const { request, importer, options, find } = call;
  const chosen = searched(call);
  const hooked =
    !chosen &&
    (decided(active) ||
      active.some(({ paths }) => baseSource(paths, importer)));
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
  if (active.some(({ paths }) => inside(paths.sourceRoot, real))) {
    recordFile(active, conditions, call, found);
    return found;
  }
  if (decided(active)) return mapFile(active, conditions, call, found);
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
  active: readonly ActiveBase[],
  conditions: string[],
  call: Request,
  found: string,
): string {
  if (decided(active))
    return runHooks(active, conditions, { ...call, find: () => found });
  const context = requestContext(conditions, call);
  const paths = active.map(({ paths }) => paths);
  const file = sideFile(paths, call.request, found, context);
  return runHooks(active, conditions, {
    ...call,
    request: file,
    find: () => file,
  });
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

const baseSource = (paths: ModulePaths, file: string): boolean =>
  inside(paths.sourceRoot, file) && paths.repositoryOwned(file);
