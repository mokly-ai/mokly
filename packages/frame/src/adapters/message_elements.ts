import type { FrameErrorCode, MountedFrame } from "../frame_adapter.js";
import type { ElementRequest } from "../probe/schema.js";

import { FrameError } from "./frame_error.js";
import type { messageTransport } from "./message_transport.js";

type ElementMethods = Pick<
  MountedFrame,
  | "checkElements"
  | "listElementBoundaries"
  | "elementBoxModel"
  | "scrollToElement"
  | "pickElements"
>;

/** The element methods of a negotiated version 5 session. */
export function messageElements(
  transport: ReturnType<typeof messageTransport>,
  inspectionFailure: () => FrameErrorCode | undefined,
) {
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
  const stop = () =>
    transport.request(
      { type: "pick-elements", active: false },
      { acceptErrorReply: true },
    );
  const methods: ElementMethods = {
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
      if (active) return acknowledge({ type: "pick-elements", active });
      const initial = inspectionFailure();
      const reply = await stop().catch((error: unknown) =>
        rejectRequest(error, initial),
      );
      checkUsage(initial);
      if (reply.type === "error") throw new FrameError(reply.code);
    },
  };
  return { methods, stop };
}
