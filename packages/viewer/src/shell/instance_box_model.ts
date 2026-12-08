/**
 * The selected instance's box on its frame and its box model. The reader
 * measures the box model through the frame adapter's `boxModel`, again after
 * each `geometry` event, and fences each result to the session revision that
 * asked for it. An instance without a box model, or a frame whose adapter
 * has none, takes the smallest rectangle that holds its boxes instead. An
 * instance with more than one copy reads no box model, because the frame
 * measures the box model of a whole key, and takes the smallest rectangle
 * that holds the boxes of the chosen copy's range.
 */

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";

import type { Box, InstanceBoxModel } from "@mokly/frame";

import type { CanvasSelected } from "./canvas_selection.js";
import {
  captureFrame,
  currentFrameCapture,
  frameHasInstance,
  readyFrameRanges,
  type ShellFrameCapture,
} from "./frame_instances.js";
import type {
  ShellFrameRegistry,
  ShellFrameSession,
} from "./frame_registry.js";
import {
  boundaryBox,
  instanceBoxSizes,
  type InstanceBoxSizes,
} from "./instance_box_sizes.js";
import { copiesOf, keptCopy } from "./instance_copies.js";

export interface InstanceBoxReading {
  /**
   * The instance's border box, or without a box model the smallest rectangle
   * that holds its boxes, in the frame's CSS pixels.
   */
  box: Box;
  /** The box model, when the frame measured one. */
  model?: InstanceBoxModel;
  /** The rounded sizes of the box model. */
  sizes?: InstanceBoxSizes;
}

/** Serialize selection measurements and fence results to their session revision. */
export class InstanceBoxModelReader {
  private session: ShellFrameSession | undefined;
  private key: string | undefined;
  private copy: string | undefined;
  private revision = -1;
  private status: ShellFrameSession["status"] | undefined;
  private mounted: ShellFrameSession["mounted"];
  private capture: ShellFrameCapture | undefined;
  private value: InstanceBoxReading | undefined;
  private readonly listeners = new Set<() => void>();
  private connected = false;
  private pending = false;
  private inFlight = false;
  private request = 0;

  constructor(private readonly registry: ShellFrameRegistry) {}

  snapshot = (): InstanceBoxReading | undefined => this.value;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  connect(): () => void {
    this.connected = true;
    const unsubscribe = this.registry.subscribe(() =>
      this.select(this.session, this.key, this.copy),
    );
    const unsubscribeEvents = this.registry.subscribeEvents(
      (session, event) => {
        if (session === this.session && event.type === "geometry")
          this.refresh();
      },
    );
    this.refresh();
    return () => {
      unsubscribe();
      unsubscribeEvents();
      this.connected = false;
      this.pending = false;
      this.request += 1;
      this.publish(undefined);
    };
  }

  /** Measure the instance `key` on a session, with its chosen copy. */
  select(
    session: ShellFrameSession | undefined,
    key: string | undefined,
    copy?: string,
  ): void {
    if (
      session === this.session &&
      key === this.key &&
      copy === this.copy &&
      (session?.usageRevision ?? -1) === this.revision &&
      session?.status === this.status &&
      session?.mounted === this.mounted
    )
      return;
    this.session = session;
    this.key = key;
    this.copy = copy;
    this.revision = session?.usageRevision ?? -1;
    this.status = session?.status;
    this.mounted = session?.mounted;
    this.request += 1;
    this.publish(undefined);
    this.refresh();
  }

  read(
    session: ShellFrameSession | undefined,
    key: string | undefined,
    copy?: string,
  ): InstanceBoxReading | undefined {
    return session === this.session &&
      key === this.key &&
      copy === this.copy &&
      this.capture &&
      currentFrameCapture(this.registry, this.capture)
      ? this.value
      : undefined;
  }

  private publish(value: InstanceBoxReading | undefined): void {
    if (this.value === value) return;
    this.value = value;
    for (const listener of this.listeners) listener();
  }

  private refresh(): void {
    this.pending = true;
    void this.measure();
  }

  private async measure(): Promise<void> {
    if (!this.connected || this.inFlight || !this.pending) return;
    this.pending = false;
    const { copy, session, key } = this;
    const mounted = session?.mounted;
    if (
      !session ||
      !key ||
      session.status !== "ready" ||
      session.controller.signal.aborted ||
      !this.registry.values().includes(session) ||
      !mounted
    )
      return;
    const capture = captureFrame(session);
    const request = this.request;
    const apply = (reading: InstanceBoxReading | undefined) => {
      if (
        request === this.request &&
        key === this.key &&
        copy === this.copy &&
        session === this.session &&
        session.status === "ready" &&
        session.mounted === mounted &&
        currentFrameCapture(this.registry, capture)
      ) {
        this.capture = capture;
        this.publish(reading);
      }
    };
    this.inFlight = true;
    try {
      if (!frameHasInstance(session, key)) return;
      const copies = copiesOf(readyFrameRanges(session), key);
      const chosen = copies.length > 1 ? keptCopy(copies, copy) : undefined;
      const model =
        chosen === undefined
          ? await this.registry.elements.inspect(
              session,
              "instance",
              () => mounted.boxModel?.(key) ?? Promise.resolve(null),
            )
          : null;
      if (model) {
        apply({ box: model.box, model, sizes: instanceBoxSizes(model) });
        return;
      }
      const boundaries = await this.registry.elements.inspect(
        session,
        "instance",
        () => mounted.listInstanceBoundaries(),
      );
      const box = boundaryBox(boundaries, key, chosen);
      apply(box ? { box } : undefined);
    } catch {
      apply(undefined);
    } finally {
      this.inFlight = false;
      if (this.pending) void this.measure();
    }
  }
}

/** The box of the selected instance, with its chosen copy, on its session. */
export function useInstanceBoxModel(
  registry: ShellFrameRegistry | undefined,
  session: ShellFrameSession | undefined,
  instance: Extract<CanvasSelected, { kind: "instance" }> | undefined,
): InstanceBoxReading | undefined {
  const { copy, key } = instance ?? {};
  const reader = useMemo(
    () => (registry ? new InstanceBoxModelReader(registry) : undefined),
    [registry],
  );
  const subscribe = useCallback(
    (listener: () => void) => reader?.subscribe(listener) ?? (() => {}),
    [reader],
  );
  const snapshot = useCallback(() => reader?.snapshot(), [reader]);
  useSyncExternalStore(subscribe, snapshot, () => undefined);
  useEffect(() => reader?.connect(), [reader]);
  useEffect(
    () => reader?.select(session, key, copy),
    [copy, key, reader, session],
  );
  return reader?.read(session, key, copy);
}
