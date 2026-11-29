import { definitionData } from "../authoring/runtime.js";
import type { ViteRendererCapture } from "../generated/sidecar/ViteRendererCapture.js";

import type { BundleExports } from "./bundle.js";
import { SidecarError } from "./errors.js";

export async function replayViteRenderer(
  exports: BundleExports,
  capture: ViteRendererCapture | undefined,
  load: (
    capture: Extract<ViteRendererCapture, { status: "ready" }>,
  ) => Promise<BundleExports["renderer"]>,
): Promise<BundleExports["renderer"]> {
  if (!(capture || exports.loadRenderer)) return exports.renderer;
  const needsRenderer = Object.values(exports.entries).some((module) =>
    Object.values(module).some((value) => {
      const kind = definitionData(value)?.kind;
      return kind === "screen" || kind === "component";
    }),
  );
  if (!needsRenderer) return exports.renderer;
  if (capture?.status === "failed")
    throw new SidecarError("bundle-failed", capture.message);
  return capture ? load(capture) : exports.loadRenderer?.();
}
