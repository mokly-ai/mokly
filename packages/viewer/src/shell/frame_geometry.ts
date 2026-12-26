/** Coalesced authenticated geometry for React-owned frame sessions. */

import type { InstanceBoundary, MountedFrame } from "@mokly/frame";

import { validFrameUsage } from "./frame_instances.js";
import type { ShellFrameSession } from "./frame_registry.js";

export type ShellGeometryResult<Boundary> =
  | { kind: "ready"; boundaries: readonly Boundary[] }
  | { kind: "unavailable" }
  | { kind: "error"; error: unknown };

export interface ShellGeometrySnapshot<Boundary = InstanceBoundary> {
  pending: boolean;
  /** The cycle that measured `result`, also while a later cycle measures. */
  cycle: number;
  result?: ShellGeometryResult<Boundary>;
}

/** Expected cancellation when newer evidence replaces an in-flight read. */
export class SupersededFrameGeometry extends Error {}

interface Waiter {
  target: number;
  resolve(): void;
  reject(error: unknown): void;
}

interface GeometryEntry<Boundary> {
  session: ShellFrameSession;
  generation: number;
  requested: number;
  /** The moment of the latest request, on the clock of the scheduler. */
  since: number;
  /** The cycle of the latest request. */
  cycle: number;
  /** The cycle that measured `result`. */
  resultCycle: number;
  dirty: boolean;
  running: boolean;
  pending: boolean;
  frame?: number;
  result?: ShellGeometryResult<Boundary>;
  waiters: Waiter[];
}

/**
 * The latest cycle of every scheduler. A reader of a failure keeps the cycles
 * that it reported when a new scheduler replaces its own, so no two
 * schedulers share a number.
 */
let latestCycle = 0;

/** One dirty-bit boundary reader per mounted registry session. */
export class ShellFrameGeometry<Boundary> {
  private entries = new Map<ShellFrameSession, GeometryEntry<Boundary>>();
  private readonly listeners = new Set<(cycle: number) => void>();
  private demand: () => readonly ShellFrameSession[] = () => [];
  private readonly resize: ResizeObserver;
  private resizeTargets = new Set<Element>();
  private disposed = false;
  private readonly win: Window & typeof globalThis;

  constructor(
    private readonly root: HTMLElement,
    private readonly measure: (
      session: ShellFrameSession,
      mounted: MountedFrame,
      /** Whether a consumer still needs the answer of this read. */
      held: () => boolean,
      since: number,
    ) => Promise<readonly Boundary[] | undefined>,
    private readonly now: () => number = () => 0,
  ) {
    this.win = root.ownerDocument.defaultView! as Window & typeof globalThis;
    this.resize = new this.win.ResizeObserver(() => this.invalidate());
    root.addEventListener("scroll", this.invalidate, {
      capture: true,
      passive: true,
    });
    this.win.addEventListener("resize", this.invalidate);
  }

  subscribe(listener: (cycle: number) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  setDemand(demand: () => readonly ShellFrameSession[]): void {
    this.demand = demand;
  }

  snapshot(session: ShellFrameSession): ShellGeometrySnapshot<Boundary> {
    const entry = this.entries.get(session);
    return entry
      ? {
          pending: entry.pending,
          cycle: entry.resultCycle,
          ...(entry.result ? { result: entry.result } : {}),
        }
      : { pending: false, cycle: latestCycle, result: { kind: "unavailable" } };
  }

  sync(sessions: readonly ShellFrameSession[]): void {
    const retained = new Map<ShellFrameSession, GeometryEntry<Boundary>>();
    for (const session of sessions)
      retained.set(session, this.entries.get(session) ?? this.create(session));
    for (const [session, entry] of this.entries)
      if (!retained.has(session)) this.cancel(entry);
    this.entries = retained;
    this.syncResizeTargets(sessions);
  }

  private syncResizeTargets(sessions: readonly ShellFrameSession[]): void {
    const targets = new Set<Element>([this.root]);
    for (const session of sessions) {
      targets.add(session.element);
      const stage = session.layout?.stage?.current;
      if (stage) targets.add(stage);
    }
    if (
      targets.size === this.resizeTargets.size &&
      [...targets].every((target) => this.resizeTargets.has(target))
    )
      return;
    this.resize.disconnect();
    for (const target of targets) this.resize.observe(target);
    this.resizeTargets = targets;
  }

  refresh(
    sessions: readonly ShellFrameSession[] = this.demand(),
  ): Promise<void> {
    if (this.disposed) return Promise.reject(new Error("Geometry disposed."));
    const cycle = ++latestCycle;
    const demanded = new Set(this.demand());
    const work = [...new Set(sessions)].flatMap((session) => {
      if (!demanded.has(session)) return [];
      const entry = this.entries.get(session);
      return entry ? [this.request(entry, cycle)] : [];
    });
    if (!work.length) this.announce(cycle);
    return Promise.all(work).then(() => undefined);
  }

  supersede(sessions: readonly ShellFrameSession[]): void {
    for (const session of sessions) {
      const entry = this.entries.get(session);
      if (!entry) continue;
      this.cancel(entry);
      this.entries.set(session, this.create(session));
    }
  }

  private create(session: ShellFrameSession): GeometryEntry<Boundary> {
    return {
      session,
      generation: 0,
      requested: 0,
      since: 0,
      cycle: latestCycle,
      resultCycle: latestCycle,
      dirty: false,
      running: false,
      pending: false,
      waiters: [],
    };
  }

  private request(
    entry: GeometryEntry<Boundary>,
    cycle: number,
  ): Promise<void> {
    const target = ++entry.requested;
    entry.since = this.now();
    entry.cycle = cycle;
    entry.dirty = true;
    entry.pending = true;
    this.schedule(entry);
    return new Promise<void>((resolve, reject) => {
      entry.waiters.push({ target, resolve, reject });
    });
  }

  private schedule(entry: GeometryEntry<Boundary>): void {
    if (entry.frame !== undefined || entry.running || this.disposed) return;
    entry.frame = this.win.requestAnimationFrame(() => {
      delete entry.frame;
      void this.run(entry);
    });
  }

  private async run(entry: GeometryEntry<Boundary>): Promise<void> {
    if (this.disposed || this.entries.get(entry.session) !== entry) return;
    entry.running = true;
    entry.dirty = false;
    const generation = entry.generation;
    const requested = entry.requested;
    const cycle = entry.cycle;
    let result: ShellGeometryResult<Boundary>;
    try {
      let mounted;
      try {
        mounted = await entry.session.ready;
      } catch {
        mounted = undefined;
      }
      if (!this.current(entry, generation)) return;
      if (
        !mounted ||
        !validFrameUsage(entry.session) ||
        !this.demand().includes(entry.session)
      )
        result = { kind: "unavailable" };
      else if (entry.dirty) {
        entry.running = false;
        this.schedule(entry);
        return;
      } else {
        const boundaries = await this.measure(
          entry.session,
          mounted,
          () =>
            this.current(entry, generation) &&
            this.demand().includes(entry.session),
          entry.since,
        );
        result = boundaries
          ? { kind: "ready", boundaries }
          : { kind: "unavailable" };
      }
    } catch (error) {
      result = { kind: "error", error };
    } finally {
      entry.running = false;
    }
    if (!this.current(entry, generation)) return;
    if (entry.dirty) {
      this.schedule(entry);
      return;
    }
    entry.pending = false;
    entry.result = result;
    entry.resultCycle = cycle;
    const waiters = entry.waiters;
    entry.waiters = [];
    for (const waiter of waiters) {
      if (waiter.target > requested) {
        entry.waiters.push(waiter);
        continue;
      }
      if (result.kind === "error") waiter.reject(result.error);
      else waiter.resolve();
    }
    this.announce(cycle);
  }

  private current(entry: GeometryEntry<Boundary>, generation: number): boolean {
    return (
      !this.disposed &&
      entry.generation === generation &&
      this.entries.get(entry.session) === entry
    );
  }

  private announce(cycle: number): void {
    queueMicrotask(() => {
      if (!this.disposed)
        for (const listener of this.listeners) listener(cycle);
    });
  }

  private invalidate = (): void => {
    if (!this.disposed) void this.refresh().catch(() => undefined);
  };

  private cancel(entry: GeometryEntry<Boundary>): void {
    entry.generation += 1;
    if (entry.frame !== undefined) this.win.cancelAnimationFrame(entry.frame);
    const error = new SupersededFrameGeometry("Geometry superseded.");
    for (const waiter of entry.waiters) waiter.reject(error);
    entry.waiters = [];
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.root.removeEventListener("scroll", this.invalidate, true);
    this.win.removeEventListener("resize", this.invalidate);
    this.resize.disconnect();
    this.resizeTargets.clear();
    for (const entry of this.entries.values()) this.cancel(entry);
    this.entries.clear();
    this.listeners.clear();
  }
}
