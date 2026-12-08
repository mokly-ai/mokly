import { definitionData } from "../authoring/runtime.js";
import type { ViteRendererState } from "../generated/sidecar/ViteRendererState.js";

import type { BundleExports } from "./bundle-exports.js";
import { SidecarError } from "./errors.js";
import { partOfFile, type FilePartSettings } from "./part-renderers.js";

type Renderers = NonNullable<BundleExports["renderers"]>;

/**
 * The renderers of a replayed folder graph, by part. The graph needs the
 * renderer of a part to render when an entry of that part in the graph exports
 * a screen or a component, and it loads only these renderers. It also needs
 * the renderer for its CSS when it renders a story of that part. A needed
 * renderer that did not compile in the graph fails with its `bundle-failed`
 * message.
 */
export async function replayViteRenderers(
  params: FilePartSettings,
  exports: BundleExports,
  states: Readonly<Record<string, ViteRendererState>>,
): Promise<Renderers> {
  const partOf = (file: string) => partOfFile(params, file);
  const rendering = new Set(
    Object.entries(exports.entries)
      .filter(([, module]) => Object.values(module).some(rendersReact))
      .map(([file]) => partOf(file)),
  );
  const styling = new Set(Object.keys(exports.stories).map(partOf));
  const compiled = new Map(Object.entries(states));
  const loads = new Map<string, Promise<{ default?: unknown }>>();
  const renderers: Renderers = {};
  for (const [part, { renderer }] of (params.parts ?? []).entries()) {
    if (renderer === undefined) continue;
    const state = compiled.get(renderer);
    if (!state || !(rendering.has(part) || styling.has(part))) continue;
    if (state.status === "failed")
      throw new SidecarError("bundle-failed", state.message);
    if (!rendering.has(part)) continue;
    let load = loads.get(renderer);
    if (!load) {
      load = exports.loadRenderers![renderer]!();
      loads.set(renderer, load);
    }
    renderers[part] = await load;
  }
  return renderers;
}

function rendersReact(value: unknown): boolean {
  const kind = definitionData(value)?.kind;
  return kind === "screen" || kind === "component";
}
