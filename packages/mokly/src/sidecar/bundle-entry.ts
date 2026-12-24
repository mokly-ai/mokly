import path from "node:path";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";

import { rendererFiles } from "./part-renderers.js";
import { logical } from "./path-scope.js";
import { confinedFile } from "./paths.js";
import { previewModules, probePreviews } from "./storybook-folders.js";
import type { PreviewProbe } from "./storybook-folders.js";

export const virtualEntry = "mokly-entry";

/**
 * The virtual entry module: it imports every entry, story, and renderer file
 * and exports them by logical path. `inputPaths` maps each logical path to its
 * confined real file. Captured previews supply the selection. Missing
 * evidence uses the file probes. The entry imports the renderer of each part
 * once and exports it by part. A Vite folder graph names the renderer modules
 * that it defers in `deferred`: the entry then exports a loader for each, and
 * `deferred` of the result maps the absolute path of each to its module.
 */
export async function entryModule(
  params: BundleParams,
  capturedPreviews?: PreviewProbe,
  deferred?: readonly string[],
) {
  const renderers = deferred ?? rendererFiles(params);
  const files = [...params.entryFiles, ...params.storiesFiles, ...renderers];
  const inputPaths = new Map<string, string>();
  for (const file of files)
    inputPaths.set(
      logical(params.sourceRoot, path.resolve(params.sourceRoot, file)),
      await confinedFile(params.sourceRoot, file),
    );
  const previewProbe = capturedPreviews ?? (await probePreviews(params));
  const previews = new Map(previewModules(previewProbe.selections));
  const loaders = new Map(
    (deferred ?? []).map(
      (file) => [path.resolve(params.sourceRoot, file), file] as const,
    ),
  );
  const statics = files.slice(0, files.length - (deferred?.length ?? 0));
  const imports = statics.map((file, index) => {
    const specifier = JSON.stringify(path.resolve(params.sourceRoot, file));
    return `import * as m${index} from ${specifier};`;
  });
  if (previews.size) {
    const bindings: string[] = [];
    for (const [folder, file] of previews) {
      const name = `p${bindings.length}`;
      const specifier = JSON.stringify(path.resolve(params.sourceRoot, file));
      imports.push(
        params.vite
          ? `import * as ${name} from ${specifier};`
          : `const ${name} = require(${specifier});`,
      );
      bindings.push(`[${JSON.stringify(folder)}]:${name}`);
    }
    imports.push(`export const previews = {${bindings.join(",")}};`);
  }
  imports.push(
    `export const entries = {${params.entryFiles.map((file, index) => `${JSON.stringify(logical(params.sourceRoot, path.resolve(params.sourceRoot, file)))}:m${index}`).join(",")}};`,
  );
  imports.push(
    `export const stories = {${params.storiesFiles.map((file, index) => `${JSON.stringify(logical(params.sourceRoot, path.resolve(params.sourceRoot, file)))}:m${index + params.entryFiles.length}`).join(",")}};`,
  );
  const first = params.entryFiles.length + params.storiesFiles.length;
  imports.push(
    ...(deferred
      ? loaderExports(loaders)
      : rendererExports(params, renderers, first)),
  );
  return {
    contents: imports.join("\n"),
    inputPaths,
    previews,
    previewProbe,
    deferred: loaders,
  };
}

/**
 * The graph name of each module of `inputPaths` that the virtual entry imports,
 * by its logical path. `entryModules` holds the compiler's own entry edges by
 * the absolute path that the entry names, so a module without an edge has no
 * name.
 */
export function rootModules(
  root: string,
  inputPaths: ReadonlyMap<string, string>,
  entryModules: ReadonlyMap<string, string>,
): Record<string, string> {
  return Object.fromEntries(
    [...inputPaths.keys()].flatMap((name) => {
      const module = entryModules.get(path.resolve(root, name));
      return module === undefined ? [] : [[name, module] as const];
    }),
  );
}

/**
 * The renderer exports of a virtual entry whose renderer imports start at
 * module `first`: `renderers` maps each part that names a renderer to its
 * module.
 */
function rendererExports(
  params: BundleParams,
  renderers: readonly string[],
  first: number,
): string[] {
  const byPart = (params.parts ?? []).flatMap(({ renderer }, part) =>
    renderer ? [`${part}:m${first + renderers.indexOf(renderer)}`] : [],
  );
  return byPart.length
    ? [`export const renderers = {${byPart.join(",")}};`]
    : [];
}

/**
 * The `loadRenderers` export of a Vite folder graph: a loader of each deferred
 * renderer, by its module, from the absolute path of each module.
 */
function loaderExports(loaders: ReadonlyMap<string, string>): string[] {
  const entries = [...loaders].map(
    ([file, name]) =>
      `${JSON.stringify(name)}:() => import(${JSON.stringify(file)})`,
  );
  return entries.length
    ? [`export const loadRenderers = {${entries.join(",")}};`]
    : [];
}
