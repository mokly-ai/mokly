/**
 * The live screen of one canvas frame, under the
 * [live screens contract](../../../../docs/protocol/mokly-live-screens.md#where-a-live-screen-runs):
 * whether the frame opens its view's live document, and with which adapter.
 * The frame chooses before its first load, from the view's live marker in
 * the index, from the tab, and from the delivery of `live_screens.ts`. Each
 * live document opens in its own element, because a frame takes its origin
 * and its sandbox at its first load, so another choice opens a new element.
 */

import { useSyncExternalStore } from "react";

import type { ShellCatalogueView } from "../catalogue/scoped_types.js";

import { useLivePort } from "./data_context.js";
import {
  useOptionalShellFrameRegistry,
  type ShellFrameIdentity,
} from "./frame_registry.js";
import {
  liveScreenFrameKey,
  type LiveScreenDelivery,
  type LiveScreenFrame,
} from "./live_screens.js";
import { useOptionalShellStore } from "./store_context.js";

const unsubscribe = () => () => undefined;
const unchanged = () => 0;

/**
 * Whether a frame of `view` runs live where the delivery allows it: a view
 * with the live marker, on a canvas that runs live screens, which only the
 * Browse tab with no compare does, and not the temporary render of a props
 * edit. Pages, documents, removed entries and comparison panes have no live
 * marker or no such frame.
 *
 * The rule for a frame while Highlight components is on is open, and it
 * belongs here. Until it is decided, the switch changes nothing here, and a
 * live frame answers each instance request with `unavailable`, so the switch
 * does not turn on over it.
 */
export function runsLive(
  view: Pick<ShellCatalogueView, "live"> | undefined,
  canvas: boolean,
  temporary: boolean,
): boolean {
  return canvas && !temporary && view?.live === true;
}

/** What decides the live screen of one frame. */
export interface LiveScreenInput {
  /** Whether the frame's canvas runs live screens. */
  canvas: boolean;
  documentKey: string | undefined;
  identity: ShellFrameIdentity;
  source: string | undefined;
  /** Whether the frame shows the temporary render of a props edit. */
  temporary: boolean;
  view: ShellCatalogueView | undefined;
}

/**
 * The live screen of a frame: its live document, `pending` while the shell
 * still learns where live frames mount, or `undefined` for a static frame.
 * A frame whose live screen did not start for its document key is static.
 */
export type LiveScreenChoice = LiveScreenFrame | "pending" | undefined;

/** The live screen of each frame of the shell, as `LiveScreenChoice` says. */
export function useLiveScreens(): (input: LiveScreenInput) => LiveScreenChoice {
  const registry = useOptionalShellFrameRegistry();
  const port = useLivePort();
  const screens = registry?.liveScreens;
  const embedded = useOptionalShellStore()?.context.embedded === true;
  useSyncExternalStore(
    screens?.subscribe ?? unsubscribe,
    screens?.snapshot ?? unchanged,
    screens?.snapshot ?? unchanged,
  );
  // A render on the server, which has no page, gives static frames.
  const delivery =
    typeof window === "undefined"
      ? undefined
      : screens?.delivery(port, window.location, embedded);
  return (input) => {
    if (!screens || !input.source || !delivery) return;
    if (!runsLive(input.view, input.canvas, input.temporary)) return;
    if (delivery === "pending") return delivery;
    const frame = liveScreenFrameKey(input.identity);
    if (screens.failed(frame, input.documentKey)) return;
    return {
      ...delivery,
      documentKey: input.documentKey,
      frame,
      key: `${deliveryKey(delivery)} ${input.source}`,
    };
  };
}

/** Names the origin of a delivery in the key of its live documents. */
function deliveryKey(delivery: LiveScreenDelivery): string {
  return delivery.own ? "own" : String(delivery.baseUrl);
}

/**
 * The frames of the shell whose live screen did not start, by the key of
 * `liveScreenFrameKey`, and `retry`, which starts them again. Each such
 * frame shows its static document.
 */
export function useLiveScreenFailures(): {
  failed: readonly string[];
  retry(keys?: readonly string[]): void;
} {
  const screens = useOptionalShellFrameRegistry()?.liveScreens;
  useSyncExternalStore(
    screens?.subscribe ?? unsubscribe,
    screens?.snapshot ?? unchanged,
    screens?.snapshot ?? unchanged,
  );
  return {
    failed: screens?.failures() ?? [],
    retry: (keys) => screens?.retry(keys),
  };
}
