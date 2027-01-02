import { existsSync, statSync } from "node:fs";
import type {
  LoadHookSync,
  ResolveFnOutput,
  ResolveHookContext,
} from "node:module";

import type { ModulePaths } from "./module-paths.js";
import { selectedFile } from "./vite-hook-answers.js";
import { sideModule } from "./vite-node-files.js";

/** A module of a base, and the address that a hook of the project gave for it. */
interface LateModule {
  own: string;
  given: string;
}

const late = new Map<string, LateModule>();
/** The module whose load hooks run now. */
let loading: LateModule | undefined;

/**
 * The module of a base for an answer that no hook of Mokly saw. The address of the answer selects
 * the file, and not the name of the request, which can look like the name of a package. The hook
 * can also name a folder for a module whose source it gives.
 */
export function lateAnswer(
  paths: ModulePaths | undefined,
  context: ResolveHookContext,
  answer: ResolveFnOutput,
): ResolveFnOutput {
  const given = answer.url;
  if (!paths || !isFile(selectedFile(given))) return answer;
  const mapped = sideModule(paths, given, context, answer);
  if (mapped === answer) return answer;
  const own = plain(mapped.url) + given.slice(plain(given).length);
  // Node would load one module for two addresses of the project, such as a file and a link to it.
  if (late.has(own) && late.get(own)!.given !== given) return answer;
  late.set(own, { own, given });
  return { ...answer, url: own };
}

/** Load a module with the address that the load hooks of the project know. */
export const firstLoad: LoadHookSync = (url, context, nextLoad) => {
  const module = late.get(url);
  if (!module) return nextLoad(url, context);
  const outer = loading;
  loading = module;
  try {
    return nextLoad(module.given, context);
  } finally {
    loading = outer;
  }
};

/** Let a load hook of Mokly, which runs after the ones of the project, read the file of the base. */
export function sideLoad(load?: LoadHookSync): { load?: LoadHookSync } {
  if (!load) return {};
  return {
    load: (url, context, nextLoad) =>
      load(url === loading?.given ? loading.own : url, context, nextLoad),
  };
}

const plain = (url: string): string => url.split(/[?#]/u, 1)[0]!;

/** A hook can also give the source for an address that names no file, or one that no file can have. */
const isFile = (file: string | undefined): boolean =>
  file !== undefined && existsSync(file) && statSync(file).isFile();
