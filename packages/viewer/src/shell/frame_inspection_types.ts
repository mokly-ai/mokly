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

/**
 * Why an inspection operation ended: newer work took the inspection, its
 * owner released it, the operation failed, or the frames of `lost` have no
 * element details any more, such as after a failed list.
 */
export type ShellInspectionEnd =
  | { readonly kind: "taken" | "released" | "failed" }
  | { readonly kind: "lost"; readonly lost: readonly ShellFrameSession[] };

/** Work under an operation, which `current` says still holds. */
export type ShellInspectionStep<T> = (current: () => boolean) => Promise<T>;

/** How an operation takes its claim. */
export interface ShellClaimOptions {
  /** The operation shows the highlight again that shows now. */
  readonly restores?: boolean;
  /**
   * Hears that another owner took the inspection, by its claim or by the
   * host's clear. It names the owner: a new claim with the same function is
   * no other owner. An owner that ended can still hear it, and ignores it.
   */
  readonly onTaken?: (() => void) | undefined;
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
