/** Explicit browser boundaries for application-owned shell roots. */

import type { LoadedIndex } from "../catalogue/sources.js";
import { deploymentCheck } from "../catalogue/sources.js";
import type { ViewerEvents, ViewerSelection } from "../host/types.js";
import type { ComparisonEnvironment } from "../shell/comparison_context.js";
import type { ScrollTogetherPreference } from "../shell/comparison_scroll_preference.js";
import type { EmbeddedShellEnvironment } from "../shell/store_host.js";

/** Bind public viewer data to shell selection and navigation behavior. */
export function viewerShellEnvironment(
  loaded: LoadedIndex,
  selection: ViewerSelection,
  controlled: boolean,
  events: () => ViewerEvents,
  onNavigation: () => void,
): EmbeddedShellEnvironment {
  return {
    baseUrl: loaded.root,
    controlled,
    events,
    onNavigation,
    open(url, target, features) {
      return typeof window === "undefined"
        ? null
        : window.open(url, target, features);
    },
    selection,
  };
}

/**
 * Keep embedded comparisons pinned to the catalogue that declared them. The
 * Scroll together choice belongs to the mounted viewer, not to one source, so
 * the caller supplies the one it keeps above source replacement.
 */
export function viewerComparisonEnvironment(
  loaded: LoadedIndex,
  reportError?: (error: unknown) => void,
  scrollTogether?: ScrollTogetherPreference,
  deploymentChanged?: () => void,
  checkDeployment = true,
  getTransport?: ComparisonEnvironment["getTransport"],
): ComparisonEnvironment {
  return {
    baseUrl: loaded.root,
    delivery: () => ({
      kind: "pinned",
      comparisonUrl: loaded.index.comparisonUrl,
    }),
    fetch: (input, init) => fetch(input, init),
    ...(getTransport ? { getTransport } : {}),
    ...(checkDeployment && deploymentChanged && loaded.index.live === undefined
      ? {
          deploymentCheck: deploymentCheck(
            loaded.root,
            loaded.index.deploymentId,
            undefined,
            deploymentChanged,
          ),
        }
      : {}),
    ...(reportError ? { reportError } : {}),
    ...(scrollTogether ? { scrollTogether } : {}),
  };
}
