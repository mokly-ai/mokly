/**
 * The live screens of one shell root, under the
 * [live screens contract](../../../../docs/protocol/mokly-live-screens.md):
 * where a frame of a live view mounts its live document, and which frames
 * did not start. `live_screen_frame.ts` decides each frame's opening from
 * these, and `live_screen_start.ts` starts the frame.
 *
 * A frame runs live only on another origin than the page that shows it. A
 * shell whose adapter has an `opening`, such as `postMessageAdapter`, mounts
 * each frame on another origin, so it mounts live frames with that adapter
 * and its live opening. Any other shell runs live frames only where Serve
 * names its live port, on the host name of the page. Everything else stays
 * static.
 */

import { postMessageAdapter, type FrameAdapter } from "@mokly/frame";

import type { ShellFrameIdentity } from "./frame_registry.js";

/** The adapter and the address base with which a frame runs live. */
export interface LiveScreenDelivery {
  adapter: FrameAdapter;
  baseUrl: string | URL | undefined;
  /** Whether `adapter` is the shell's own, which mounts its other frames. */
  own: boolean;
}

/** The live document of one frame and how the frame mounts it. */
export interface LiveScreenFrame extends LiveScreenDelivery {
  /** Names the live document: another key opens it in a new element. */
  key: string;
  /** The frame, as `liveScreenFrameKey` names it for a failure. */
  frame: string;
  /** The document key of the view, when the detail gives it. */
  documentKey: string | undefined;
}

/**
 * Where the shell runs live frames: a delivery, `pending` while Serve's live
 * descriptor loads, or `undefined` where every frame stays static.
 */
export type LiveScreenDeliveryState =
  LiveScreenDelivery | "pending" | undefined;

/** The host names on which Serve's live port accepts a frame. */
const LIVE_PORT_HOSTS = new Set(["127.0.0.1", "localhost"]);

/** The key of one frame of the shell, which a failure names. */
export function liveScreenFrameKey(identity: ShellFrameIdentity): string {
  return JSON.stringify([
    identity.entryPath,
    identity.variantPath ?? "",
    identity.viewport ?? "",
    identity.colorScheme ?? "",
    identity.stepIndex ?? -1,
  ]);
}

/**
 * The live screens of one shell root: the delivery of its live frames, and
 * the frames whose live screen did not start. A failure holds for the
 * document key with which it happened: a new document key of the view, such
 * as after an edit in Serve, starts the frame again.
 */
export class ShellLiveScreens {
  readonly #own: LiveScreenDelivery;
  readonly #ports = new Map<string, LiveScreenDelivery>();
  readonly #failed = new Map<string, string | undefined>();
  readonly #listeners = new Set<() => void>();
  #revision = 0;

  constructor(adapter: FrameAdapter, baseUrl: string | URL | undefined) {
    this.#own = { adapter, baseUrl, own: true };
  }

  /**
   * The delivery of the shell's live frames, from the live port that Serve
   * names, `pending` while its descriptor loads, at the page `location`. An
   * embedded shell with a same-origin adapter runs no live frame.
   */
  delivery(
    port: number | "pending" | undefined,
    location: Pick<Location, "hostname" | "protocol">,
    embedded = false,
  ): LiveScreenDeliveryState {
    if (this.#own.adapter.opening) return this.#own;
    if (
      embedded ||
      location.protocol !== "http:" ||
      !LIVE_PORT_HOSTS.has(location.hostname)
    )
      return undefined;
    if (port === undefined || port === "pending") return port;
    const origin = `http://${location.hostname}:${port}`;
    let delivery = this.#ports.get(origin);
    if (!delivery) {
      delivery = {
        adapter: postMessageAdapter({ frameOrigin: origin }),
        baseUrl: origin,
        own: false,
      };
      this.#ports.set(origin, delivery);
    }
    return delivery;
  }

  /** Whether the frame's live screen did not start for this document key. */
  failed(key: string, documentKey: string | undefined): boolean {
    if (!this.#failed.has(key)) return false;
    const failedKey = this.#failed.get(key);
    // A failure before the detail arrived holds for the first key it gives.
    if (failedKey === undefined && documentKey !== undefined)
      this.#failed.set(key, documentKey);
    return (
      failedKey === undefined ||
      documentKey === undefined ||
      failedKey === documentKey
    );
  }

  /** Record that the frame's live screen did not start. */
  fail(key: string, documentKey: string | undefined): void {
    if (this.#failed.has(key) && this.#failed.get(key) === documentKey) return;
    this.#failed.set(key, documentKey);
    this.#changed();
  }

  /** The keys of the frames whose live screen did not start. */
  failures(): readonly string[] {
    return [...this.#failed.keys()];
  }

  /** Start the live screens of the named frames again, or of every frame. */
  retry(keys?: readonly string[]): void {
    const retried = keys ?? this.failures();
    let changed = false;
    for (const key of retried) changed = this.#failed.delete(key) || changed;
    if (changed) this.#changed();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  snapshot = (): number => this.#revision;

  #changed(): void {
    this.#revision += 1;
    for (const listener of [...this.#listeners]) listener();
  }
}
