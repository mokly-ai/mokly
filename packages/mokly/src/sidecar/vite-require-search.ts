import nodeModule, { createRequire, isBuiltin } from "node:module";

import type { Parent } from "./resolve-paths.js";
import { bareSpecifier } from "./specifier.js";

/** The options that Node gives the lookup of a `require` after the hooks ran for it. */
interface RequireOptions {
  conditions?: Iterable<string>;
}

/** Find the file of `request` from another importer, without a hook of the project. */
export type FindRequired = (request: string, importer: string) => string;

/** Select the file of a package that a `require` asks for. */
type Search = (request: string, find: FindRequired) => string;

type Lookup = (...args: unknown[]) => unknown;

let search: Search | undefined;

/**
 * Run a lookup of Node, and let `own` select the file of a package at its end. Node finds the file
 * of a `require` with one function after each hook of the project ran. So a hook gets the name and
 * the importer of the author one time, also when `own` then looks from other importers. A resolver
 * that the project put in place of that function gets each of those lookups, and the error of Node.
 */
export function searchRequire<T>(own: Search, run: () => T): T {
  const native = nodeLookup();
  const searched: Lookup = function (this: unknown, ...args) {
    const [request, parent, isMain, options] = args as [
      string,
      Parent,
      boolean,
      RequireOptions | undefined,
    ];
    if (
      search !== own ||
      !options?.conditions ||
      !bareSpecifier(request) ||
      isBuiltin(request)
    )
      return Reflect.apply(native, this, args);
    // A hook can change the conditions, and some releases accept only a set of them.
    const conditions = new Set(options.conditions);
    const find: FindRequired = (request, importer) =>
      String(
        Reflect.apply(native, this, [
          request,
          parent?.filename === importer ? parent : moduleAt(importer),
          isMain,
          { ...options, conditions },
        ]),
      );
    return withoutSearch(() => own(request, find));
  };
  Reflect.set(nodeModule, "_resolveFilename", searched);
  try {
    return withSearch(own, run);
  } finally {
    // A hook of the project can install a resolver of its own while it runs.
    if (nodeLookup() === searched)
      Reflect.set(nodeModule, "_resolveFilename", native);
  }
}

/** Find the file of a `require` as Node does after the hooks, with each resolver of the project. */
export function requiredFile(
  request: string,
  importer: string,
  conditions: Iterable<string>,
): string {
  const options = { conditions: new Set(conditions) };
  return String(
    Reflect.apply(nodeLookup(), nodeModule, [
      request,
      moduleAt(importer),
      false,
      options,
    ]),
  );
}

/** A hook of the project can make a request of its own, and it gets no search of another one. */
export function withoutSearch<T>(run: () => T): T {
  return withSearch(undefined, run);
}

function withSearch<T>(own: Search | undefined, run: () => T): T {
  const outer = search;
  search = own;
  try {
    return run();
  } finally {
    search = outer;
  }
}

function nodeLookup(): Lookup {
  return Reflect.get(nodeModule, "_resolveFilename") as Lookup;
}

/** A module at `file` that did not load. Node reads its name and its package folders. */
function moduleAt(file: string): NodeJS.Module {
  return Object.assign(new nodeModule.Module(file), {
    filename: file,
    paths: createRequire(file).resolve.paths("package") ?? [],
  });
}
