import nodeModule, { isBuiltin } from "node:module";
import type {
  ResolveFnOutput,
  ResolveHookContext,
  ResolveHookSync,
} from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import type { ModulePaths } from "./module-paths.js";
import { inside, logical } from "./path-scope.js";
import { requireStarts } from "./vite-late-loads.js";
import { viteMissingImport } from "./vite-lookup-paths.js";
import { required, sideModule } from "./vite-node-files.js";

export interface ResolveOptions {
  paths?: string[];
  /** Node gives this option only after it ran the hooks for the request. */
  conditions?: unknown;
}

/** A request that the hooks pass to Node to learn whether its caller gave `paths`. */
interface Question {
  paths?: boolean;
}

/** The hooks of Mokly that run now for one request. */
interface Chain {
  hooks: Set<ResolveHookSync>;
  question?: Question;
}

let answering = false;
let chain: Chain | undefined;

/**
 * Let `resolvePaths` tell the requests apart that run `hook`. A hook of the project can
 * make a request of its own while it answers another one. It runs each hook again.
 */
export function chainedHook(hook: ResolveHookSync): ResolveHookSync {
  return (...args) => {
    const outer = chain;
    const own =
      outer && !outer.hooks.has(hook)
        ? outer
        : { hooks: new Set<ResolveHookSync>() };
    chain = own;
    own.hooks.add(hook);
    try {
      return hook(...args);
    } finally {
      own.hooks.delete(hook);
      chain = outer;
    }
  };
}

/**
 * Replace the function with which Node finds the file of a `require`, in a release where
 * `require.resolve` runs the module hooks first. Only this function gets the `paths`.
 */
export function answerPaths(
  native: Parameters<typeof Reflect.apply>[0],
  bases: () => ModulePaths[],
): void {
  answering = true;
  Reflect.set(nodeModule, "_resolveFilename", (...args: unknown[]) => {
    const options = args[3] as ResolveOptions | undefined;
    const find = (args: unknown[]): unknown =>
      Reflect.apply(native, nodeModule, args);
    const question = chain?.question;
    if (!question || options?.paths === undefined) return find(args);
    question.paths = true;
    const sides = bases();
    const found =
      sides.length &&
      searchPaths(
        sides,
        options.paths,
        (paths) => String(find(args.with(3, { ...options, paths }))),
        (file) => sideFile(sides, String(args[0]), file),
      );
    // The error of Node names the folders of the caller.
    return found || find(args);
  });
}

/**
 * The answer of Node to a `require.resolve` with `paths`, or nothing for another request.
 * Node does not tell a hook about `paths`, so the hook passes the request on to see them.
 * `select` gives the file of this side for the one that Node found.
 */
export function resolvePaths(
  specifier: string,
  context: ResolveHookContext,
  nextResolve: Parameters<ResolveHookSync>[2],
  select: (found: ResolveFnOutput) => ResolveFnOutput,
): ResolveFnOutput | undefined {
  const own = chain;
  if (own?.question) return nextResolve(specifier, context);
  if (
    !answering ||
    !own ||
    !required(context.conditions) ||
    requireStarts() ||
    // Node looks up these without `paths`.
    specifier.startsWith("#") ||
    isBuiltin(specifier)
  )
    return undefined;
  const question: Question = {};
  own.question = question;
  let found: ResolveFnOutput;
  try {
    found = nextResolve(specifier, context);
  } catch (error) {
    if (question.paths) throw error;
    return undefined;
  } finally {
    delete own.question;
  }
  return question.paths ? select(found) : undefined;
}

/** The file of the base for a file that Node found for `request`. */
export function sideFile(
  bases: readonly ModulePaths[],
  request: string,
  file: string,
  context: ResolveHookContext = {
    conditions: ["require"],
    importAttributes: {},
    parentURL: undefined,
  },
): string {
  let { href: url } = pathToFileURL(file);
  for (const paths of bases)
    ({ url } = sideModule(paths, request, context, { url }));
  return fileURLToPath(url);
}

/**
 * Search the `paths` of the caller in their order, as Node does. The sources of a base hold
 * no installation, so the matching folder of the installation is searched with each folder
 * of a base. Another folder above the base can also have the package, and it comes last.
 * `find` is the search of Node. `side` gives the file of the base, or fails without one.
 */
export function searchPaths(
  bases: readonly ModulePaths[],
  paths: readonly unknown[],
  find: (paths: string[]) => string,
  side: (file: string) => string,
): string | undefined {
  const search = (folder: string, side = (file: string) => file) => {
    let file: string;
    try {
      file = find([folder]);
    } catch (error) {
      if (!viteMissingImport(error)) throw error;
      return undefined;
    }
    try {
      return side(file);
    } catch {
      // Only another side has the file.
      return undefined;
    }
  };
  // Node refuses other values itself.
  if (
    !Array.isArray(paths) ||
    paths.some((folder) => typeof folder !== "string")
  )
    return undefined;
  for (const folder of paths) {
    const own = search(folder);
    const base = bases.find(({ sourceRoot }) => inside(sourceRoot, folder));
    const inBase = (file: string) => base && inside(base.sourceRoot, file);
    if (base?.dependencyRoot && (own === undefined || !inBase(own))) {
      const found = search(
        path.join(base.dependencyRoot, logical(base.sourceRoot, folder)),
        side,
      );
      if (found !== undefined) return found;
    }
    if (own !== undefined) return own;
  }
  return undefined;
}
