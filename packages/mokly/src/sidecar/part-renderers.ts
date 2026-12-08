import type { Renderer } from "../authoring/types.js";
import type { BundleParams } from "../generated/sidecar/BundleParams.js";
import type { BundlePart } from "../generated/sidecar/BundlePart.js";

import type { BundleExports } from "./bundle-exports.js";

/** The parts of a request, which hold the renderer module of each part. */
export interface PartSettings {
  parts?: readonly BundlePart[];
}

/** The renderer module of each part that names one, once each, in part order. */
export function rendererFiles({ parts }: PartSettings): string[] {
  return [
    ...new Set(
      (parts ?? []).flatMap(({ renderer }) => (renderer ? [renderer] : [])),
    ),
  ];
}

/** The renderer module of the first part that names one. */
export function firstRenderer(params: PartSettings): string | undefined {
  return rendererFiles(params)[0];
}

/**
 * The renderer of a screen or component render: the renderer of the part of
 * the module that the handle names, or none when that part names none. Each
 * Vite graph runs the renderer of the first part that names one.
 */
export function handleRenderer(
  params: BundleParams,
  exports: BundleExports | undefined,
  handle: string,
): Renderer | undefined {
  let module: { default?: unknown } | undefined;
  if (params.vite) {
    if (firstRenderer(params) === undefined) return undefined;
    module = exports?.renderer;
  } else {
    const part = params.fileParts?.[handle.slice(0, handle.lastIndexOf("#"))];
    if (part === undefined || !params.parts?.[part]?.renderer) return undefined;
    module = exports?.renderers?.[part];
  }
  if (typeof module?.default !== "function")
    throw new Error("renderer default export must be a function");
  return module.default as Renderer;
}
