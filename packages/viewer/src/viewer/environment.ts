/** Explicit browser boundaries for application-owned shell roots. */

import { deploymentCheck, type LoadedIndex } from "../catalogue/sources.js";
import type {
  ViewerCredentials,
  ViewerEvents,
  ViewerSelection,
} from "../host/types.js";
import type { ComparisonEnvironment } from "../shell/comparison_context.js";
import type { ScrollTogetherPreference } from "../shell/comparison_scroll_preference.js";
import type { EmbeddedShellEnvironment } from "../shell/store_host.js";

/** Apply the embedded viewer's mode to every request it owns. */
export function embeddedFetch(
  credentials: ViewerCredentials = "omit",
): ComparisonEnvironment["fetch"] {
  return (input, init) => fetch(input, { ...init, credentials });
}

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
 * Use Serve's live comparison route when the source follows Serve. The
 * mounted viewer keeps its Scroll together choice across catalogue loads.
 */
export function viewerComparisonEnvironment(
  loaded: LoadedIndex,
  options: {
    credentials?: ViewerCredentials | undefined;
    urlIndex: boolean;
    live: boolean;
    reportError?(error: unknown): void;
    scrollTogether?: ScrollTogetherPreference;
    deploymentChanged(): void;
    getTransport?: ComparisonEnvironment["getTransport"];
  },
): ComparisonEnvironment {
  const fetch = embeddedFetch(options.credentials);
  return {
    baseUrl: loaded.root,
    delivery: () =>
      options.live
        ? { kind: "live" }
        : { kind: "pinned", comparisonUrl: loaded.index.comparisonUrl },
    fetch,
    ...(options.getTransport ? { getTransport: options.getTransport } : {}),
    ...(options.urlIndex && loaded.index.live === undefined
      ? {
          deploymentCheck: deploymentCheck(
            loaded.root,
            loaded.index.deploymentId,
            fetch,
            options.deploymentChanged,
          ),
        }
      : {}),
    ...(options.reportError ? { reportError: options.reportError } : {}),
    ...(options.scrollTogether
      ? { scrollTogether: options.scrollTogether }
      : {}),
  };
}
