import type { FrameMount } from "../frame_adapter.js";
import { DEFAULT_CANVAS_KEYS, normalizeCanvasKeys } from "../keyboard.js";
import type { WireVersion } from "../probe/schema.js";

import type { messageStateChannel } from "./message_state_channel.js";

/** Keep the latest host list even when the probe has an older one in flight. */
export function messageCanvasKeys(
  channel: ReturnType<typeof messageStateChannel>,
  version: () => WireVersion,
  { canvasInput, canvasKeys }: FrameMount,
) {
  let keys: readonly string[] =
    canvasKeys === undefined
      ? DEFAULT_CANVAS_KEYS
      : normalizeCanvasKeys(canvasKeys);
  const replace = channel.kind();
  const send = async () => {
    await replace(() =>
      canvasInput && version() >= 10
        ? { body: { type: "canvas-keys", keys } }
        : undefined,
    );
  };
  return {
    current: () => keys,
    async start() {
      if (canvasKeys !== undefined) await send();
    },
    async update(next: readonly string[]) {
      if (canvasInput) keys = normalizeCanvasKeys(next);
      await send();
    },
  };
}
