import type { Renderer } from "../authoring/types.js";
import type { BundleParams } from "../generated/sidecar/BundleParams.js";
import type { BundlePart } from "../generated/sidecar/BundlePart.js";

import type { BundleExports } from "./bundle-exports.js";

/** The parts of a request, which hold the renderer module of each part. */
export interface PartSettings {
  parts?: readonly BundlePart[];
}

/** The parts of a request and the part of each entry module and stories file. */
export type FilePartSettings = Pick<BundleParams, "parts" | "fileParts">;

/** The renderer module of each part that names one, once each, in part order. */
export function rendererFiles({ parts }: PartSettings): string[] {
  return [
    ...new Set(
      (parts ?? []).flatMap(({ renderer }) => (renderer ? [renderer] : [])),
    ),
  ];
}

/**
 * The renderer module of each part of `files`, once each, in part order: the
 * renderers that a Vite folder graph of those files runs.
 */
export function partRenderers(
  params: FilePartSettings,
  files: readonly string[],
): string[] {
  const parts = new Set(files.map((file) => params.fileParts?.[file]));
  return rendererFiles({
    parts: (params.parts ?? []).filter((_, part) => parts.has(part)),
  });
}

/**
 * The renderer of a screen or component render: the renderer of the part of
 * the module that the handle names, from the exports of the graph of that
 * module, or none when that part names none.
 */
export function handleRenderer(
  params: FilePartSettings,
  exports: BundleExports | undefined,
  handle: string,
): Renderer | undefined {
  const part = params.fileParts?.[handle.slice(0, handle.lastIndexOf("#"))];
  if (part === undefined || !params.parts?.[part]?.renderer) return undefined;
  const module = exports?.renderers?.[part];
  if (typeof module?.default !== "function")
    throw new Error("renderer default export must be a function");
  return module.default as Renderer;
}
