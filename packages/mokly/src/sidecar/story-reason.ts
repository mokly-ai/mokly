import path from "node:path";
import { fileURLToPath } from "node:url";
import { types } from "node:util";

import type { Generation } from "./bundle.js";
import { pathPrefix, printedName, urlStart } from "./diagnostic-paths.js";
import { replacePaths, thrownText } from "./diagnostic-text.js";
import type { DiagnosticPath, PathRules } from "./diagnostic-text.js";
import { KnownRoots } from "./known-roots.js";
import { ModulePaths } from "./module-paths.js";
import { inside, logical } from "./path-scope.js";
import { resolutionOptions } from "./resolution.js";

const reasonRules = {
  start: new RegExp(`(?<![\\w./\\\\-])${pathPrefix.source}`),
  quoted: { before: /(?:)/, rest: /[^"'`\r\n]*/ },
  url: new RegExp(`${urlStart.source}[^\\s"'\x60<>«»),;]*`),
  hosts: false,
  afterRoot: /[\\/]/,
  nameUrl: (url) => url,
} satisfies Omit<PathRules, "name">;
const names = new WeakMap<Generation, ModulePaths>();

/** The reason of a failed story, in which each path outside every root is `…`. */
export function storyReason(generation: Generation, error: unknown): string {
  const { sourceRoot, moduleResolution } = generation.params;
  const roots = new KnownRoots([
    sourceRoot,
    ...generation.dependencyRoots,
    ...resolutionOptions(sourceRoot, moduleResolution).nodePaths,
    moduleResolution.dependencyRoot,
  ]);
  return replacePaths(thrownText(error, types.isNativeError), roots, {
    ...reasonRules,
    name: (path) => path.prefix + reasonName(generation, path) + path.position,
  });
}

function reasonName(
  generation: Generation,
  { file: value, root }: DiagnosticPath,
): string {
  if (root?.personal) return "…";
  try {
    const file = /^file:/iu.test(value)
      ? fileURLToPath(value, { windows: root?.windows ?? path.sep === "\\" })
      : value;
    const canonical = root ? root.real + file.slice(root.file.length) : file;
    return logicalPath(generation, canonical, root?.real);
  } catch {
    return "…";
  }
}

function logicalPath(
  generation: Generation,
  file: string,
  knownRoot?: string,
): string {
  if (!path.isAbsolute(file)) return "…";
  try {
    let paths = names.get(generation);
    if (!paths) {
      paths = ModulePaths.createSync(generation.params);
      names.set(generation, paths);
    }
    return printedName(paths.name(file), file);
  } catch {
    const root = knownRoot ?? generation.params.sourceRoot;
    return inside(root, file) ? printedName(logical(root, file), file) : "…";
  }
}
