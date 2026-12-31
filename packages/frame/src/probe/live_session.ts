import { isHtml, propertyOf } from "../dom_methods.js";
import type { PageDocument } from "../page_types.js";

import { readLiveMap, type LiveMap } from "./live_map.js";
import type { HostMessage, LiveState, MessageBody } from "./schema.js";

type LiveReport = Extract<MessageBody, { type: "live-state" }>;

export function liveSession(
  win: Window,
  doc: PageDocument,
  send: (report: LiveReport) => void,
) {
  let phase: "static" | "starting" | LiveState | "disposed" = "static";
  const report = (state: LiveState) => {
    phase = state;
    send({ type: "live-state", state });
  };
  const failed = () => {
    if (phase === "starting" || phase === "ready") report("failed");
  };
  return {
    get __active() {
      return phase !== "static";
    },
    __accept() {
      if (phase !== "static") return;
      const map = readLiveMap(doc, win.location);
      if (map) phase = "starting";
      return map;
    },
    async __start(map: LiveMap) {
      try {
        const runtime: { start?: unknown } = await import(map.module);
        if (phase !== "starting") return;
        if (typeof runtime.start !== "function") return failed();
        await runtime.start({ data: map.data, failed });
      } catch {
        failed();
        return;
      }
      if (phase !== "starting") return;
      report("ready");
      scrollToFragment(win);
    },
    __dispose() {
      phase = "disposed";
    },
  };
}

export function liveInspectionReply(
  message: HostMessage & { requestId: number },
): MessageBody | undefined {
  const { requestId } = message;
  switch (message.type) {
    case "list":
    case "scroll-to":
    case "measure":
    case "list-layers":
    case "list-elements":
    case "measure-element":
    case "scroll-to-element":
      break;
    case "highlight":
      if (message.mode === "off") return { type: "ack", requestId };
      break;
    case "pick-elements":
      if (!message.active) return { type: "ack", requestId };
      break;
    default:
      return;
  }
  return { type: "error", requestId, code: "unavailable" };
}

function scrollToFragment(win: Window): void {
  const encoded = win.location.hash.slice(1);
  if (!encoded) return;
  let fragment = encoded;
  try {
    fragment = decodeURIComponent(encoded);
  } catch {
    // A malformed escape can still occur in a literal id.
  }
  const doc = win.document;
  const element =
    propertyOf(doc, "getElementById").call(doc, fragment) ??
    Array.from(propertyOf(doc, "getElementsByName").call(doc, fragment)).find(
      (candidate) => isHtml(candidate, "a"),
    );
  if (element)
    propertyOf(element, "scrollIntoView").call(element, {
      behavior: "instant",
    });
  else if (fragment.toLowerCase() === "top")
    win.scrollBy({
      top: -win.scrollY,
      left: -win.scrollX,
      behavior: "instant",
    });
}
