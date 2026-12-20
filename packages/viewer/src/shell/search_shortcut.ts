import { useSyncExternalStore } from "react";

import type { SearchShortcut } from "@mokly/ui/top-bar";

/** A user agent of Apple's platforms, an iPad's desktop agent included. */
const APPLE_AGENT = /Mac|iPhone|iPad|iPod/u;

/** The shortcut that the key hint names for a browser's user agent. */
export function searchShortcut(userAgent: string): SearchShortcut {
  return APPLE_AGENT.test(userAgent) ? "command" : "control";
}

/** The platform never changes while the shell runs. */
function subscribe(): () => void {
  return () => undefined;
}

/** A render without a browser shows the Command key hint. */
export function useSearchShortcut(): SearchShortcut {
  return useSyncExternalStore(
    subscribe,
    () =>
      searchShortcut(
        typeof navigator === "undefined" ? "" : navigator.userAgent,
      ),
    () => "command",
  );
}
