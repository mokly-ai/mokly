import { useSyncExternalStore } from "react";

import type { SearchShortcut } from "@mokly/ui/catalogue-navigation";
import type { KeyPlatform } from "@mokly/ui/key-cap";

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

/**
 * The platform whose modifiers the key caps draw: Apple's, whose search key
 * is ⌘K, or the other platforms'.
 */
export function useKeyPlatform(): KeyPlatform {
  return useSearchShortcut() === "command" ? "apple" : "other";
}
