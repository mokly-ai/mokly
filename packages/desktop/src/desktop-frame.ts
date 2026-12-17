import type { IpcMainInvokeEvent } from "electron";

import { isDesktopAddress } from "./origin.js";

export function requireDesktopFrame(event: IpcMainInvokeEvent): URL {
  const frame = event.senderFrame;
  if (frame && frame === event.sender.mainFrame) {
    const address = URL.parse(frame.url);
    if (address && isDesktopAddress(address)) return address;
  }
  throw new Error("Desktop IPC requires the main desktop frame");
}
