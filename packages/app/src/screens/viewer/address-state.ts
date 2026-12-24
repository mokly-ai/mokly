import { useMemo } from "react";

import type { Publication } from "../../api/types";
import { useAddressPathname, useAddressSearch } from "../../navigation/address";
import { readQuery } from "../../navigation/query";
import { viewerPage } from "../../navigation/viewer-path";
import { usePreviewScheme } from "../../theme/scheme";
import { readBuildAddressState } from "../../viewer/build-address";
import type { ViewerEntry } from "../../viewer/entry";
import type { ViewerScheme, ViewerSelection } from "../../viewer/host";
import { readViewerState } from "../../viewer/selection";
import type { SelectionDefaults, ViewerUrlState } from "../../viewer/selection";

/** The viewer's state, as the address and the resolved publication decide it. */
export interface ViewerAddressState {
  pathname: string;
  search: string;
  /** What the route's own query resolved to, and whether it needs correcting. */
  state: ViewerUrlState;
  corrected: boolean;
  /** Whether the path can hold a branch or a screen that the query names. */
  moved: boolean;
  defaults: SelectionDefaults;
  /** The open panel, which the settings dialog displaces while it is open. */
  panel: ViewerUrlState["panel"];
  /** Whether the address asks for the settings dialog, on any pane. */
  settingsRequested: boolean;
  /** Whether this publication has a comparison to list screens from. */
  comparable: boolean;
}

/**
 * Whether Share has a link to offer for the address: unknown while the address
 * resolves and while a build address reads its build, and otherwise whether
 * `shareTarget` names an address. A reference or a commit always has one,
 * also with nothing ready, because Share shares references.
 */
function shareable(
  entry: ViewerEntry,
  share: string | undefined,
  buildPublished: boolean | undefined,
): boolean | undefined {
  if (entry.kind === "loading" || entry.kind === "redirect") return undefined;
  if (entry.kind === "build" && entry.route && buildPublished === undefined)
    return undefined;
  return share !== undefined;
}

/**
 * Read the viewer's state from the address it is at, validated against what
 * the route resolved and the link Share would copy. A build address carries
 * no selection, so only its panel and settings are read there. A reader who
 * is not signed in has no projects panel and no Send feedback.
 *
 * The viewer's own state is the query and the screen of that address, which the
 * application owns because the history stack it builds is its own. See
 * `src/navigation/address.ts`.
 */
export function useViewerAddressState(
  entry: ViewerEntry,
  publication: Publication | undefined,
  share: string | undefined,
  build?: { published?: boolean },
  signedIn = true,
): ViewerAddressState {
  const pathname = useAddressPathname();
  const search = useAddressSearch();
  // An address without `scheme` shows its previews in the system preference,
  // never in the Theme the reader chose for the application.
  const preferred: ViewerScheme = usePreviewScheme();
  const page = useMemo(() => viewerPage(pathname, search), [pathname, search]);
  const query = useMemo(() => readQuery(page.query), [page]);
  const settingsRequested = query.settings !== undefined;

  const comparable =
    publication?.state === "ready" &&
    publication.changes.state !== "no-comparison";

  // Three answers, not two: while the address is still being resolved nothing
  // is known about its link, and a panel must not be corrected away on the
  // strength of an answer that has not arrived.
  const ready = shareable(entry, share, build?.published);
  const defaults = useMemo(
    () => ({
      scheme: preferred,
      publication: ready,
      account: signedIn,
    }),
    [preferred, ready, signedIn],
  );
  const buildRoute = entry.kind === "build" && entry.route;
  const { state, corrected } = useMemo(
    () =>
      buildRoute
        ? readBuildAddressState(query, defaults)
        : readViewerState(query, defaults),
    [query, defaults, buildRoute],
  );
  return {
    pathname,
    search,
    state,
    corrected,
    moved: page.moved,
    defaults,
    panel: settingsRequested ? undefined : state.panel,
    settingsRequested,
    comparable,
  };
}

/**
 * The selection of a screen chosen to share. A screen chosen to share is that
 * screen's current content, so a previous version the reader was looking at
 * ends here.
 */
export function sharedScreen(
  selection: ViewerSelection,
  screen: string | undefined,
): ViewerSelection {
  return { ...selection, screen, snapshotId: undefined };
}
