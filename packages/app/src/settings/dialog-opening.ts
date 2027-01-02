import { useRouter } from "expo-router";
import { useEffect } from "react";

import type { Resource } from "../data/use-resource";
import { replaceAddress, writeAddress } from "../navigation/address";
import { routedEntryId } from "../navigation/traversal";

import {
  namePage,
  pageTitle,
  pathOf,
  recordedPage,
  recordOpening,
} from "./billing-return";
import {
  checkoutPage,
  checkoutRecord,
  endCheckoutReturn,
} from "./checkout-record";
import type { CheckoutHost } from "./context";
import { availablePanes, resolvePane } from "./panes";
import type { SurfaceId } from "./panes";
import { landingOf } from "./panes/billing-stripe";
import {
  layerRoute,
  namesNoScope,
  paneQuery,
  queryWithoutSettings,
} from "./routes";
import type { SettingsSection } from "./routes";
import { scopeSlugs } from "./scope";
import type { SettingsScope } from "./scope";

/**
 * Open the settings dialog on `pane` over the page the reader is on, as a
 * step the reader can take back, and name the page by `title`. Below the
 * breakpoint the dialog hands over to the pane's full-screen route, and the
 * Billing route names the page it goes back to by this title. With
 * `replace`, the dialog takes the place of the entry the reader is on, as an
 * overlay that opens from another overlay does.
 */
export function openSettingsOver(
  pane: SurfaceId,
  page: { pathname: string; search: string; title: string },
  section?: SettingsSection,
  replace = false,
): void {
  namePage(page.pathname, page.title);
  writeAddress(paneQuery(page.pathname, pane, page.search, section), replace);
}

/**
 * Open the settings dialog on `pane` over the page that an undo of a settings
 * route led to, as the step that the undo took back. The page keeps its own
 * query.
 */
export function openOverLanded(pane: SurfaceId): void {
  const { pathname, search } = window.location;
  writeAddress(paneQuery(pathname, pane, search), false);
}

/**
 * Record the page beneath the Billing pane of a workspace, with its title: its
 * own, or else the one that the account's live Checkout record of the same
 * workspace gives the same page. No control opened the dialog over the page of
 * a wide Checkout landing, so only that record knows its title.
 */
function recordBeneath(
  userId: string,
  workspaceId: string,
  pathname: string,
  search: string,
): void {
  const now = Date.now();
  const started = checkoutPage(checkoutRecord(userId, now), {
    id: workspaceId,
  });
  const title =
    pageTitle(userId, pathname, now, workspaceId) ??
    (started && pathOf(started.page) === pathname ? started.title : undefined);
  const page = recordedPage(pathname, search, title);
  recordOpening(userId, workspaceId, page, routedEntryId(), now);
}

/**
 * What the dialog over a page tells the Billing pane about a Checkout, for
 * the signed-in account `userId`: a Checkout started now returns to the page
 * beneath the dialog, and a landing's return ends once the pane takes the
 * landing off the address.
 */
export function dialogCheckout(
  userId: string,
  pathname: string,
  search: string,
): CheckoutHost {
  return {
    visit: () => ({
      userId,
      page: recordedPage(
        pathname,
        search,
        pageTitle(userId, pathname, Date.now()),
      ),
    }),
    // A cancelled landing ends its return before the dialog records the page
    // beneath, so the page is recorded here while the return has its title.
    landingCleared: (workspaceId) => {
      recordBeneath(userId, workspaceId, pathname, search);
      endCheckoutReturn(userId, workspaceId, Date.now());
    },
  };
}

/**
 * End the return of the Checkout landing that the dialog's address carries, if
 * any, as the reader closes the dialog on any pane. The dialog reads the
 * account and then the workspace. A close between those reads ends the
 * account's one return, whatever its workspace, and a close before both ends
 * none, because nothing says yet whose record the tab holds.
 */
export function endLandingReturn(
  search: string,
  userId: string | undefined,
  workspaceId: string | undefined,
): void {
  if (landingOf(search) === undefined) return;
  if (userId === undefined) return;
  endCheckoutReturn(userId, workspaceId, Date.now());
}

/**
 * What the dialog does with the page beneath it once its scope is read. Each
 * time the Billing pane opens over a product page, also by a switch to it
 * inside the open dialog, the tab records that page for the signed-in
 * account and the pane's workspace, with the dialog's own keys, such as its
 * project, beside it, the page's title, and the history entry the dialog is
 * drawn on. Below the breakpoint the pane is a full-screen route, so the
 * query form hands over to it rather than rendering nothing. That route
 * replaces the page on the same history entry, so the record is made first,
 * and it tells the route that it came from the page. The index and the
 * reader's own panes name the dialog's project in their query.
 */
export function useDialogOpening({
  open,
  compact,
  requested,
  scope,
  userId,
  pathname,
  search,
}: {
  open: boolean;
  compact: boolean;
  requested: string | undefined;
  scope: Resource<SettingsScope>;
  /** The signed-in account, once the session read names it. */
  userId: string | undefined;
  pathname: string;
  search: string;
}): void {
  const router = useRouter();
  useEffect(() => {
    if (!open || scope.status !== "ready") return;
    const { workspace, project } = scope.value;
    const pane = resolvePane(
      requested,
      availablePanes({
        workspace: Boolean(workspace),
        project: Boolean(project),
        role: workspace?.role,
      }),
    );
    if (pane === "billing" && workspace && userId !== undefined) {
      recordBeneath(userId, workspace.id, pathname, search);
    }
    if (!compact) return;
    // The pane is one that the scope gives, so it has an address; the index
    // stands in for one without, as the full-screen layer's own redirect does.
    // A route that names no scope keeps the project, because a guest of that
    // project alone has no workspace for the index to find it through.
    const rest = queryWithoutSettings(search);
    const opened = namesNoScope(pane) ? project?.id : undefined;
    const route =
      layerRoute(pane, scopeSlugs(scope.value), opened, rest) ??
      layerRoute("sections", {}, project?.id, rest);
    if (route !== undefined) replaceAddress(router, route);
  }, [open, compact, scope, requested, userId, router, pathname, search]);
}
