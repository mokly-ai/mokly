import { existsSync } from "node:fs";
import nodeModule, { createRequire, isBuiltin } from "node:module";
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

/** The module that makes a request, as `Module._resolveFilename` gets it. */
export type Parent = { filename?: string | null; paths?: string[] } | undefined;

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
 * `require.resolve` runs the module hooks first. Only this function gets the `paths`. A hook
 * that `decides` gets the file that Node found.
 */
export function answerPaths(
  native: Parameters<typeof Reflect.apply>[0],
  bases: () => ModulePaths[],
  decides: () => boolean,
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
    const [request, parent, isMain] = args as [string, Parent, boolean];
    const found =
      sides.length &&
      searchPaths(
        sides,
        { paths: options.paths, parent },
        (paths, parent) =>
          String(find([request, parent, isMain, { ...options, paths }])),
        (file) => (decides() ? file : sideFile(sides, request, file)),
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
 *
 * A resolver of the project can drop `paths`, and then Node searches from the parent. So a
 * search of the installation also takes the package folders of the matching file there.
 */
export function searchPaths(
  bases: readonly ModulePaths[],
  { paths, parent }: { paths: string[]; parent: Parent },
  find: (paths: string[], parent: Parent) => string,
  side: (file: string) => string,
): string | undefined {
  const search = (paths: string[], installed = false) => {
    let file: string;
    try {
      file = find(paths, installed ? installedParent(bases, parent) : parent);
    } catch (error) {
      if (!viteMissingImport(error)) throw error;
      return undefined;
    }
    try {
      return installed ? side(file) : file;
    } catch {
      // Only another side has the file.
      return undefined;
    }
  };
  // Node refuses another value itself in the last search.
  const valid =
    Array.isArray(paths) && paths.every((folder) => typeof folder === "string");
  for (const folder of valid ? paths : []) {
    const own = search([folder]);
    const base = bases.find(({ sourceRoot }) => inside(sourceRoot, folder));
    if (own !== undefined && (!base || inside(base.sourceRoot, own)))
      return own;
    const found = base && search([installedPath(base, folder)], true);
    if (found !== undefined) return found;
    if (own !== undefined) return own;
  }
  return search(paths, true);
}

/** The path of the installation that matches a path of the base sources. */
function installedPath(
  { dependencyRoot, sourceRoot }: ModulePaths,
  file: string,
): string {
  return dependencyRoot
    ? path.join(dependencyRoot, logical(sourceRoot, file))
    : file;
}

/** The caller with the package folders of its matching file in the installation. */
function installedParent(
  bases: readonly ModulePaths[],
  parent: Parent,
): Parent {
  const file = parent?.filename;
  const base = file && bases.find(({ sourceRoot }) => inside(sourceRoot, file));
  if (!base) return parent;
  const { resolve } = createRequire(installedPath(base, file));
  // Node reads the manifest of the caller and relative names from the file name.
  return Object.assign(new nodeModule.Module(file), {
    filename: file,
    paths: resolve.paths("package") ?? [],
  });
}

/** Whether the base has the repository file of another side, such as the working tree. */
export function hasBaseFile(paths: ModulePaths, real: string): boolean {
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
