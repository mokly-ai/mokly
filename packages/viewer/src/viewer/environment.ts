/** Explicit browser boundaries for application-owned shell roots. */

import type {
  CatalogueReadEnvironment,
  LiveReadEnvironment,
} from "../catalogue/catalogue_response.js";
import { deploymentCheck, type LoadedIndex } from "../catalogue/sources.js";
import type { ViewerEvents, ViewerSelection } from "../host/types.js";
import type { ComparisonEnvironment } from "../shell/comparison_context.js";
import type { ScrollTogetherPreference } from "../shell/comparison_scroll_preference.js";
import type { ShellDataSource } from "../shell/data_source.js";
import type { LiveViewerResume } from "../shell/live_selection.js";
import type { EmbeddedShellEnvironment } from "../shell/store_host.js";

/** Fetch an embedded viewer's artifacts when the host does not carry the read. */
const embeddedFetch: CatalogueReadEnvironment["fetch"] = (input, init) =>
  fetch(input, { ...init, credentials: "omit" });

export function embeddedReads(
  baseUrl: string | URL,
  getTransport: LiveReadEnvironment["getTransport"],
): LiveReadEnvironment {
  return {
    baseUrl,
    fetch: embeddedFetch,
    ...(getTransport ? { getTransport } : {}),
  };
}

/** Bind public viewer data to shell selection and navigation behavior. */
export function viewerShellEnvironment(
  loaded: LoadedIndex,
  selection: ViewerSelection,
  controlled: boolean,
  events: () => ViewerEvents,
  onNavigation: () => void,
  live = false,
  retained?: LiveViewerResume,
  defaults?: Partial<ViewerSelection>,
): EmbeddedShellEnvironment {
  return {
    baseUrl: loaded.root,
    controlled,
    defaults,
    events,
    ...(live ? { live: true, retained } : {}),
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
    loadDeployment: ShellDataSource["loadDeployment"];
    live: boolean;
    liveReads?: LiveReadEnvironment | undefined;
    reportError?(error: unknown): void;
    scrollTogether?: ScrollTogetherPreference;
    deploymentChanged(): void;
    getTransport?: ComparisonEnvironment["getTransport"];
  },
): ComparisonEnvironment {
  return {
    ...(options.liveReads ?? {
      baseUrl: loaded.root,
      fetch: (input, init) => fetch(input, init),
      ...(options.getTransport ? { getTransport: options.getTransport } : {}),
    }),
    delivery: () =>
      options.live
        ? { kind: "live" }
        : { kind: "pinned", comparisonUrl: loaded.index.comparisonUrl },
    ...(options.liveReads ? { embeddedLive: options.liveReads } : {}),
    ...(options.loadDeployment
      ? {
          deploymentCheck: deploymentCheck(
            loaded.index.deploymentId,
            options.loadDeployment,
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
