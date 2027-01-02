/**
 * The asynchronous loader of a trial. Node looks up the loaders of the project in a thread that takes
 * no other hook, and it asks the loaders that are there before them. `preload-record.ts` registers
 * this one before each loader of the project, and the core names it in front of a `--loader`.
 */
import type { ResolveHook } from "node:module";

import { ownTrial, recordFile, recordLookup } from "./preload-records.js";

const recording = ownTrial() !== undefined;

export const resolve: ResolveHook = async (specifier, context, next) => {
  const found = await next(specifier, context);
  if (recording) {
    recordLookup(found.url);
    recordFile(context.parentURL);
  }
  return found;
};
