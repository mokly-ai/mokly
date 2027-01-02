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
import type { Parent } from "./resolve-paths.js";

const loader = new URL("./base-preload-loader.js", import.meta.url).href;
const packages = PreloadPackages.ofProcess();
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
    const [request, parent] = args as [string, Parent];
    const importer = parent?.filename ?? undefined;
    let found: unknown;
    try {
      found = Reflect.apply(native, nodeModule, args);
    } catch (error) {
      const place = packages.place(request, importer, error);
      if (!place) throw error;
      try {
        found = packages.side(createRequire(place).resolve(request));
      } catch {
        // The error of Node names the importer of the base.
      }
      if (found === undefined) throw error;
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
        if (!place) throw error;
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
  nodeModule.register = ((...args: Parameters<typeof register>) => {
    const [, parent] = args;
    const from =
      typeof parent === "object" && "parentURL" in parent
        ? parent.parentURL
        : parent;
    const data = addressFile(String(from));
    if (data !== undefined && packages.inBase(data)) register(loader, { data });
    return register(...args);
  }) as typeof register;
  syncBuiltinESMExports();
}
