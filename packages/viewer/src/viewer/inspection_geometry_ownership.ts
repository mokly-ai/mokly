/** Public inspection ownership over the registry's shared geometry scheduler. */

import type { ShellInspectionClaim } from "../shell/frame_inspection_types.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../shell/frame_registry.js";

/** Supersede only geometry generations previously claimed by the public view. */
export class ViewerInspectionGeometryOwnership {
  private sessions: readonly ShellFrameSession[] = [];
  /** The claim of the highlight that owns the geometry. */
  private claim: ShellInspectionClaim | undefined;

  constructor(private readonly registry: ShellFrameRegistry | undefined) {}

  begin(
    sessions: readonly ShellFrameSession[],
    claim?: ShellInspectionClaim,
  ): void {
    this.supersede(false);
    this.claim = claim;
    this.sessions = [...new Set(sessions)];
  }

  /** Follow the new claim of a restore, and keep the shown measurements. */
  follow(claim: ShellInspectionClaim): void {
    this.claim = claim;
  }

  /** Whether a newer owner took the inspection from the shown highlight. */
  replaced(): boolean {
    const active = this.registry?.inspection.getSnapshot().active;
    return Boolean(this.claim && active && active.id !== this.claim.id);
  }

  /** Whether the highlight shows, also while newer work changes the frames. */
  shows(): boolean {
    return Boolean(this.claim && this.registry?.inspection.shows(this.claim));
  }

  owns(session: ShellFrameSession): boolean {
    return this.sessions.includes(session);
  }

  clear(): void {
    this.supersede(true);
    this.release();
  }

  /**
   * Give up the geometry without a new measurement, because a newer owner can
   * draw from it. The failure of an operation that still keeps the highlight
   * then brings nothing back.
   */
  release(): void {
    const { claim } = this;
    this.sessions = [];
    this.claim = undefined;
    if (claim) this.registry?.inspection.forget(claim);
  }

  private supersede(refresh: boolean): void {
    if (!this.registry || !this.sessions.length) return;
    this.registry.geometry.supersede(this.sessions);
    if (refresh)
      queueMicrotask(() => {
        void this.registry?.geometry.refresh().catch(() => undefined);
      });
  }
}
