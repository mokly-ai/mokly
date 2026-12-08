import path from "node:path";

import type { BundleParams } from "../generated/sidecar/BundleParams.js";

import { firstRenderer } from "./part-renderers.js";
import { logical } from "./path-scope.js";
import { confinedFile } from "./paths.js";
import { previewModules, probePreviews } from "./storybook-folders.js";
import type { PreviewProbe } from "./storybook-folders.js";

export const virtualEntry = "mokly-entry";

/** The one renderer of a Vite graph, and whether the graph defers its import. */
export interface GraphRenderer {
  file: string | undefined;
  deferred: boolean;
}

/**
 * The virtual entry module: it imports every entry, story, and renderer file
 * and exports them by logical path. `inputPaths` maps each logical path to its
 * confined real file. Captured previews supply the selection. Missing
 * evidence uses the file probes. A Vite graph names its renderer in `graph`.
 */
export async function entryModule(
  params: BundleParams,
  capturedPreviews?: PreviewProbe,
  graph?: GraphRenderer,
) {
  const rendererFile = graph ? graph.file : firstRenderer(params);
  const deferRenderer = graph?.deferred === true;
  const files = [
    ...params.entryFiles,
    ...params.storiesFiles,
    ...(rendererFile ? [rendererFile] : []),
  ];
  const inputPaths = new Map<string, string>();
  for (const file of files)
    inputPaths.set(
      logical(params.sourceRoot, path.resolve(params.sourceRoot, file)),
      await confinedFile(params.sourceRoot, file),
    );
  const previewProbe = capturedPreviews ?? (await probePreviews(params));
  const previews = new Map(previewModules(previewProbe.selections));
  const renderer =
    deferRenderer && rendererFile
      ? path.resolve(params.sourceRoot, rendererFile)
      : undefined;
  const imports = (renderer ? files.slice(0, -1) : files).map((file, index) => {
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
  if (rendererFile && !deferRenderer)
    imports.push(`export const renderer = m${files.length - 1};`);
  if (renderer)
    imports.push(
      `export const loadRenderer = () => import(${JSON.stringify(renderer)});`,
    );
  return {
    contents: imports.join("\n"),
    inputPaths,
    previews,
    previewProbe,
    renderer,
  };
}
