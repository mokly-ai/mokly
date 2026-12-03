import { definitionData } from "../authoring/runtime.js";
import type { ViteRendererState } from "../generated/sidecar/ViteRendererState.js";

import type { BundleExports } from "./bundle-exports.js";
import { SidecarError } from "./errors.js";

export async function replayViteRenderer(
  exports: BundleExports,
  renderer: ViteRendererState | undefined,
): Promise<BundleExports["renderer"]> {
  if (!renderer || renderer.status === "absent") return exports.renderer;
  const needsRenderer = Object.values(exports.entries).some((module) =>
    Object.values(module).some((value) => {
      const kind = definitionData(value)?.kind;
      return kind === "screen" || kind === "component";
    }),
  );
  if (!needsRenderer) return exports.renderer;
  if (renderer.status === "failed")
    throw new SidecarError("bundle-failed", renderer.message);
  return exports.loadRenderer!();
}
