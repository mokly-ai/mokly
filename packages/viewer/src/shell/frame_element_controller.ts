import {
  FrameElementMapCache,
  type FrameElementReads,
} from "./frame_element_cache.js";
import {
  FRAME_USAGE_UNAVAILABLE,
  FrameElementSession,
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
}

/** Map reads, runtime checks, and element state owned by one shell root. */
export class ShellFrameElementController {
  private readonly cache: FrameElementMapCache | undefined;
  private readonly frames = new Map<ShellFrameSession, FrameElementSession>();
  private readonly listeners = new Set<() => void>();
  private demand: FrameElementDemand = { inspect: false, hostListens: false };
  private resize: ResizeObserver | undefined;
  private pick: ElementPick | undefined;

  constructor(reads?: FrameElementReads) {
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
    this.demand = { ...this.demand, ...demand };
    this.sync();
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
      const newlyShown = (inspect && !frame.inspect) || (host && !frame.host);
      frame.inspect = inspect;
      frame.host = host;
      const hasMapSource = Boolean(this.cache && session.elementMapIdentity);
      frame.syncIdle(hasMapSource);
      if (newlyShown && hasMapSource) void frame.prepare(this.cache);
    }
  }

  geometry(session: ShellFrameSession): void {
    if (!this.cache || !session.elementMapIdentity) return;
    if (
      this.pick?.sessions.has(session) ||
      (this.demand.inspect && frameIsShown(session))
    )
      this.frames.get(session)?.geometry();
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

  /** Check these frames on geometry events and report their failed checks. */
  watchPick(
    sessions: Iterable<ShellFrameSession>,
    onFailedCheck: (session: ShellFrameSession) => void,
  ): () => void {
    const pick = { sessions: new Set(sessions), onFailedCheck };
    this.pick = pick;
    return () => {
      if (this.pick === pick) this.pick = undefined;
    };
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
    return new FrameElementSession(session, this.publish, this.failed);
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

  private failed = (session: ShellFrameSession): void => {
    const pick = this.pick;
    if (!pick?.sessions.has(session)) return;
    queueMicrotask(() => {
      if (this.pick === pick) pick.onFailedCheck(session);
    });
  };
}
