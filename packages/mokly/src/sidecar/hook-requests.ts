import { isBuiltin } from "node:module";
import type {
  ResolveFnOutput,
  ResolveHookContext,
  ResolveHookSync,
} from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { getCallSites } from "node:util";

import type { Parent, ResolveOptions } from "./resolve-paths.js";
import { pathImport } from "./vite-import-probes.js";
import { viteMissingImport } from "./vite-lookup-paths.js";
import { searchedFile } from "./vite-require-search.js";

/**
 * A resolve hook of Mokly. `resolving` tells that Mokly runs it for a `require.resolve`, in a
 * release where Node runs no hook for that call.
 */
export type ResolveHook = (
  ...args: [...Parameters<ResolveHookSync>, resolving?: boolean]
) => ResolveFnOutput;

/** More frames than Mokly has above the call of Node. */
const callSites = 6;
/** More frames than one call of Node and its hooks has. */
const hookCallSites = 60;
let selecting = false;

export interface ActiveHook {
  resolve: ResolveHook;
  /** Whether the hook selects the module for the file `importer`, whatever Node finds. */
  selects?: (specifier: string, importer: string) => boolean;
  /** Whether the hook also decides on a file of the working tree that the base lacks. */
  decides?: boolean;
}

/** A `require.resolve` that runs no module hook of Node. */
export interface Request {
  request: string;
  importer: string;
  parent: Parent;
  options: ResolveOptions | undefined;
  /** The answer of Node alone. */
  find: (request: string, options?: ResolveOptions, from?: Parent) => string;
}

/** Whether the caller tells where to search. The hooks do not know its options. */
export function searched({ request, options }: Request): boolean {
  // Node looks up a `#` name without `paths`.
  return (
    !request.startsWith("#") &&
    Object.values(options ?? {}).some((value) => value != null)
  );
}

/** Let the hooks record the file that Node `found`. Its answer stays. */
export function recordFile(
  active: readonly ActiveHook[],
  conditions: string[],
  call: Request,
  found: string,
): void {
  const { request } = call;
  // The lookup of a path also has the candidates before its file.
  const named = request.startsWith("#") || pathImport(request);
  try {
    runHooks(active, conditions, {
      ...call,
      request: named && !searched(call) ? request : found,
      find: () => found,
    });
  } catch {
    // A file that no hook can take is no input.
  }
}

/**
 * The file that a hook selects for a `require.resolve`, or the one that `find` gives for this
 * side when no hook selects one. `find` runs first, so each error stays that does not say that
 * there is no file. Its hooks do nothing then, because the caller does not get its file. A
 * resolver of the project can make requests of its own meanwhile, and they get no selected file.
 */
export function selectedFile<T extends ActiveHook>(
  active: readonly T[],
  conditions: string[],
  call: Request,
  find: (active: readonly T[]) => unknown,
): unknown {
  const { request, importer } = call;
  if (
    selecting ||
    !active.some(({ selects }) => selects?.(request, importer)) ||
    !requireResolves()
  )
    return find(active);
  selecting = true;
  try {
    find(active.map((hook) => ({ ...hook, resolve: unchanged })));
  } catch (error) {
    if (!viteMissingImport(error)) throw error;
  } finally {
    selecting = false;
  }
  return runHooks(active, conditions, call);
}

const unchanged: ResolveHook = (specifier, context, next) =>
  next(specifier, context);

const helpers = "node:internal/modules/helpers";

/** Whether `require.resolve` of Node made the request. A tool can give the same arguments. */
function requireResolves(): boolean {
  const caller = getCallSites(callSites).find(({ scriptName }) =>
    scriptName.startsWith("node:"),
  );
  return caller?.functionName === "resolve" && caller.scriptName === helpers;
}

/**
 * Whether Node runs its module hooks now for a `require.resolve`, in a release that runs them
 * for that call. A `require`, and a tool that calls the loader itself, look the same to a hook.
 */
export function hookResolves(): boolean {
  const caller = getCallSites(hookCallSites).find(
    ({ functionName, scriptName }) =>
      scriptName === helpers ||
      (scriptName === "node:internal/modules/cjs/loader" &&
        functionName !== "resolveForCJSWithHooks"),
  );
  return caller?.scriptName === helpers && caller.functionName === "resolve";
}

export function requestContext(
  conditions: string[],
  { importer }: Request,
): ResolveHookContext {
  const parentURL = pathToFileURL(importer).href;
  return { conditions, importAttributes: {}, parentURL };
}

/** Run the hooks for a request, as Node does for an import. */
export function runHooks(
  active: readonly ActiveHook[],
  conditions: string[],
  call: Request,
): string {
  const { request, parent, options, find } = call;
  let [name, foundUrl] = ["", ""];
  const next = (
    [hook, ...rest]: readonly ActiveHook[],
    specifier: string,
    context: ResolveHookContext,
  ): ResolveFnOutput => {
    if (hook)
      return hook.resolve(
        specifier,
        context,
        (specifier, changed) =>
          next(rest, specifier, { ...context, ...changed }),
        true,
      );
    name = searchedFile(specifier, parent, (request, from) =>
      find(request, options, from),
    );
    foundUrl = isBuiltin(name) ? `node:${name}` : pathToFileURL(name).href;
    return { url: foundUrl };
  };
  const { url } = next(active, request, requestContext(conditions, call));
  return url === foundUrl ? name : fileURLToPath(url);
}
