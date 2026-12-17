import type { BrowserWindow } from "electron";

import { localCheckoutId } from "../../app/src/navigation/local-path.js";

import type { createHostSupervisor } from "./host-supervisor.js";
import type { LocalChannel } from "./local-bridge.js";
import { isDesktopAddress } from "./origin.js";

type WindowHosts = Pick<
  ReturnType<typeof createHostSupervisor>,
  "show" | "onState"
>;

/** Follow the checkout in the main frame and send state to that frame only. */
export function wireLocalWindow(
  window: Pick<BrowserWindow, "webContents" | "once" | "isDestroyed">,
  hosts: WindowHosts,
  warn: (error: unknown) => void,
): void {
  const contents = window.webContents;
  const show = (address: string) => {
    const url = URL.parse(address);
    hosts.show(
      url && isDesktopAddress(url) ? localCheckoutId(url.pathname) : null,
    );
  };
  contents.on("did-navigate", (_event, address) => show(address));
  contents.on("did-navigate-in-page", (_event, address, mainFrame) => {
    if (mainFrame) show(address);
  });
  const unsubscribe = hosts.onState((id, state) => {
    if (window.isDestroyed()) return;
    const url = URL.parse(contents.getURL());
    if (url && isDesktopAddress(url)) {
      try {
        contents.send(
          "desktop-local:host-state" satisfies LocalChannel<"host-state">,
          id,
          state,
        );
      } catch (error) {
        warn(error);
      }
    }
  });
  window.once("closed", () => {
    unsubscribe();
    hosts.show(null);
  });
}
