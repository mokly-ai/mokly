/** The claims of the inspection operations of one shell root. */

import { ShellHighlightModes } from "./frame_highlight_modes.js";
import { restoreHighlight } from "./frame_highlight_restore.js";
import { runInspection } from "./frame_inspection_run.js";
import type {
  ShellInspectionClaim,
  ShellInspectionKind,
  ShellInspectionSnapshot,
} from "./frame_inspection_types.js";
import { FrameModes } from "./frame_modes.js";
import type { ShellFrameRegistry } from "./frame_registry.js";
import { InspectionWork } from "./inspection_work.js";

interface InspectionOperation {
  readonly cancellation: AbortController;
  readonly id: number;
}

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
  private operation: InspectionOperation = {
    cancellation: new AbortController(),
    id: 0,
  };
  private sequence = 0;
  /** The id of the active claim once its operation succeeded. */
  private settled: number | undefined;
  /** The end of a failed operation, until its frames are restored. */
  private failing: { operation: object; ended: Promise<void> } | undefined;
  private snapshot: ShellInspectionSnapshot = SERVER_SNAPSHOT;
  /** The applied mode and the element pick stop of each frame. */
  readonly modes: FrameModes;
  /** The frame mode of the highlight that shows, by the shown tab. */
  readonly highlightModes: ShellHighlightModes;

  constructor(protected readonly registry: ShellFrameRegistry) {
    this.modes = new FrameModes(() => registry.values());
    this.highlightModes = new ShellHighlightModes(
      (claim) => this.current(claim),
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
   * that highlight again.
   */
  claim(kind: ShellInspectionKind, restores = false): ShellInspectionClaim {
    const kept = restores ? undefined : this.keptClaim();
    const operation = this.replaceOperation();
    const claim = { id: operation.id, kind };
    this.publish(claim, kept);
    return claim;
  }

  /** The id of the newest operation, which no earlier claim passes. */
  newest(): number {
    return this.sequence;
  }

  current(claim: ShellInspectionClaim): boolean {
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
    if (this.snapshot.kept) this.publish(claim);
  }

  /**
   * End a failed operation. The highlight before it gets its frame modes and
   * its claim back, and the frames end clear when it cannot come back. A
   * newer operation ends the wait, and keeps that highlight for itself.
   */
  async fail(claim: ShellInspectionClaim): Promise<void> {
    if (this.current(claim)) await this.failOperation();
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

  release(claim: ShellInspectionClaim): void {
    if (this.current(claim)) void this.clear();
    else this.forget(claim);
  }

  /**
   * Bring the highlight of `claim` not back when the operation that keeps it
   * fails. The operation goes on.
   */
  forget(claim: ShellInspectionClaim): void {
    if (this.snapshot.kept?.id === claim.id) this.publish(this.snapshot.active);
  }

  /** End every inspection, also the highlight that an operation keeps. */
  clear(): Promise<void> {
    this.replaceOperation();
    this.publish();
    return this.modes.clear();
  }

  /** Fence work to the current inspection operation without claiming it. */
  runCurrent<T>(action: (current: () => boolean) => Promise<T>): Promise<T> {
    const operation = this.operation;
    const work = new InspectionWork(
      operation.cancellation.signal,
      () => operation === this.operation,
    );
    return runInspection(work, action);
  }

  /**
   * The host's clear. It waits for the frames whose mode it ends, and a
   * frame that rejects its clear fails it, which keeps the highlight.
   */
  protected async clearHighlight(): Promise<void> {
    const kept = this.keptClaim();
    const operation = this.replaceOperation();
    this.publish(undefined, kept);
    const work = new InspectionWork(
      operation.cancellation.signal,
      () => operation === this.operation,
    );
    try {
      await work.run(() =>
        this.modes.change({
          modes: () => new Map(),
          check: () => work.check(),
        }),
      );
    } catch (error) {
      if (work.current()) await this.failOperation();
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

  /** End the failed operation once, also when two of its parts report it. */
  private failOperation(): Promise<void> {
    if (this.failing?.operation === this.operation) return this.failing.ended;
    const ended = this.restoreKept();
    this.failing = { operation: this.operation, ended };
    return ended;
  }

  private async restoreKept(): Promise<void> {
    // The late work of the failed operation ends, and its claim stays until
    // the frames have their earlier modes.
    this.operation.cancellation.abort();
    const operation = {
      cancellation: new AbortController(),
      id: this.operation.id,
    };
    this.operation = operation;
    const { kept } = this.snapshot;
    const work = new InspectionWork(
      operation.cancellation.signal,
      () => operation === this.operation && this.snapshot.kept === kept,
    );
    if (kept) {
      const restored = await work
        .run(() =>
          restoreHighlight(this.registry, this.highlightModes, kept, () =>
            work.check(),
          ),
        )
        .then(
          () => true,
          () => false,
        );
      if (operation !== this.operation) return;
      if (restored) {
        this.operation = { cancellation: new AbortController(), id: kept.id };
        this.settled = kept.id;
        return this.publish(kept);
      }
    }
    // The end of the caller waits for no frame.
    void this.clear();
  }

  private replaceOperation(): InspectionOperation {
    this.operation.cancellation.abort();
    const operation = {
      cancellation: new AbortController(),
      id: ++this.sequence,
    };
    this.operation = operation;
    return operation;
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
