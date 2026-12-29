import type { ElementLayers, MountedFrame } from "@mokly/frame";
import type { CatalogueUsage } from "@mokly/model";

import { validFrameUsage } from "./frame_instances.js";
import { frameLayers, type FrameLayers } from "./frame_layers.js";
import type { ShellFrameSession } from "./frame_registry.js";
import { InspectionWork } from "./inspection_work.js";

type ElementMethods =
  | "listElements"
  | "listElementBoundaries"
  | "elementBoxModel"
  | "scrollToElement"
  | "pickElements";

export type ElementMountedFrame = MountedFrame &
  Required<Pick<MountedFrame, ElementMethods>>;

type ReadyUsage = Extract<CatalogueUsage, { status: "ready" }>;

export type FrameElementState =
  | { kind: "idle" }
  | { kind: "unsupported" }
  | { kind: "pending" }
  | {
      kind: "ready";
      layers: FrameLayers;
      /** The usage that the frame listed the layers for. */
      usage: ReadyUsage;
      mounted: ElementMountedFrame;
    }
  | { kind: "unavailable"; reason: "usage" | "list" };

const IDLE: FrameElementState = { kind: "idle" };
const UNSUPPORTED: FrameElementState = { kind: "unsupported" };
const PENDING: FrameElementState = { kind: "pending" };
const LIST_FAILED: FrameElementState = { kind: "unavailable", reason: "list" };
export const FRAME_USAGE_UNAVAILABLE: FrameElementState = {
  kind: "unavailable",
  reason: "usage",
};

function supportsElements(
  mounted: MountedFrame,
): mounted is ElementMountedFrame {
  return (
    typeof mounted.listElements === "function" &&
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

/** Whether a frame's last list of its layers failed. */
export const listFailed = (state: FrameElementState): boolean =>
  state.kind === "unavailable" && state.reason === "list";

/**
 * List the element layers of one mounted frame for one usage revision, under
 * the [layer reads](../../../../docs/protocol/mokly-viewer-element-selection.md#layer-reads).
 * The first list, and a list after a failed one, show the pending state. A
 * list while the session holds layers keeps them until it settles. At most
 * one list runs, and a change that arrives during it lists once more after
 * it.
 */
export class FrameElementSession {
  private readonly cancellation = new AbortController();
  private readonly work: InspectionWork;
  private readonly usageRevision: number;
  private readonly errored: boolean;
  private listing: Promise<FrameElementState> | undefined;
  private attempted = false;
  private listAgain = false;
  private state: FrameElementState;
  inspect = false;
  host = false;

  constructor(
    readonly session: ShellFrameSession,
    private readonly changed: () => void,
    private readonly failed: () => void,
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

  /** Before the first list, publish whether the frame can list at all. */
  syncIdle(): void {
    if (this.attempted || this.listing) return;
    this.publish(initialState(this.session));
  }

  /**
   * List the layers at a moment of the layer reads: the first time, and
   * again after a failed list. A list that runs is shared, and held layers
   * stay until a `layers` event lists them again.
   */
  prepare(): Promise<FrameElementState> {
    if (this.listing) return this.listing;
    const { mounted, usage } = this.session;
    if (
      (this.attempted && !listFailed(this.state)) ||
      !this.work.current() ||
      usage.status !== "ready" ||
      (mounted && !supportsElements(mounted))
    )
      return Promise.resolve(this.state);
    return this.list();
  }

  /**
   * Read the layers at any other moment, such as after a wait for the
   * frame's next list: as `prepare`, except that a failed list stays failed.
   * Only a new `layers` event or a moment of the layer reads lists again
   * after it.
   */
  latest(): Promise<FrameElementState> {
    return listFailed(this.state)
      ? Promise.resolve(this.state)
      : this.prepare();
  }

  /**
   * The frame's layers changed: list them again while the session holds
   * them, or after a failed list. A list that runs lists once more after it.
   */
  layersChanged(): void {
    if (this.listing) this.listAgain = true;
    else if (this.state.kind === "ready" || listFailed(this.state))
      void this.list();
  }

  /** An event named an element: list again when the held layers lack it. */
  named(element: number): void {
    if (
      this.state.kind === "ready" &&
      !this.state.layers.positions.has(element)
    )
      this.layersChanged();
  }

  dispose(): void {
    this.cancellation.abort();
  }

  private list(): Promise<FrameElementState> {
    this.attempted = true;
    if (this.state.kind !== "ready") this.publish(PENDING);
    const listing = this.load().finally(() => {
      this.listing = undefined;
      if (!this.listAgain) return;
      this.listAgain = false;
      if (this.work.current()) this.layersChanged();
    });
    this.listing = listing;
    return listing;
  }

  private async load(): Promise<FrameElementState> {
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

        let list: ElementLayers | undefined;
        try {
          list = await mounted.listElements();
        } catch {
          list = undefined;
        }
        this.work.check();
        const layers = list && frameLayers(list, usage.ranges);
        if (!layers) {
          this.publish(LIST_FAILED);
          this.failed();
          return LIST_FAILED;
        }
        return this.publish({ kind: "ready", layers, usage, mounted });
      });
    } catch {
      if (this.work.current()) this.publish(FRAME_USAGE_UNAVAILABLE);
      return FRAME_USAGE_UNAVAILABLE;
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
