/** Shared ownership types for registry-backed frame inspection. */

import type { ShellFrameSession } from "./frame_registry.js";

export type ShellInspectionKind = "highlight" | "pick" | "workspace";

export interface ShellInspectionClaim {
  readonly id: number;
  readonly kind: ShellInspectionKind;
}

export interface ShellInspectionSnapshot {
  readonly revision: number;
  readonly active?: ShellInspectionClaim;
  /**
   * The claim of the highlight that still shows while an operation changes
   * the frame modes. The operation replaces it when it succeeds, and gives
   * it back when it fails.
   */
  readonly kept?: ShellInspectionClaim;
}

/** Highlight ownership and exact sessions retained for label geometry. */
export interface ShellHighlightActivation {
  readonly claim: ShellInspectionClaim;
  readonly sessions: readonly ShellFrameSession[];
}

/** How a host highlight runs. */
export interface ShellHighlightOptions {
  /** Ends the call, which then keeps the highlight before it. */
  readonly signal?: AbortSignal;
  /**
   * The call shows the same highlight again after new usage, so its failure
   * brings no earlier highlight back.
   */
  readonly restores?: boolean;
  /**
   * Hears the claim that the call takes. The caller then shows more than the
   * frames do, so it commits the claim with `settle` itself.
   */
  readonly onClaim?: (claim: ShellInspectionClaim) => void;
}
