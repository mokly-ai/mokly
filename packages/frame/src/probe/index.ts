import { pageDocument } from "../dom_methods.js";
import type { PageNodes, PageTemplate } from "../page_types.js";

import { elementInspection } from "./elements.js";
import { inspectionError } from "./inspection.js";
import { probeNavigation } from "./links.js";
import { sendList } from "./list_reply_parts.js";
import { liveInspectionReply, liveSession } from "./live_session.js";
import { readMetadata, unavailableMetadata } from "./metadata.js";
import { probeRuntime } from "./runtime.js";
import {
  ANSWERED_WIRE_VERSIONS,
  encodeMessage,
  envelope,
  validProbeHostMessage,
  WIRE_VERSION,
  type MessageBody,
  type WireVersion,
} from "./schema.js";
import { boundedJson, BYTE_LIMIT, hostOrigin, utf8Length } from "./values.js";
/**
 * Before a handshake the probe only listens for messages and removes its own
 * script element, so that no script of the page meets it.
 */
const win = window,
  parent = win.parent;
const hosts = new URL(win.location.href).searchParams.getAll("mokly-host");
const host =
  hosts.length === 1 && hostOrigin(hosts[0]) && hosts[0] !== win.location.origin
    ? hosts[0]
    : undefined;
let nonce: string | undefined;
let version: WireVersion = WIRE_VERSION;
let runtime: ReturnType<typeof probeRuntime> | undefined;
let live: ReturnType<typeof liveSession> | undefined;
let lastRequest = 0;
const post = (json: string) => parent.postMessage(json, host!);
const encode = (body: MessageBody) => encodeMessage(nonce!, body, version);
const send = (body: MessageBody): void => {
  // A list reply never reaches one encoding of the whole list.
  if (
    body.type === "boundaries" ||
    body.type === "element-boundaries" ||
    body.type === "element-layers"
  )
    return sendList(encode, body, post);
  const json = encode(body);
  post(
    utf8Length(json) <= BYTE_LIMIT
      ? json
      : encode({
          type: "error",
          requestId: "requestId" in body ? body.requestId : null,
          code: "limit",
        }),
  );
};
const receive = (event: MessageEvent<unknown>): void => {
  if (
    !host ||
    event.origin !== host ||
    event.source !== parent ||
    event.ports.length
  )
    return;
  const message = boundedJson(event.data);
  // The first accepted hello sets the version of the session.
  const spoken = nonce
    ? version
    : (ANSWERED_WIRE_VERSIONS.find((answered) =>
        envelope(message, nonce, answered),
      ) ?? version);
  if (!validProbeHostMessage(message, nonce, spoken)) return;
  const { type } = message;
  if (type === "hello") {
    if (!nonce) {
      const doc = pageDocument(win.document);
      const maps = doc.querySelectorAll(
        "template[data-mokly-frame-probe]",
      ) as PageNodes<PageTemplate>;
      const metadata =
        maps.length === 1
          ? readMetadata(maps[0]!.content.textContent)
          : undefined;
      // The probe runs before the parser reaches the map, and a page script can
      // open the body before it. A hello before both must start no session.
      if (doc.readyState === "loading" && !(doc.body && metadata)) return;
      nonce = message.nonce;
      version = spoken;
      const accepted = metadata ?? unavailableMetadata("unavailable");
      const session = (live = liveSession(win, doc, send));
      runtime = probeRuntime(
        win,
        accepted,
        win,
        probeNavigation(win.document, accepted, () => session.__active),
        (event) =>
          send(event.type === "error" ? { ...event, requestId: null } : event),
        {
          elements: elementInspection(doc),
          earlierCanvasKeys: version < 10,
          onDispose: () => {
            session.__dispose();
            win.removeEventListener("message", receive);
          },
        },
      );
    }
    send({ type: "ready" });
    return;
  }
  if (!runtime || !live) return;
  if (type === "dispose") return runtime.__dispose();
  if (type === "scroll-by") return runtime.__scrollBy(message.deltaY);
  const { requestId } = message;
  if (requestId <= lastRequest) return;
  lastRequest = requestId;
  try {
    if (type === "live-start") {
      const map = live.__accept();
      if (!map) return send({ type: "error", requestId, code: "unavailable" });
      runtime.__disableInspection();
      send({ type: "ack", requestId });
      void live.__start(map);
      return;
    }
    if (live.__active) {
      const reply = liveInspectionReply(message);
      if (reply) return send(reply);
    }
    let reply: MessageBody = { type: "ack", requestId };
    switch (type) {
      case "highlight":
        runtime.__highlight(message.keys, message.mode);
        break;
      case "scroll-to":
        runtime.__scroll(message.key);
        break;
      case "subscribe":
        runtime.__subscribe(message.events);
        break;
      case "canvas-keys":
        runtime.__canvasKeys(message.keys);
        break;
      case "list":
        reply = { type: "boundaries", requestId, boundaries: runtime.__list() };
        break;
      case "measure":
        reply = {
          type: "box-model",
          requestId,
          boxModel: runtime.__boxModel(message.key),
        };
        break;
      case "measure-content":
        reply = {
          type: "content-box",
          requestId,
          contentBox: runtime.__contentBox(),
        };
        break;
      case "list-layers":
        reply = {
          type: "element-layers",
          requestId,
          ...runtime.__listLayers(),
        };
        break;
      case "list-elements":
        reply = {
          type: "element-boundaries",
          requestId,
          boundaries: runtime.__listElements(message.elements),
        };
        break;
      case "measure-element":
        reply = {
          type: "box-model",
          requestId,
          boxModel: runtime.__elementBoxModel(message.element),
        };
        break;
      case "scroll-to-element":
        runtime.__scrollToElement(message.element);
        break;
      case "pick-elements":
        runtime.__pickElements(message.active);
        break;
      case "inspect":
        runtime.__inspect(message.on);
        break;
    }
    send(reply);
  } catch (error) {
    send({ type: "error", requestId, code: inspectionError(error) });
  }
};
win.addEventListener("message", receive);
win.document.currentScript?.remove();
