import type { AuthoringRuntime } from "../authoring/runtime.js";

export interface EvaluatedGraph {
  runtime: AuthoringRuntime;
  exports: BundleExports;
}
export interface BundleExports {
  entries: Record<string, Record<string, unknown>>;
  stories: Record<string, Record<string, unknown>>;
  /**
   * The renderer module of each part that names one, by part. In a Vite folder
   * graph, it holds the renderers that the graph loads.
   */
  renderers?: Record<number, { default?: unknown }>;
  /** In a Vite folder graph, a loader for each deferred renderer module. */
  loadRenderers?: Record<string, () => Promise<{ default?: unknown }>>;
  previews?: Record<string, unknown>;
}
