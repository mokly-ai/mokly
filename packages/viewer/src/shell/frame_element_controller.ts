import { isPickRequestError } from "./frame_element_pick_errors.js";
import {
  FRAME_USAGE_UNAVAILABLE,
  FrameElementSession,
  type ElementMountedFrame,
  type FrameElementState,
} from "./frame_element_session.js";
import { frameIsShown } from "./frame_instances.js";
import type { ShellFrameSession } from "./frame_registry.js";
import { FrameRequests, type FrameWait } from "./frame_requests.js";

interface FrameElementDemand {
  inspect: boolean;
  hostListens: boolean;
}

interface ElementPick {
  sessions: ReadonlySet<ShellFrameSession>;
  /** Whether the pick still starts, so that no frame picks for it yet. */
  starting: boolean;
  onFailedList(session: ShellFrameSession): void;
  onRequestError?: (error: unknown) => void;
}

/** Layer lists and element state owned by one shell root. */
export class ShellFrameElementController {
  private readonly frames = new Map<ShellFrameSession, FrameElementSession>();
  private readonly listeners = new Set<() => void>();
  private demand: FrameElementDemand = { inspect: false, hostListens: false };
  private resize: ResizeObserver | undefined;
  private pick: ElementPick | undefined;
  private stoppingPick: Promise<void> | undefined;
  private readonly pickErrors = new WeakSet<object>();
  private readonly requests = new FrameRequests();

  constructor(
    /** Hears each change of whether the right panel shows Inspect. */
    private readonly onInspectShown?: () => void,
    /** Hears each new element state of a frame. */
    private readonly onState?: (session: ShellFrameSession) => void,
  ) {}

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
      const newlyShown = (inspect && !frame.inspect) || (host && !frame.host);
      frame.inspect = inspect;
      frame.host = host;
      frame.syncIdle();
      if (newlyShown) void frame.prepare();
    }
  }

  /** The frame's `layers` event: list the layers again while held. */
  layersChanged(session: ShellFrameSession): void {
    this.frames.get(session)?.layersChanged();
  }

  /** A `hover` or `click` named an element: list again if the layers lack it. */
  named(session: ShellFrameSession, element: number): void {
    this.frames.get(session)?.named(element);
  }

  /** Read a stable snapshot for a session. */
  getState(session: ShellFrameSession): FrameElementState {
    return this.frames.get(session)?.getState() ?? FRAME_USAGE_UNAVAILABLE;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /**
   * List the layers before an element interaction, unless the frame holds
   * them, and wait for a list that runs.
   */
  prepare(session: ShellFrameSession): Promise<FrameElementState> {
    return (
      this.frames.get(session)?.prepare() ??
      Promise.resolve(FRAME_USAGE_UNAVAILABLE)
    );
  }

  /** Whether an active element pick watches the frame of `session`. */
  picksElements(session: ShellFrameSession): boolean {
    const { pick } = this;
    return pick !== undefined && !pick.starting && pick.sessions.has(session);
  }

  /**
   * Report the failed lists of these frames while an element pick starts,
   * until its `watchPick`. A list that runs then reports to that watch.
   */
  watchPickStart(
    sessions: Iterable<ShellFrameSession>,
    onFailedList: (session: ShellFrameSession) => void,
  ): () => void {
    return this.watch({
      sessions: new Set(sessions),
      starting: true,
      onFailedList,
    });
  }

  /** Report the failed lists and the request errors of these frames. */
  watchPick(
    sessions: Iterable<ShellFrameSession>,
    onFailedList: (session: ShellFrameSession) => void,
    onRequestError?: (error: unknown) => void,
  ): () => void {
    return this.watch({
      sessions: new Set(sessions),
      starting: false,
      onFailedList,
      ...(onRequestError ? { onRequestError } : {}),
    });
  }

  private watch(pick: ElementPick): () => void {
    this.pick = pick;
    return () => {
      if (this.pick === pick) this.pick = undefined;
    };
  }

  /**
   * Run a frame request, and report an error that ends an active pick to it.
   * The wait ends with `ObsoleteInspection` when the frame leaves or `ended`
   * aborts, also when the adapter settles late. `held` tells whether the
   * caller still waits for the answer: the error of a read that newer work
   * replaced reaches no pick.
   */
  async inspect<T>(
    session: ShellFrameSession,
    request: () => Promise<T>,
    { held = () => true, ended }: FrameWait = {},
  ): Promise<T> {
    const pick = this.pick;
    const frame = this.frames.get(session);
    const current = () =>
      this.pick === pick &&
      frame === this.frames.get(session) &&
      !session.controller.signal.aborted;
    try {
      return await this.requests.run(session, request, ended);
    } catch (error) {
      if (
        !ended?.aborted &&
        pick?.onRequestError &&
        pick.sessions.has(session) &&
        current() &&
        held() &&
        isPickRequestError(session, error)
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
  }

  private frame(session: ShellFrameSession): FrameElementSession {
    return new FrameElementSession(
      session,
      () => {
        this.publish();
        this.onState?.(session);
      },
      () => this.failedList(session),
    );
  }

  private publish = (): void => {
    for (const listener of this.listeners) listener();
  };

  /**
   * Tell the pick of the moment, also when it began after the list. A pick
   * that starts hears it at once, so it never starts on the failed frame.
   */
  private failedList(session: ShellFrameSession): void {
    const tell = () => {
      if (this.pick?.sessions.has(session)) this.pick.onFailedList(session);
    };
    if (this.pick?.starting) tell();
    else queueMicrotask(tell);
  }
}
