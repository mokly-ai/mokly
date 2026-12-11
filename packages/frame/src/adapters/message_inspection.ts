import type { MountedFrame } from "../frame_adapter.js";
import type { ProbeMetadata } from "../probe/metadata.js";

import { FrameError } from "./frame_error.js";
import { validateBoundaryUsage } from "./frame_usage.js";
import type { messageStateChannel } from "./message_state_channel.js";
import type { messageTransport } from "./message_transport.js";

type InspectionMethods = Pick<
  MountedFrame,
  | "listInstanceBoundaries"
  | "highlight"
  | "scrollTo"
  | "boxModel"
  | "contentBox"
>;

/** The Inspect state of a version 6 or 7 session, through its state channel. */
export function messageInspect(
  channel: ReturnType<typeof messageStateChannel>,
  disposed: () => boolean,
): Pick<MountedFrame, "inspect"> {
  const inspecting = channel.kind();
  return {
    async inspect(on) {
      const reply = await inspecting(() => ({ body: { type: "inspect", on } }));
      if (reply && disposed()) throw new FrameError("disposed");
    },
  };
}

export function messageInspection(
  transport: ReturnType<typeof messageTransport>,
  channel: ReturnType<typeof messageStateChannel>,
  check: (keys: readonly string[]) => void,
  usage: () => ProbeMetadata,
  disposed: () => boolean,
): InspectionMethods {
  const highlight = channel.kind();
  return {
    async listInstanceBoundaries() {
      check([]);
      const response = await transport.request({ type: "list" });
      check([]);
      if (
        response.type !== "boundaries" ||
        !validateBoundaryUsage(response.boundaries, usage())
      )
        throw new FrameError("invalid-message");
      return response.boundaries;
    },
    async highlight(keys, mode) {
      const requested: readonly string[] = Array.isArray(keys)
        ? keys.slice()
        : keys;
      if (mode !== "off") check(requested);
      const response = await highlight(() => ({
        body: { type: "highlight", keys: requested, mode },
      }));
      if (response && disposed()) throw new FrameError("disposed");
    },
    async scrollTo(key) {
      check([key]);
      await transport.request({ type: "scroll-to", key });
      check([key]);
    },
    async boxModel(key) {
      check([key]);
      const response = await transport.request({ type: "measure", key });
      check([key]);
      if (response.type !== "box-model")
        throw new FrameError("invalid-message");
      return response.boxModel;
    },
    async contentBox() {
      if (disposed()) throw new FrameError("disposed");
      const response = await transport.request({ type: "measure-content" });
      if (disposed()) throw new FrameError("disposed");
      if (response.type !== "content-box")
        throw new FrameError("invalid-message");
      return response.contentBox;
    },
  };
}
