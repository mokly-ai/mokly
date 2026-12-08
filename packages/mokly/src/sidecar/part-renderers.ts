import type { BundlePart } from "../generated/sidecar/BundlePart.js";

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
