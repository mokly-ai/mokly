/** Pure route projection and input handling for application-owned shell roots. */

import type { FrameNavigation } from "@mokly/frame";

import { resolveCatalogueSelection } from "../catalogue/entry_selection.js";
import type { ViewerSelection } from "../host/types.js";
import { eligibleAnchor } from "../navigation/activation.js";
import { folderTitleLookup } from "../registry/folder_titles.js";

import type { Catalogue } from "./catalogue.js";
import type { LiveRouteLocation } from "./live_selection.js";
import type { NavSectionNode } from "./nav_tree.js";
import type { ShellElements } from "./root_context.js";
import { routeFromUrl, type ShellRoute } from "./routes.js";
import { mergeSelection, sameSelectedEntry } from "./selection.js";
import {
  sameShellRoute,
  type ShellClickEvent,
} from "./store_browser_routes.js";
import type { EmbeddedShellEnvironment } from "./store_host.js";
import { installShellRoute } from "./store_routes.js";
import type { ShellState } from "./store_state.js";

export interface PendingNavigation {
  fragment?: string;
  location?: LiveRouteLocation;
  navigation?: FrameNavigation;
  readerFrames?: true;
  selection: ViewerSelection;
}

export function proposeHostSelection(
  catalogue: Catalogue,
  sections: readonly NavSectionNode[],
  current: ViewerSelection,
  partial: Partial<ViewerSelection>,
  live = false,
): ViewerSelection {
  return mergeSelection(
    catalogue.publicModel,
    folderTitleLookup(catalogue.hierarchy),
    sections,
    current,
    partial,
    live,
  );
}

export function hostRoute(
  catalogue: Catalogue,
  selection: Pick<ViewerSelection, "screenPath" | "snapshotId">,
  fragment?: string,
  live = false,
): ShellRoute {
  const resolved = selection.screenPath
    ? resolveCatalogueSelection(
        catalogue.publicModel,
        selection.screenPath,
        selection.snapshotId,
      )
    : undefined;
  const entry = resolved?.entry;
  const snapshot =
    (live ? resolved?.snapshotId : undefined) ?? selection.snapshotId;
  const view = entry
    ? { kind: "target" as const, target: { kind: "entry" as const, entry } }
    : selection.screenPath === null
      ? { kind: "home" as const }
      : {
          kind: "missing" as const,
          requested: selection.screenPath,
        };
  return {
    view,
    ...(snapshot ? { snapshot } : {}),
    ...(fragment ? { fragment } : {}),
  };
}

/** Project a selection commit, preserving the location of an unchanged live binding. */
export function committedHostRoute(
  catalogue: Catalogue,
  current: ShellState,
  selection: ViewerSelection,
  pending: PendingNavigation | undefined,
  live: boolean,
): ShellRoute {
  const sameEntry = sameSelectedEntry(current.selection, selection);
  if (live) {
    const { view: _view, snapshot: _snapshot, ...previous } = current.route;
    const location = pending?.location ?? (sameEntry ? previous : {});
    return {
      ...location,
      ...hostRoute(catalogue, selection, location.fragment, true),
    };
  }
  const aligned = !hostSelectionRouteChanged(catalogue, current, selection);
  const fragment =
    pending?.fragment ??
    (sameEntry && aligned ? current.route.fragment : undefined);
  return hostRoute(catalogue, selection, fragment);
}

/** Whether committing a selection must reinstall its route-owned display. */
export function hostSelectionRouteChanged(
  catalogue: Catalogue,
  state: ShellState,
  selection: ViewerSelection,
  fragment = state.route.fragment,
): boolean {
  return !sameShellRoute(
    state.route,
    hostRoute(catalogue, selection, fragment),
  );
}

/** Apply an unavailable frame destination only when the Viewer owns selection. */
export function frameMissState(
  state: ShellState,
  route: ShellRoute,
  sections: readonly NavSectionNode[],
  controlled: boolean,
  catalogue: Catalogue,
): ShellState {
  return controlled ? state : withHostRoute(state, route, sections, catalogue);
}

export function withHostRoute(
  state: ShellState,
  route: ShellRoute,
  sections: readonly NavSectionNode[],
  catalogue: Catalogue,
): ShellState {
  return installShellRoute(state, route, catalogue, sections, "embedded");
}

export function announceNavigation(
  environment: EmbeddedShellEnvironment,
  catalogue: Catalogue,
  selection: ViewerSelection,
  fragment: string | undefined,
  pending: PendingNavigation | undefined,
): void {
  const entry =
    typeof selection.screenPath === "string"
      ? resolveCatalogueSelection(
          catalogue.publicModel,
          selection.screenPath,
          selection.snapshotId,
        )?.entry
      : undefined;
  if (!entry) return;
  environment.events().onScreenNavigate?.({
    screenPath: entry.path,
    ...(selection.snapshotId ? { snapshotId: selection.snapshotId } : {}),
    ...(fragment ? { fragment } : {}),
    ...(pending?.navigation ? { navigation: pending.navigation } : {}),
  });
}

/**
 * The link that an activation of an embedded viewer would open in place, with
 * its route: a plain activation of a catalogue link in the viewer, outside
 * the host's slots and the tag picker.
 */
export function hostLink(
  event: ShellClickEvent,
  catalogue: Catalogue,
  environment: EmbeddedShellEnvironment | undefined,
  elements?: ShellElements,
): { anchor: HTMLAnchorElement; route: ShellRoute } | undefined {
  const target = event.target instanceof Element ? event.target : undefined;
  if (!target || !environment) return;
  if (elements?.inTagPicker(target)) return;
  if (elements?.inHostSlot(target)) return;
  if (event.nativeEvent && elements?.outsideRoot(event.nativeEvent)) return;
  const anchor = target.closest<HTMLAnchorElement>("a[href]");
  if (!anchor || !eligibleAnchor(event, anchor)) return;
  const href = anchor.getAttribute("href");
  if (!href) return;
  const url = new URL(href, environment.baseUrl);
  if (!ownedCatalogueUrl(url, environment.baseUrl, anchor.ownerDocument))
    return;
  return { anchor, route: routeFromUrl(catalogue, url) };
}

export function hostClick(
  event: ShellClickEvent,
  catalogue: Catalogue,
  environment: EmbeddedShellEnvironment | undefined,
  request: (route: ShellRoute) => void,
  elements?: ShellElements,
): void {
  const link = hostLink(event, catalogue, environment, elements);
  if (!link || !environment) return;
  event.preventDefault();
  elements?.pressRoute(link.anchor, link.route);
  requestHostLink(link.route, environment, request);
}

/** Request a link's route, or report a missing one, for a click or a key. */
export function requestHostLink(
  route: ShellRoute,
  environment: EmbeddedShellEnvironment,
  request: (route: ShellRoute) => void,
): void {
  if (route.view.kind === "missing") {
    environment.events().onError?.({
      code: "selection",
      message: "The requested catalogue selection is unavailable.",
    });
    return;
  }
  request(route);
}

function ownedCatalogueUrl(
  url: URL,
  baseUrl: URL,
  ownerDocument: Document,
): boolean {
  return (
    (url.origin === baseUrl.origin ||
      url.origin === ownerDocument.location.origin) &&
    url.hash === "" &&
    (url.pathname === "/" || url.pathname.startsWith("/view/"))
  );
}
