/**
 * The `--require` module that the core puts in front of the other modules of `NODE_OPTIONS` in a base
 * process, when Node cannot load these there. Each process and each thread that the base starts also
 * runs it. It changes only lookups that `PreloadPackages` knows.
 */
import nodeModule, { registerHooks, syncBuiltinESMExports } from "node:module";
import type { ResolveFnOutput } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { getCallSites } from "node:util";
import { isInternalThread } from "node:worker_threads";

import { addressFile, PreloadPackages } from "./preload-packages.js";
import type { Lookup } from "./preload-packages.js";
import type { Parent, ResolveOptions } from "./resolve-paths.js";

const packages = PreloadPackages.ofThread();
/** The errors of lookups in folders that the caller gives. */
const final = new WeakSet<object>();
/** Whether Node still loads the `--require` modules, which it does without a pause. */
let starts = true;
if (packages) {
  answerRequires(packages);
  // The thread of the asynchronous loaders takes no such hook. There, the loader has this work.
  if (!isInternalThread) answerImports(packages);
  answerRegister(packages);
  queueMicrotask(() => (starts = false));
}

function answerRequires(packages: PreloadPackages): void {
  const native: unknown = Reflect.get(nodeModule, "_resolveFilename");
  if (typeof native !== "function") return;
  Reflect.set(nodeModule, "_resolveFilename", (...args: unknown[]) => {
    const [request, parent, main, options] = args as [
      string,
      Parent,
      boolean?,
      ResolveOptions?,
    ];
    const importer = parent?.filename ?? undefined;
    let found: unknown;
    try {
      found = Reflect.apply(native, nodeModule, args);
    } catch (error) {
      const place = packages.place(request, importer, error);
      if (!place) throw error;
      const { paths, ...rest } = options ?? {};
      const folders = paths?.map((folder) => packages.installed(folder));
      const answer = answerFrom(packages, request, place, (file) => {
        // A package that names itself does not use the folders. A hook can choose the conditions.
        const searched = folders && file === place ? { paths: folders } : {};
        const from = [request, moduleAt(file), main, { ...rest, ...searched }];
        const found = Reflect.apply(native, nodeModule, from) as string;
        return { url: pathToFileURL(found).href };
      });
      if (!answer) {
        if (paths) final.add(error as object);
        throw error;
      }
      found = addressFile(answer.url);
    }
    if (typeof found === "string") packages.follow(found, importer);
    return found;
  });
}

/** A module for lookups from the place of `file`. */
function moduleAt(file: string): NodeJS.Module {
  const folders = Reflect.get(nodeModule, "_nodeModulePaths") as (
    folder: string,
  ) => string[];
  const paths = folders(path.dirname(file));
  return Object.assign(new nodeModule(file), { filename: file, paths });
}

function answerImports(packages: PreloadPackages): void {
  registerHooks({
    resolve(specifier, context, next) {
      const importer = addressFile(context.parentURL);
      let found;
      try {
        found = next(specifier, context);
      } catch (error) {
        const place = packages.place(specifier, importer, error);
        if (!place || final.has(error as object)) throw error;
        found = answerFrom(packages, specifier, place, (file) =>
          next(specifier, { ...context, parentURL: pathToFileURL(file).href }),
        );
        if (!found) throw error;
      }
      packages.followAnswer(found, importer);
      return found;
    },
  });
}

/**
 * The answer of a lookup from a place of the installation. Without one, the error of Node names the
 * importer of the base.
 */
function answerFrom(
  packages: PreloadPackages,
  request: string,
  place: string,
  find: (file: string) => ResolveFnOutput,
): ResolveFnOutput | undefined {
  const from = (file: string): Lookup => {
    try {
      return { found: find(file) };
    } catch (error) {
      return { error };
    }
  };
  const answer = from(place);
  if ("error" in answer) return undefined;
  const own = packages.own(answer.found);
  return own === undefined
    ? answer.found
    : packages.sideAnswer(request, answer.found, own, from(own));
}

/** Node looks up an asynchronous loader in the thread of the loaders, which has no hook of this file. */
function answerRegister(packages: PreloadPackages): void {
  const { register } = nodeModule;
  if (typeof register !== "function") return;
  const loader = new URL("./base-preload-loader.js", import.meta.url);
  loader.search = packages.text;
  nodeModule.register = ((...args: Parameters<typeof register>) => {
    const from = registrant(...args);
    if (
      from !== undefined &&
      packages.inBase(from) &&
      registers(packages, from)
    ) {
      // The main thread registers the same loader, after Node made this thread for it.
      if (isInternalThread && starts) return;
      register(loader, { data: from });
    }
    return register(...args);
  }) as typeof register;
  syncBuiltinESMExports();
}

/** Whether a module of `NODE_OPTIONS`, or a file of the base that it loads, registers a loader now. */
function registers(packages: PreloadPackages, from: string): boolean {
  return (
    packages.follows(from) ||
    getCallSites(200).some(({ scriptName }) =>
      packages.follows(addressFile(scriptName) ?? scriptName),
    )
  );
}

/** The place from which Node looks up a loader, or the loader itself when its address is complete. */
function registrant(
  specifier: string | URL,
  parent?: string | URL | { parentURL?: string | URL | undefined } | null,
): string | undefined {
  const from =
    parent && typeof parent === "object" && "parentURL" in parent
      ? parent.parentURL
      : parent;
  return addressFile(String(from)) ?? addressFile(String(specifier));
}
