/**
 * The `--require` module that the core puts in front of the other modules of `NODE_OPTIONS` in a base
 * process, when Node cannot load these there. Each process and each thread that the base starts also
 * runs it. It changes only lookups that `PreloadPackages` knows.
 */
import nodeModule, {
  createRequire,
  registerHooks,
  syncBuiltinESMExports,
} from "node:module";
import { pathToFileURL } from "node:url";
import { isInternalThread } from "node:worker_threads";

import { addressFile, PreloadPackages } from "./preload-packages.js";
import type { Parent, ResolveOptions } from "./resolve-paths.js";

const packages = PreloadPackages.ofThread();
/** The errors of lookups in folders that the caller gives. */
const final = new WeakSet<object>();
if (packages) {
  answerRequires(packages);
  // The thread of the asynchronous loaders takes no such hook. There, the loader has this work.
  if (!isInternalThread) answerImports(packages);
  answerRegister(packages);
}

function answerRequires(packages: PreloadPackages): void {
  const native: unknown = Reflect.get(nodeModule, "_resolveFilename");
  if (typeof native !== "function") return;
  Reflect.set(nodeModule, "_resolveFilename", (...args: unknown[]) => {
    const [request, parent, , options] = args as [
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
      const paths = options?.paths?.map((folder) => packages.installed(folder));
      try {
        const answer = createRequire(place).resolve(
          request,
          paths && { paths },
        );
        found = packages.side(answer);
      } catch {
        // The error of Node names the importer of the base.
      }
      if (found === undefined) {
        if (paths) final.add(error as object);
        throw error;
      }
    }
    if (typeof found === "string") packages.follow(found, importer);
    return found;
  });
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
        const parentURL = pathToFileURL(place).href;
        try {
          found = packages.sideAnswer(
            next(specifier, { ...context, parentURL }),
          );
        } catch {
          // The error of Node names the importer of the base.
        }
        if (!found) throw error;
      }
      packages.followAnswer(found, importer);
      return found;
    },
  });
}

/** Node looks up an asynchronous loader in the thread of the loaders, which has no hook of this file. */
function answerRegister(packages: PreloadPackages): void {
  const { register } = nodeModule;
  if (typeof register !== "function") return;
  const loader = new URL("./base-preload-loader.js", import.meta.url);
  loader.search = packages.text;
  nodeModule.register = ((...args: Parameters<typeof register>) => {
    const file = registrant(...args);
    if (file !== undefined && packages.inBase(file))
      register(loader, { data: file });
    return register(...args);
  }) as typeof register;
  syncBuiltinESMExports();
}

/** The file that registers a loader, or the loader itself when its address tells no such file. */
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
