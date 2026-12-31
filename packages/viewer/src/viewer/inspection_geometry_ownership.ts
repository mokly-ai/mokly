/** Public inspection ownership over the registry's shared geometry scheduler. */

import type {
  ShellInspectionClaim,
  ShellInspectionEnd,
} from "../shell/frame_inspection_types.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "../shell/frame_registry.js";

import type { ViewerInspectionPresentation } from "./inspection_layer.js";

/** Supersede only geometry generations previously claimed by the public view. */
export class ViewerInspectionGeometryOwnership {
  private sessions: readonly ShellFrameSession[] = [];
  /** The claim of the highlight that owns the geometry. */
  private claim: ShellInspectionClaim | undefined;
  /** What the host's highlight showed before an operation took its place. */
  private aside:
    | {
        claim: ShellInspectionClaim;
        presentation: ViewerInspectionPresentation;
        sessions: readonly ShellFrameSession[];
      }
    | undefined;

  constructor(private readonly registry: ShellFrameRegistry | undefined) {}

  begin(
    sessions: readonly ShellFrameSession[],
    claim?: ShellInspectionClaim,
  ): void {
    this.supersede(false);
    this.claim = claim;
    this.sessions = [...new Set(sessions)];
    if (claim) this.aside = undefined;
  }

  /**
   * Keep what the highlight draws while a clear or a pick takes its place,
   * until that operation commits.
   */
  setAside(presentation: ViewerInspectionPresentation | undefined): void {
    const { claim, sessions } = this;
    if (claim && presentation && this.shows())
      this.aside = { claim, presentation, sessions };
  }

  /**
   * After an operation failed or another owner took over, draw the highlight
   * that the inspection still keeps again, and drop one whose claim ended. A
   * highlight that never left stays as it is. Tells whether one shows.
   */
  giveBack(
    publish: (presentation: ViewerInspectionPresentation | undefined) => void,
  ): boolean {
    const { aside } = this;
    if (aside && this.registry?.inspection.shows(aside.claim)) {
      this.aside = undefined;
      if (this.claim !== aside.claim) {
        this.supersede(true);
        this.claim = aside.claim;
        this.sessions = aside.sessions;
      }
      publish(aside.presentation);
    } else if (this.claim && !this.shows()) {
      // A newer owner draws from the same measurements.
      if (!this.replaced()) this.supersede(true);
      this.release();
      publish(undefined);
    }
    return this.shows();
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
   * then brings nothing back. `end` is why the highlight ends.
   */
  release(end?: ShellInspectionEnd): void {
    const { claim } = this;
    this.sessions = [];
    this.claim = undefined;
    this.aside = undefined;
    if (claim) this.registry?.inspection.forget(claim, end);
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
