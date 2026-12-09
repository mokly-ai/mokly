import type { PickTarget } from "../host/types.js";

import {
  FrameElementMapCache,
  type FrameElementReads,
} from "./frame_element_cache.js";
import { isElementPickRequestError } from "./frame_element_pick_errors.js";
import {
  FRAME_USAGE_UNAVAILABLE,
  FrameElementSession,
  type ElementMountedFrame,
  type FrameElementState,
} from "./frame_element_session.js";
import { frameIsShown } from "./frame_instances.js";
import type { ShellFrameSession } from "./frame_registry.js";

interface FrameElementDemand {
  inspect: boolean;
  hostListens: boolean;
}

interface ElementPick {
  sessions: ReadonlySet<ShellFrameSession>;
  onFailedCheck(session: ShellFrameSession): void;
  onRequestError?: (error: unknown) => void;
}

/** Map reads, runtime checks, and element state owned by one shell root. */
export class ShellFrameElementController {
  private readonly cache: FrameElementMapCache | undefined;
  private readonly frames = new Map<ShellFrameSession, FrameElementSession>();
  private readonly listeners = new Set<() => void>();
  private demand: FrameElementDemand = { inspect: false, hostListens: false };
  private resize: ResizeObserver | undefined;
  private pick: ElementPick | undefined;
  private stoppingPick: Promise<void> | undefined;
  private readonly pickErrors = new WeakSet<object>();

  constructor(
    reads?: FrameElementReads,
    /** Hears each change of whether the right panel shows Inspect. */
    private readonly onInspectShown?: () => void,
  ) {
    this.cache = reads && new FrameElementMapCache(reads);
  }

  add(session: ShellFrameSession): void {
    this.frames.set(session, this.frame(session));
    this.publish();
    const ResizeObserver =
      session.element.ownerDocument?.defaultView?.ResizeObserver;
    if (ResizeObserver) {
      this.resize ??= new ResizeObserver(() => this.sync());
      this.resize.observe(session.element);
    }
  }

  remove(session: ShellFrameSession): void {
    const frame = this.frames.get(session);
    if (!frame) return;
    this.frames.delete(session);
    frame.dispose();
    this.resize?.unobserve(session.element);
    const identity = session.elementMapIdentity;
    if (identity?.kind === "render" && !this.hasPreview(identity.renderId))
      this.cache?.releasePreview(identity.renderId);
    this.publish();
  }

  setDemand(demand: Partial<FrameElementDemand>): void {
    const inspect = this.demand.inspect;
    this.demand = { ...this.demand, ...demand };
    this.sync();
    if (this.demand.inspect !== inspect) this.onInspectShown?.();
  }

  /** Whether the right panel shows Inspect, as its latest demand says. */
  inspectShown(): boolean {
    return this.demand.inspect;
  }

  sync(): void {
    for (const [session, previous] of this.frames) {
      let frame = previous;
      if (!frame.matchesRevision()) {
        frame.dispose();
        frame = this.frame(session);
        this.frames.set(session, frame);
        if (frame.getState() !== previous.getState()) this.publish();
      }

      const shown =
        session.status !== "error" &&
        session.usage.status === "ready" &&
        (this.demand.inspect || this.demand.hostListens) &&
        frameIsShown(session);
      const inspect = shown && this.demand.inspect;
      const host =
        shown && this.demand.hostListens && session.status === "ready";
      const enteringInspect = inspect && !frame.inspect;
      const newlyShown = enteringInspect || (host && !frame.host);
      frame.inspect = inspect;
      frame.host = host;
      const hasMapSource = Boolean(this.cache && session.elementMapIdentity);
      frame.syncIdle(hasMapSource);
      if (newlyShown && hasMapSource) void frame.prepare(this.cache);
      if (enteringInspect) void frame.recheckIfChanged();
    }
  }

  geometry(session: ShellFrameSession): void {
    const checkNow = Boolean(
      this.pick?.sessions.has(session) ||
      (this.demand.inspect && frameIsShown(session)),
    );
    this.frames.get(session)?.geometry(checkNow);
  }

  /** Read a stable snapshot for a session. */
  getState(session: ShellFrameSession): FrameElementState {
    return this.frames.get(session)?.getState() ?? FRAME_USAGE_UNAVAILABLE;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Resolve the map and first runtime check before an element interaction. */
  prepare(session: ShellFrameSession): Promise<FrameElementState> {
    return (
      this.frames.get(session)?.prepare(this.cache) ??
      Promise.resolve(FRAME_USAGE_UNAVAILABLE)
    );
  }

  /** Read first, then check changes that arrived while no check was due. */
  async preparePick(session: ShellFrameSession): Promise<FrameElementState> {
    const frame = this.frames.get(session);
    if (!frame) return FRAME_USAGE_UNAVAILABLE;
    await frame.prepare(this.cache);
    return frame.recheckIfChanged();
  }

  /** Whether an active element pick watches the frame of `session`. */
  picksElements(session: ShellFrameSession): boolean {
    return this.pick?.sessions.has(session) ?? false;
  }

  /** Check these frames on geometry events and report their failed checks. */
  watchPick(
    sessions: Iterable<ShellFrameSession>,
    onFailedCheck: (session: ShellFrameSession) => void,
    onRequestError?: (error: unknown) => void,
  ): () => void {
    const pick = {
      sessions: new Set(sessions),
      onFailedCheck,
      ...(onRequestError ? { onRequestError } : {}),
    };
    this.pick = pick;
    return () => {
      if (this.pick === pick) this.pick = undefined;
    };
  }

  async inspect<T>(
    session: ShellFrameSession,
    target: PickTarget,
    request: () => Promise<T>,
  ): Promise<T> {
    const pick = this.pick;
    const frame = this.frames.get(session);
    const current = () =>
      this.pick === pick &&
      frame === this.frames.get(session) &&
      !session.controller.signal.aborted;
    try {
      return await request();
    } catch (error) {
      if (
        pick?.onRequestError &&
        pick.sessions.has(session) &&
        current() &&
        (await isElementPickRequestError(session, target, error)) &&
        current()
      ) {
        if (typeof error === "object" && error !== null)
          this.pickErrors.add(error);
        pick.onRequestError(error);
      }
      throw error;
    }
  }

  reportedPickError(error: unknown): boolean {
    return (
      typeof error === "object" && error !== null && this.pickErrors.has(error)
    );
  }

  stopPickFrames(mounts: Iterable<ElementMountedFrame>): void {
    const pending = Promise.allSettled([
      this.stoppingPick ?? Promise.resolve(),
      ...[...mounts].map(async (mount) => mount.pickElements(false)),
    ]).then(() => undefined);
    this.stoppingPick = pending;
    void pending.then(() => {
      if (this.stoppingPick === pending) this.stoppingPick = undefined;
    });
  }

  waitForPickStop(): Promise<void> | undefined {
    return this.stoppingPick;
  }

  reset(): void {
    this.pick = undefined;
    this.resize?.disconnect();
    this.resize = undefined;
    for (const frame of this.frames.values()) frame.dispose();
    this.frames.clear();
    this.cache?.clear();
  }

  private frame(session: ShellFrameSession): FrameElementSession {
    return new FrameElementSession(session, this.publish, () =>
      this.captureFailedCheck(session),
    );
  }

  private hasPreview(renderId: string): boolean {
    for (const { elementMapIdentity } of this.frames.keys()) {
      if (
        elementMapIdentity?.kind === "render" &&
        elementMapIdentity.renderId === renderId
      )
        return true;
    }
    return false;
  }

  private publish = (): void => {
    for (const listener of this.listeners) listener();
  };

  private captureFailedCheck(
    session: ShellFrameSession,
  ): (() => void) | undefined {
    const pick = this.pick;
    if (!pick?.sessions.has(session)) return;
    return () => {
      queueMicrotask(() => {
        if (this.pick === pick) pick.onFailedCheck(session);
      });
    };
  }
}
