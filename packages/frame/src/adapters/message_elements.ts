import type { FrameErrorCode, MountedFrame } from "../frame_adapter.js";
import type { ProbeMetadata } from "../probe/metadata.js";
import type { ElementRequest, Message } from "../probe/schema.js";

import { layerObjects, validLayers } from "./element_layers.js";
import { FrameError } from "./frame_error.js";
import type { messageStateChannel } from "./message_state_channel.js";
import type { messageTransport, Request } from "./message_transport.js";

type ElementMethods = Pick<
  MountedFrame,
  | "listElements"
  | "checkElements"
  | "listElementBoundaries"
  | "elementBoxModel"
  | "scrollToElement"
  | "pickElements"
>;

export function elementPickState() {
  const starts = new Set<number>();
  let activeStart = 0;
  const reset = () => {
    activeStart = 0;
    starts.clear();
  };
  return {
    get couldBeActive() {
      return activeStart !== 0 || starts.size > 0;
    },
    sent(request: Request, requestId: number) {
      if (request.type !== "pick-elements") return;
      if (request.active) starts.add(requestId);
      else reset();
    },
    replied(type: Request["type"], requestId: number, reply?: Message) {
      if (starts.delete(requestId) && reply?.type !== "error")
        activeStart = Math.max(activeStart, requestId);
      // An element reply can use invalid-boundary for a map mismatch.
      if (
        reply?.type === "error" &&
        requestId >= activeStart &&
        (reply.code === "unavailable" ||
          (reply.code === "invalid-boundary" &&
            (type === "list" ||
              type === "list-layers" ||
              type === "highlight" ||
              type === "scroll-to" ||
              type === "measure")))
      )
        activeStart = 0;
    },
    ended() {
      // A later start may still be in flight when a pick-end event arrives.
      activeStart = 0;
    },
    reset,
  };
}

/**
 * The element methods of a negotiated version 7 session: the element layers
 * by session id, and the map converter's `checkElements`.
 */
export function messageElements(
  transport: ReturnType<typeof messageTransport>,
  inspectionFailure: () => FrameErrorCode | undefined,
  pick: ReturnType<typeof elementPickState>,
  channel: ReturnType<typeof messageStateChannel>,
  usage: () => ProbeMetadata,
) {
  const picking = channel.kind();
  const checkUsage = (initial?: FrameErrorCode) => {
    const current = inspectionFailure();
    const error = current === "disposed" ? current : (initial ?? current);
    if (error) throw new FrameError(error);
  };
  const rejectRequest = (error: unknown, initial?: FrameErrorCode): never => {
    if (!(error instanceof FrameError && error.code === "timeout"))
      checkUsage(initial);
    throw error;
  };
  const request = (body: ElementRequest) => {
    checkUsage();
    return transport.request(body).catch(rejectRequest);
  };
  const acknowledge = async (body: ElementRequest) => {
    await request(body);
    checkUsage();
  };
  const setPicking = (active: boolean) =>
    picking(() => {
      if (!active && (transport.version !== 7 || !pick.couldBeActive)) return;
      return {
        body: { type: "pick-elements", active },
        acceptErrorReply: !active,
      };
    });
  const stop = () => setPicking(false);
  const methods: ElementMethods = {
    async listElements() {
      const reply = await request({ type: "list-layers" });
      checkUsage();
      if (reply.type !== "element-layers" || !validLayers(reply, usage()))
        throw new FrameError("invalid-message");
      return layerObjects(reply);
    },
    checkElements: ({ count, tagChecksum }) =>
      acknowledge({ type: "check-elements", count, tagChecksum }),
    async listElementBoundaries(elements) {
      const requested: readonly number[] = Array.isArray(elements)
        ? elements.slice()
        : elements;
      const reply = await request({
        type: "list-elements",
        elements: requested,
      });
      checkUsage();
      const sorted = requested.toSorted((a, b) => a - b);
      if (
        reply.type !== "element-boundaries" ||
        reply.boundaries.length !== sorted.length ||
        !reply.boundaries.every(
          ({ element }, index) => element === sorted[index],
        )
      )
        throw new FrameError("invalid-message");
      return reply.boundaries;
    },
    async elementBoxModel(element) {
      const reply = await request({ type: "measure-element", element });
      checkUsage();
      if (reply.type !== "box-model") throw new FrameError("invalid-message");
      return reply.boxModel;
    },
    scrollToElement: (element) =>
      acknowledge({ type: "scroll-to-element", element }),
    async pickElements(active) {
      const initial = inspectionFailure();
      if (active) checkUsage();
      const reply = await setPicking(active).catch((error: unknown) =>
        rejectRequest(error, initial),
      );
      if (reply || initial) checkUsage(initial);
      if (reply?.type === "error") throw new FrameError(reply.code);
    },
  };
  return { methods, stop };
}
