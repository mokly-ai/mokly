/** The tab actions of the embedded viewer for links that a frame reports. */

import type { MutableRefObject } from "react";

import type { ShellBrowserActions } from "./store_browser.js";
import { EXTERNAL_TAB } from "./store_browser_actions.js";
import type { EmbeddedShellEnvironment } from "./store_host.js";

/**
 * Open a catalogue tab at its canonical URL with no opener, and an external
 * link's tab with no opener or referrer, through the host's `open`.
 */
export function hostTabActions(
  environmentRef: MutableRefObject<EmbeddedShellEnvironment | undefined>,
): Pick<ShellBrowserActions, "openExternal" | "openFrame"> {
  return {
    openFrame(href, target) {
      const environment = environmentRef.current;
      if (!environment) return;
      environment.open(
        new URL(href, environment.baseUrl).href,
        target,
        "noopener",
      );
    },
    openExternal(url) {
      environmentRef.current?.open(url, "_blank", EXTERNAL_TAB);
    },
  };
}
