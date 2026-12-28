/**
 * One measurement of a selected target's box on its frame, and the reading
 * that it gives, which the readers of a selected instance and of a selected
 * element share. A reader measures its target when the caller selects it,
 * and again after each `geometry` event of the target's frame. It keeps one
 * measurement of a target in flight and one trailing measurement. Another
 * target, session, or revision ends the wait for the running measurement and
 * starts its own at once, whatever the adapter does. Changed evidence of the same
 * target measures again like a `geometry` event. The reader fences each result
 * to the session revision that asked for it: a result applies only while the
 * target, the session, its readiness, its mount, its usage revision, and the
 * evidence that the measurement read stay the same.
 */

import type { Box, InstanceBoxModel } from "@mokly/frame";

import {
  captureFrame,
  currentFrameCapture,
  type ShellFrameCapture,
} from "./frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import type { InstanceBoxSizes } from "./instance_box_sizes.js";

type Mount = NonNullable<ShellFrameSession["mounted"]>;

/**
 * The box of a selected instance or element, as the frame's
 * `elementBoxModel` also gives an element an `InstanceBoxModel`.
 */
export interface BoxReading {
  /**
   * The border box, or without a box model the smallest rectangle that holds
   * the target's boxes, in the frame's CSS pixels.
   */
  box: Box;
  /** The box model, when the frame measured one. */
  model?: InstanceBoxModel;
  /** The rounded sizes of the box model. */
  sizes?: InstanceBoxSizes;
}

/** Serialize the measurements of one target and fence them to their session revision. */
export abstract class FrameBoxReader<Target> {
  private session: ShellFrameSession | undefined;
  private target: Target | undefined;
  private revision = -1;
  private status: ShellFrameSession["status"] | undefined;
  private mounted: ShellFrameSession["mounted"];
  private evidenceToken: unknown;
  private capture: ShellFrameCapture | undefined;
  private value: BoxReading | undefined;
  private readonly listeners = new Set<() => void>();
  private connected = false;
  private pending = false;
  /** Ends the wait of the running measurement. */
  private running: AbortController | undefined;
  /** The moment of the latest selection or `geometry` event. */
  protected since = 0;

  constructor(protected readonly registry: ShellFrameRegistry) {}

  /** Whether two targets name the same thing to measure. */
  protected abstract sameTarget(left: Target, right: Target): boolean;

  /**
   * Measure `target` on a ready session's mount, and give the reading to
   * `apply`, which drops it when it is late. A measurement that cannot
   * start, such as for a target that the frame no longer holds, applies
   * nothing. `ended` aborts once a later selection replaces the measurement,
   * and each wait on the frame must end with it.
   */
  protected abstract measureTarget(
    session: ShellFrameSession,
    mounted: Mount,
    target: Target,
    apply: (reading: BoxReading | undefined) => void,
    ended: AbortSignal,
  ): Promise<void>;

  /**
   * The evidence of a session that a measurement reads beyond its usage
   * revision, such as the listed layers of an element; a change measures
   * again.
   */
  protected evidence(_session: ShellFrameSession): unknown {
    return undefined;
  }

  snapshot = (): BoxReading | undefined => this.value;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  connect(): () => void {
    this.connected = true;
    const changed = () => this.selectTarget(this.session, this.target);
    const unsubscribe = this.registry.subscribe(changed);
    const unsubscribeElements = this.registry.elements.subscribe(changed);
    const unsubscribeEvents = this.registry.subscribeEvents(
      (session, event) => {
        if (session === this.session && event.type === "geometry")
          this.refresh();
      },
    );
    this.refresh();
    return () => {
      unsubscribe();
      unsubscribeElements();
      unsubscribeEvents();
      this.connected = false;
      this.pending = false;
      this.end();
    };
  }

  private same(left: Target | undefined, right: Target | undefined): boolean {
    return left === undefined || right === undefined
      ? left === right
      : this.sameTarget(left, right);
  }

  /** Measure `target` on a session; none measures nothing. */
  protected selectTarget(
    session: ShellFrameSession | undefined,
    target: Target | undefined,
  ): void {
    const evidence = session && this.evidence(session);
    const kept =
      session === this.session &&
      this.same(target, this.target) &&
      (session?.usageRevision ?? -1) === this.revision &&
      session?.status === this.status &&
      session?.mounted === this.mounted;
    if (kept && evidence === this.evidenceToken) return;
    this.session = session;
    this.target = target;
    this.revision = session?.usageRevision ?? -1;
    this.status = session?.status;
    this.mounted = session?.mounted;
    this.evidenceToken = evidence;
    // New evidence of a kept target is a refresh, so it waits for its turn.
    if (kept) this.publish(undefined);
    else this.end();
    this.refresh();
  }

  /** End the running measurement and its reading. */
  private end(): void {
    this.running?.abort();
    this.running = undefined;
    this.publish(undefined);
  }

  /** The reading of `target` on a session, while it is current. */
  protected readTarget(
    session: ShellFrameSession | undefined,
    target: Target | undefined,
  ): BoxReading | undefined {
    return session === this.session &&
      this.same(target, this.target) &&
      this.capture &&
      currentFrameCapture(this.registry, this.capture)
      ? this.value
      : undefined;
  }

  private publish(value: BoxReading | undefined): void {
    if (this.value === value) return;
    this.value = value;
    for (const listener of this.listeners) listener();
  }

  private refresh(): void {
    this.since = this.registry.geometry.lists.now();
    this.pending = true;
    void this.measure();
  }

  private async measure(): Promise<void> {
    if (!this.connected || this.running || !this.pending) return;
    this.pending = false;
    const { session, target } = this;
    const mounted = session?.mounted;
    if (
      !session ||
      target === undefined ||
      session.status !== "ready" ||
      session.controller.signal.aborted ||
      !this.registry.values().includes(session) ||
      !mounted
    )
      return;
    const capture = captureFrame(session);
    const { evidenceToken } = this;
    const running = new AbortController();
    const apply = (reading: BoxReading | undefined) => {
      if (
        running === this.running &&
        evidenceToken === this.evidenceToken &&
        target === this.target &&
        session === this.session &&
        session.status === "ready" &&
        session.mounted === mounted &&
        currentFrameCapture(this.registry, capture)
      ) {
        this.capture = capture;
        this.publish(reading);
      }
    };
    this.running = running;
    try {
      await this.measureTarget(session, mounted, target, apply, running.signal);
    } catch {
      apply(undefined);
    } finally {
      if (running === this.running) {
        this.running = undefined;
        if (this.pending) void this.measure();
      }
    }
  }
}
