import type { AuthoringRuntime } from "../authoring/runtime.js";

export interface EvaluatedGraph {
  runtime: AuthoringRuntime;
  exports: BundleExports;
}
export interface BundleExports {
  entries: Record<string, Record<string, unknown>>;
  stories: Record<string, Record<string, unknown>>;
  /** On the esbuild path, the renderer module of each part that names one. */
  renderers?: Record<number, { default?: unknown }>;
  renderer?: { default?: unknown };
  loadRenderer?: () => Promise<{ default?: unknown }>;
  previews?: Record<string, unknown>;
}
