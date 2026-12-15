import type { FrameAdapter } from "../frame_adapter.js";

import { temporaryFrameUrl } from "./frame_mount.js";
import { createPostMessageAdapter } from "./post_message_adapter.js";

/** Mount a render preview on the Serve origin that owns its probe. */
export function temporaryPostMessageAdapter(options: {
  frameOrigin: string;
}): FrameAdapter {
  return createPostMessageAdapter(options.frameOrigin, temporaryFrameUrl);
}
