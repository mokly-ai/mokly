import type { MountedFrame } from "@mokly/frame";
import type { ElementMapV1 } from "@mokly/model";

import { elementMapMatchesUsage } from "../catalogue/element_map_usage.js";

import type {
  FrameElementMapCache,
  FrameElementMapIdentity,
} from "./frame_element_cache.js";
import { validFrameUsage } from "./frame_instances.js";
import type { ShellFrameSession } from "./frame_registry.js";
import { InspectionWork } from "./inspection_work.js";

type ElementMethods =
  | "checkElements"
  | "listElementBoundaries"
  | "elementBoxModel"
  | "scrollToElement"
  | "pickElements";

export type ElementMountedFrame = MountedFrame &
  Required<Pick<MountedFrame, ElementMethods>>;

export type FrameElementState =
  | { kind: "idle" }
  | { kind: "unsupported" }
  | { kind: "pending" }
  | { kind: "ready"; map: ElementMapV1; mounted: ElementMountedFrame }
  | { kind: "unavailable"; reason: "usage" | "map" | "check" };

const IDLE: FrameElementState = { kind: "idle" };
const UNSUPPORTED: FrameElementState = { kind: "unsupported" };
const PENDING: FrameElementState = { kind: "pending" };
const MAP_UNAVAILABLE: FrameElementState = {
  kind: "unavailable",
  reason: "map",
};
const CHECK_FAILED: FrameElementState = {
  kind: "unavailable",
  reason: "check",
};
export const FRAME_USAGE_UNAVAILABLE: FrameElementState = {
  kind: "unavailable",
  reason: "usage",
};

type ElementEvidence = Extract<FrameElementState, { kind: "ready" }>;

function supportsElements(
  mounted: MountedFrame,
): mounted is ElementMountedFrame {
  return (
    typeof mounted.checkElements === "function" &&
    typeof mounted.listElementBoundaries === "function" &&
    typeof mounted.elementBoxModel === "function" &&
    typeof mounted.scrollToElement === "function" &&
    typeof mounted.pickElements === "function"
  );
}

function initialState(session: ShellFrameSession): FrameElementState {
  if (session.mounted && !supportsElements(session.mounted)) return UNSUPPORTED;
  return session.status !== "error" && session.usage.status === "ready"
    ? IDLE
    : FRAME_USAGE_UNAVAILABLE;
}

/** Load and check the map against one mounted frame's usage revision. */
export class FrameElementSession {
  private readonly cancellation = new AbortController();
  private readonly work: InspectionWork;
  private readonly usageRevision: number;
  private readonly errored: boolean;
  private evidence: ElementEvidence | undefined;
  private reading: Promise<FrameElementState> | undefined;
  private attempted = false;
  private checking: Promise<FrameElementState> | undefined;
  private geometryChanged = false;
  private checkAgain = false;
  private state: FrameElementState;
  inspect = false;
  host = false;

  constructor(
    readonly session: ShellFrameSession,
    private readonly changed: () => void,
    private readonly failed: (session: ShellFrameSession) => void,
  ) {
    this.usageRevision = session.usageRevision;
    this.errored = session.status === "error";
    this.state = initialState(session);
    this.work = new InspectionWork(
      this.cancellation.signal,
      () =>
        this.matchesRevision() &&
        !this.errored &&
        !session.controller.signal.aborted,
    );
  }

  matchesRevision(): boolean {
    return (
      this.session.usageRevision === this.usageRevision &&
      (this.session.status === "error") === this.errored
    );
  }

  getState(): FrameElementState {
    return this.state;
  }

  syncIdle(hasMapSource: boolean): void {
    if (this.attempted || this.reading) return;
    const beforeRead = initialState(this.session);
    if (beforeRead.kind !== "idle") this.publish(beforeRead);
    else if (!hasMapSource) this.publish(this.inspect ? MAP_UNAVAILABLE : IDLE);
  }

  prepare(cache: FrameElementMapCache | undefined): Promise<FrameElementState> {
    if (this.reading) return this.reading;
    if (this.checking) return this.checking;
    const { elementMapIdentity, mounted, usage } = this.session;
    if (
      !cache ||
      !elementMapIdentity ||
      this.attempted ||
      !this.work.current() ||
      usage.status !== "ready" ||
      (mounted && !supportsElements(mounted))
    )
      return Promise.resolve(this.state);

    this.attempted = true;
    this.reading = this.load(cache, elementMapIdentity).finally(() => {
      this.reading = undefined;
    });
    this.publish(PENDING);
    return this.reading;
  }

  geometry(checkNow: boolean): void {
    this.geometryChanged = true;
    if (!checkNow) return;
    if (!this.evidence || !this.work.current()) return;
    // One more check covers events that arrive during the current check.
    if (this.checking) this.checkAgain = true;
    else this.check(this.evidence);
  }

  dispose(): void {
    this.cancellation.abort();
  }

  private async load(
    cache: FrameElementMapCache,
    identity: FrameElementMapIdentity,
  ): Promise<FrameElementState> {
    try {
      return await this.work.run(async () => {
        const mounted = await this.session.ready;
        this.work.check();
        if (!supportsElements(mounted)) return this.publish(UNSUPPORTED);

        const { appliedUsageRevision, usage } = this.session;
        if (
          usage.status !== "ready" ||
          (appliedUsageRevision !== undefined &&
            appliedUsageRevision !== this.usageRevision) ||
          !validFrameUsage(this.session)
        )
          return this.publish(FRAME_USAGE_UNAVAILABLE);

        const result = await cache.read(identity);
        this.work.check();
        if (result.kind === "retry") this.attempted = false;
        if (result.kind !== "map" || !elementMapMatchesUsage(result.map, usage))
          return this.publish(MAP_UNAVAILABLE);

        this.evidence = { kind: "ready", map: result.map, mounted };
        return this.check(this.evidence);
      });
    } catch {
      if (this.work.current()) this.publish(FRAME_USAGE_UNAVAILABLE);
      return FRAME_USAGE_UNAVAILABLE;
    }
  }

  async recheckIfChanged(notifyPick: boolean): Promise<FrameElementState> {
    if (this.checking) await this.checking;
    if (this.checking) return this.checking;
    return this.geometryChanged && this.evidence && this.work.current()
      ? this.check(this.evidence, notifyPick)
      : this.state;
  }

  private check(
    evidence: ElementEvidence,
    notifyPick = true,
  ): Promise<FrameElementState> {
    this.geometryChanged = false;
    this.checking = this.runCheck(evidence, notifyPick);
    return this.checking;
  }

  private async runCheck(
    evidence: ElementEvidence,
    notifyPick: boolean,
  ): Promise<FrameElementState> {
    const { count, tagChecksum } = evidence.map;
    let request: Promise<void>;
    try {
      request = evidence.mounted.checkElements({ count, tagChecksum });
    } catch (error) {
      request = Promise.reject(error);
    }
    let state: FrameElementState = evidence;
    try {
      await request;
    } catch {
      state = CHECK_FAILED;
    }
    try {
      if (!this.work.current()) return FRAME_USAGE_UNAVAILABLE;
      this.publish(state);
      if (notifyPick && state === CHECK_FAILED) this.failed(this.session);
      return state;
    } finally {
      this.checking = undefined;
      if (this.checkAgain) {
        this.checkAgain = false;
        this.geometry(true);
      }
    }
  }

  private publish(state: FrameElementState): FrameElementState {
    if (this.state !== state) {
      this.state = state;
      this.changed();
    }
    return state;
  }
}
