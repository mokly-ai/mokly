import type { SessionState } from "./context";

/**
 * The `localStorage` key that tells the site home on the shared origin that
 * this browser is signed in, so it can send an arriving reader to
 * `/dashboard`. It holds no secret and no identity.
 * docs/protocol/cloud/marketing-site.md#signed-in-readers fixes the key, its
 * value and who reads it.
 */
export const SIGNED_IN_KEY = "mokly.signed-in";

/** The one value that means signed in. */
export const SIGNED_IN_VALUE = "1";

/**
 * Keep the signed-in key in step with a new session state: write it for
 * `signed-in` and remove it for `signed-out`. A loading or failed read keeps
 * the key, because a flaky network must not change it. Storage that is
 * missing or throws keeps no key and changes nothing else.
 */
export function recordSessionState(state: SessionState): void {
  // Native surfaces have no window, and so no site to tell.
  if (typeof window === "undefined") return;
  try {
    if (state.status === "signed-in")
      window.localStorage.setItem(SIGNED_IN_KEY, SIGNED_IN_VALUE);
    else if (state.status === "signed-out")
      window.localStorage.removeItem(SIGNED_IN_KEY);
  } catch {
    return;
  }
}
