/**
 * The asynchronous loader of a base process. Node uses it to find the loaders of the project that it
 * loads later, and their imports. `base-preload.ts` registers it with the module that names such a
 * loader, and the core names it in front of a `--loader` of the project.
 */
import type { InitializeHook, ResolveHook } from "node:module";
import { pathToFileURL } from "node:url";

import { addressFile, PreloadPackages } from "./preload-packages.js";
import type { Lookup } from "./preload-packages.js";

const packages = new PreloadPackages(new URL(import.meta.url).search.slice(1));

export const initialize: InitializeHook<string | undefined> = (file) => {
  if (file !== undefined) packages.followLoader(file);
};

export const resolve: ResolveHook = async (specifier, context, next) => {
  const importer = addressFile(context.parentURL);
  const from = async (place: string): Promise<Lookup> => {
    try {
      const parentURL = pathToFileURL(place).href;
      return { found: await next(specifier, { ...context, parentURL }) };
    } catch (error) {
      return { error };
    }
  };
  let found;
  try {
    found = await next(specifier, context);
  } catch (error) {
    const place = packages.place(specifier, importer, error);
    const answer = place && (await from(place));
    // Otherwise the error of Node names the importer of the base.
    if (!answer || "error" in answer) throw error;
    const own = packages.own(answer.found);
    found =
      own === undefined
        ? answer.found
        : packages.sideAnswer(specifier, answer.found, own, await from(own));
    if (!found) throw error;
  }
  packages.followAnswer(found, importer);
  return found;
};
