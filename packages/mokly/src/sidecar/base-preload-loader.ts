/**
 * The asynchronous loader of a base process. Node uses it to find the loaders of the project that it
 * loads later, and their imports. `base-preload.ts` registers it with the module that names such a
 * loader, and the core names it in front of a `--loader` of the project.
 */
import type { InitializeHook, ResolveHook } from "node:module";
import { pathToFileURL } from "node:url";

import { addressFile, PreloadPackages } from "./preload-packages.js";

const packages = new PreloadPackages(new URL(import.meta.url).search.slice(1));

export const initialize: InitializeHook<string | undefined> = (file) => {
  if (file !== undefined) packages.followLoader(file);
};

export const resolve: ResolveHook = async (specifier, context, next) => {
  const importer = addressFile(context.parentURL);
  let found;
  try {
    found = await next(specifier, context);
  } catch (error) {
    const place = packages.place(specifier, importer, error);
    if (!place) throw error;
    const parentURL = pathToFileURL(place).href;
    try {
      const answer = await next(specifier, { ...context, parentURL });
      found = packages.sideAnswer(answer);
    } catch {
      // The error of Node names the importer of the base.
    }
    if (!found) throw error;
  }
  packages.followAnswer(found, importer);
  return found;
};
