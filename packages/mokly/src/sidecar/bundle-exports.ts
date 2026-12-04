import type { AuthoringRuntime } from "../authoring/runtime.js";

export interface EvaluatedGraph {
  runtime: AuthoringRuntime;
  exports: BundleExports;
}
export interface BundleExports {
  entries: Record<string, Record<string, unknown>>;
  stories: Record<string, Record<string, unknown>>;
  renderer?: { default?: unknown };
  loadRenderer?: () => Promise<{ default?: unknown }>;
  previews?: Record<string, unknown>;
}
