// @ts-check
/* global document, location, performance, URL, window */

/**
 * The signed-in island: it sends a signed-in reader who arrives at the home
 * from outside the site to the app's `/dashboard`, as
 * docs/protocol/cloud/marketing-site.md#signed-in-readers fixes it.
 *
 * - The app keeps `mokly.signed-in` as `1` in `localStorage` while it is
 *   signed in. Any other value, or storage that throws, shows the home.
 * - Only a new navigation moves the reader. Back, Forward and reload show
 *   the home, because they are not arrivals.
 * - A referrer from the site's own origin shows the home, so the site's
 *   links to it keep their meaning. An empty referrer, as from a typed
 *   address or a bookmark, counts as an arrival from outside.
 * - The move replaces the address, so Back from the dashboard does not come
 *   back here, and it hides the root, because the parser goes on and the
 *   home could paint while the browser leaves.
 *
 * The home's head loads this file before the scheme island, in the same
 * classic, blocking script, so the move starts before the first paint. It is
 * self-contained, so the layout can emit its source and the build can move
 * it into a content-hashed file under /_astro/.
 */
(() => {
  /** The key that the app keeps while it is signed in. */
  const KEY = "mokly.signed-in";
  /** The one value that means signed in. */
  const SIGNED_IN = "1";
  /** Where a signed-in reader goes. */
  const DESTINATION = "/dashboard";

  /** Whether the app left its signed-in key. Storage that throws holds none. */
  const signedIn = () => {
    try {
      return window.localStorage.getItem(KEY) === SIGNED_IN;
    } catch {
      return false;
    }
  };

  /** Whether this view is a new navigation, not Back, Forward or reload. */
  const arrival = () => {
    const [entry] = performance.getEntriesByType("navigation");
    return entry !== undefined && "type" in entry && entry.type === "navigate";
  };

  /** Whether the reader came from outside the site, or from nowhere. */
  const fromOutside = () => {
    if (document.referrer === "") return true;
    try {
      return new URL(document.referrer).origin !== location.origin;
    } catch {
      return true;
    }
  };

  if (!signedIn() || !arrival() || !fromOutside()) return;
  document.documentElement.style.visibility = "hidden";
  location.replace(DESTINATION);
})();
