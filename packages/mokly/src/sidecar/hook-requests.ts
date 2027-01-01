import { isBuiltin } from "node:module";
import type {
  ResolveFnOutput,
  ResolveHookContext,
  ResolveHookSync,
} from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

import type { Parent, ResolveOptions } from "./resolve-paths.js";
import { pathImport } from "./vite-import-probes.js";

/**
 * A resolve hook of Mokly. `resolving` tells that Mokly runs it for a `require.resolve`, in a
 * release where Node runs no hook for that call.
 */
export type ResolveHook = (
  ...args: [...Parameters<ResolveHookSync>, resolving?: boolean]
) => ResolveFnOutput;

export interface ActiveHook {
  resolve: ResolveHook;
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
  const { request, options, find } = call;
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
    name = find(specifier, options);
    foundUrl = isBuiltin(name) ? `node:${name}` : pathToFileURL(name).href;
    return { url: foundUrl };
  };
  const { url } = next(active, request, requestContext(conditions, call));
  return url === foundUrl ? name : fileURLToPath(url);
}
