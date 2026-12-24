import type { SearchShortcut } from "@mokly/ui/catalogue-navigation";
import {
  keyPlatform,
  useKeyPlatform,
  type KeyPlatform,
} from "@mokly/ui/key-cap";

/** The search's shortcut on a platform: ⌘K on Apple's, else Ctrl K. */
function platformShortcut(platform: KeyPlatform): SearchShortcut {
  return platform === "apple" ? "command" : "control";
}

/** The shortcut that the key hint names for a browser's user agent. */
export function searchShortcut(userAgent: string): SearchShortcut {
  return platformShortcut(keyPlatform(userAgent));
}

/** A render without a browser shows the Command key hint. */
export function useSearchShortcut(): SearchShortcut {
  return platformShortcut(useKeyPlatform());
}
