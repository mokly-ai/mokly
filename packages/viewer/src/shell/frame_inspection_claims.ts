/** The claims of the inspection operations of one shell root. */

import { ShellHighlightModes } from "./frame_highlight_modes.js";
import { restoreHighlight } from "./frame_highlight_restore.js";
import { runInspection } from "./frame_inspection_run.js";
import type {
  ShellClaimOptions,
  ShellInspectionClaim,
  ShellInspectionEnd,
  ShellInspectionKind,
  ShellInspectionSnapshot,
  ShellInspectionStep,
} from "./frame_inspection_types.js";
import { FrameModes } from "./frame_modes.js";
import type { ShellFrameRegistry } from "./frame_registry.js";
import { InspectionOperation } from "./inspection_operation.js";
import { InspectionWork } from "./inspection_work.js";

type InspectionListener = () => void;

const SERVER_SNAPSHOT: ShellInspectionSnapshot = { revision: 0 };

/**
 * One operation owns the inspection at a time. It takes its claim at its
 * call, and the highlight before it stays as the snapshot's `kept` claim
 * until `settle` commits the operation. An operation that fails gives the
 * frames their earlier modes and that claim back.
 */
export class ShellInspectionClaims {
  private readonly listeners = new Set<InspectionListener>();
  private operation = new InspectionOperation(0);
  private sequence = 0;
  /**
   * The `onTaken` of the newest claim. It stays when its owner gives the
   * claim up, because the owner can take a new one, as a restore does.
   */
  private onTaken: (() => void) | undefined;
  /** The id of the active claim once its operation succeeded. */
  private settled: number | undefined;
  /** The failed operation whose frames get the kept highlight back. */
  private failing:
    { operation: InspectionOperation; ended: Promise<void> } | undefined;
  private snapshot: ShellInspectionSnapshot = SERVER_SNAPSHOT;
  /** The applied mode and the element pick stop of each frame. */
  readonly modes: FrameModes;
  /** The frame mode of the highlight that shows, by the shown tab. */
  readonly highlightModes: ShellHighlightModes;

  constructor(protected readonly registry: ShellFrameRegistry) {
    this.modes = new FrameModes(() => registry.values());
    this.highlightModes = new ShellHighlightModes(
      (claim) =>
        this.current(claim) ||
        (this.restoring() && this.snapshot.kept?.id === claim.id),
      this.modes,
    );
  }

  getSnapshot = (): ShellInspectionSnapshot => this.snapshot;
  getServerSnapshot = (): ShellInspectionSnapshot => SERVER_SNAPSHOT;

  subscribe = (listener: InspectionListener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /**
   * Take the inspection for an operation. The highlight before it stays
   * `kept` until the operation settles or fails, unless the operation shows
   * that highlight again. The owner before it hears its `onTaken` during
   * this call, after every listener heard the new claim. A claim with the
   * same `onTaken` is of the same owner, which hears nothing.
   */
  claim(
    kind: ShellInspectionKind,
    { restores = false, onTaken }: ShellClaimOptions = {},
  ): ShellInspectionClaim {
    const kept = restores ? undefined : this.keptClaim();
    const taken = this.onTaken;
    this.onTaken = onTaken;
    const claim = { id: this.replaceOperation({ kind: "taken" }).id, kind };
    this.publish(claim, kept);
    if (taken !== onTaken) taken?.();
    return claim;
  }

  /**
   * Whether `claim` owns the inspection. A failed operation owns it no more,
   * also while the highlight before it comes back.
   */
  current(claim: ShellInspectionClaim): boolean {
    return this.newestClaim(claim) && !this.restoring();
  }

  private newestClaim(claim: ShellInspectionClaim): boolean {
    return (
      !this.operation.cancellation.signal.aborted &&
      this.operation.id === claim.id &&
      this.snapshot.active?.id === claim.id
    );
  }

  /** Whether the highlight of `claim` shows, also while newer work changes it. */
  shows(claim: ShellInspectionClaim): boolean {
    return this.current(claim) || this.snapshot.kept?.id === claim.id;
  }

  /** Commit the operation of `claim`, which replaces the highlight before it. */
  settle(claim: ShellInspectionClaim): void {
    if (!this.current(claim)) return;
    this.settled = claim.id;
    this.modes.commit();
    if (this.snapshot.kept) this.publish(claim);
  }

  /**
   * End a failed operation. The highlight before it gets its frame modes and
   * its claim back, and the frames end clear when it cannot come back. A
   * newer operation ends the wait, and keeps that highlight for itself.
   */
  async fail(
    claim: ShellInspectionClaim,
    end: ShellInspectionEnd = { kind: "failed" },
  ): Promise<void> {
    if (this.newestClaim(claim)) await this.failOperation(end);
  }

  /** Run `action` under `claim`; the end of the claim aborts `signal`. */
  run<T>(
    claim: ShellInspectionClaim,
    action: (current: () => boolean, signal: AbortSignal) => Promise<T>,
  ): Promise<T> {
    const operation = this.operation;
    const current = () => operation === this.operation && this.current(claim);
    const work = new InspectionWork(operation.cancellation.signal, current);
    return runInspection(work, action);
  }

  release(claim: ShellInspectionClaim, end?: ShellInspectionEnd): void {
    if (this.newestClaim(claim)) void this.clear(end);
    else this.forget(claim, end);
  }

  /**
   * Bring the highlight of `claim` not back when the operation that keeps it
   * fails. The operation goes on, unless it failed already.
   */
  forget(claim: ShellInspectionClaim, end?: ShellInspectionEnd): void {
    if (this.snapshot.kept?.id !== claim.id) return;
    if (this.restoring()) void this.clear(end);
    else this.publish(this.snapshot.active);
  }

  /** End every inspection, also the highlight that an operation keeps. */
  clear(end: ShellInspectionEnd = { kind: "released" }): Promise<void> {
    this.replaceOperation(end);
    this.publish();
    return this.modes.clear();
  }

  /** Fence work to the current inspection operation without claiming it. */
  runCurrent<T>(action: ShellInspectionStep<T>): Promise<T> {
    return this.fenceSteps()(action);
  }

  /**
   * Fence each step of one call to the inspection operation of this moment,
   * so no step runs under a newer one. `ended` can give the error of a step
   * that the end of the operation stops. A kept highlight that comes back
   * between two steps ends no call.
   */
  fenceSteps(
    ended?: (end: ShellInspectionEnd) => Error | undefined,
  ): <T>(action: ShellInspectionStep<T>) => Promise<T> {
    let owner = this.operation;
    return (action) => {
      const operation = (owner = owner.restored ?? owner);
      const work = new InspectionWork(
        operation.cancellation.signal,
        () => operation === this.operation,
        () => operation.end && ended?.(operation.end),
      );
      return runInspection(work, action);
    };
  }

  /**
   * The host's clear, which takes the inspection from its owner. It waits for
   * the frames whose mode it ends, and for the element pick that ends with
   * it. A frame that rejects its clear fails it, which keeps the highlight.
   */
  protected async clearHighlight(): Promise<void> {
    const kept = this.keptClaim();
    const taken = this.onTaken;
    this.onTaken = undefined;
    const operation = this.replaceOperation({ kind: "taken" });
    this.publish(undefined, kept);
    taken?.();
    const work = new InspectionWork(
      operation.cancellation.signal,
      () => operation === this.operation,
    );
    try {
      await work.run(async () => {
        await this.modes.change({
          modes: () => new Map(),
          check: () => work.check(),
        });
        // A clear inside the first stop of a pick finds the later stops here.
        await this.modes.picksStopped();
      });
      work.check();
    } catch (error) {
      if (work.current()) await this.failOperation({ kind: "failed" });
      throw error;
    }
    if (kept) this.publish();
  }

  /** The highlight that shows now: the active one, or the one that is kept. */
  private keptClaim(): ShellInspectionClaim | undefined {
    const { active, kept } = this.snapshot;
    if (!active || this.settled !== active.id) return kept;
    return active.kind === "pick" ? undefined : active;
  }

  /** Whether the newest operation failed, and its frames are not back yet. */
  private restoring(): boolean {
    return this.failing?.operation === this.operation;
  }

  /** End the failed operation once, also when two of its parts report it. */
  private failOperation(end: ShellInspectionEnd): Promise<void> {
    const { failing } = this;
    if (failing?.operation === this.operation) return failing.ended;
    const { kept } = this.snapshot;
    // The end of the caller waits for no frame.
    if (!kept) {
      void this.clear(end);
      return Promise.resolve();
    }
    // The late work of the failed operation ends, and its claim stays until
    // the frames have their earlier modes.
    this.operation.stop(end);
    this.modes.abandon();
    const operation = new InspectionOperation(this.operation.id);
    this.operation = operation;
    const next = { operation, ended: Promise.resolve() };
    this.failing = next;
    next.ended = this.restoreKept(operation, kept);
    return next.ended;
  }

  private async restoreKept(
    operation: InspectionOperation,
    kept: ShellInspectionClaim,
  ): Promise<void> {
    const work = new InspectionWork(
      operation.cancellation.signal,
      () => operation === this.operation,
    );
    try {
      await work.run(() =>
        restoreHighlight(this.registry, this.highlightModes, kept, () =>
          work.check(),
        ),
      );
    } catch {
      if (operation === this.operation) void this.clear({ kind: "failed" });
      return;
    }
    if (operation !== this.operation) return;
    this.operation = operation.restored = new InspectionOperation(kept.id);
    this.settled = kept.id;
    this.modes.commit();
    this.publish(kept);
  }

  private replaceOperation(end: ShellInspectionEnd): InspectionOperation {
    this.operation.stop(end);
    if (this.settled !== this.operation.id) this.modes.abandon();
    this.operation = new InspectionOperation(++this.sequence);
    return this.operation;
  }

  private publish(
    active?: ShellInspectionClaim,
    kept?: ShellInspectionClaim,
  ): void {
    const revision = this.snapshot.revision + 1;
    this.snapshot = {
      revision,
      ...(active && { active }),
      ...(kept && { kept }),
    };
    for (const listener of this.listeners) listener();
  }
}
