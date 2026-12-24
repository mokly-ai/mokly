import { useSyncExternalStore } from "react";

/** The platform whose modifiers a cap draws. */
export type KeyPlatform = "apple" | "other";

/** A user agent of Apple's platforms, an iPad's desktop agent included. */
const APPLE_AGENT = /Mac|iPhone|iPad|iPod/u;

/** The platform whose modifiers the caps draw for a browser's user agent. */
export function keyPlatform(userAgent: string): KeyPlatform {
  return APPLE_AGENT.test(userAgent) ? "apple" : "other";
}

/** The platform never changes while the page runs. */
function subscribe(): () => void {
  return () => undefined;
}

/**
 * The reader's platform, for the host that gives it to the parts. A render
 * without a browser takes Apple's.
 */
export function useKeyPlatform(): KeyPlatform {
  return useSyncExternalStore(
    subscribe,
    () =>
      keyPlatform(typeof navigator === "undefined" ? "" : navigator.userAgent),
    () => "apple",
  );
}
