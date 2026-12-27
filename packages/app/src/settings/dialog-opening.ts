import { useRouter } from "expo-router";
import { useEffect } from "react";

import type { Resource } from "../data/use-resource";
import { replaceAddress, writeAddress } from "../navigation/address";
import { settingsPath } from "../navigation/paths";
import { routedEntryId } from "../navigation/traversal";

import {
  namePage,
  pageTitle,
  recordedPage,
  recordOpening,
} from "./billing-return";
import { endCheckoutReturn } from "./checkout-record";
import type { CheckoutHost } from "./context";
import { availablePanes, resolvePane } from "./panes";
import type { SurfaceId } from "./panes";
import { landingOf } from "./panes/billing-stripe";
import { paneQuery, paneRoute, queryWithoutSettings } from "./routes";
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
    landingCleared: (workspaceId) =>
      endCheckoutReturn(userId, workspaceId, Date.now()),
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
 * and it tells the route that it came from the page.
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
      const now = Date.now();
      recordOpening(
        userId,
        workspace.id,
        recordedPage(pathname, search, pageTitle(userId, pathname, now)),
        routedEntryId(),
        now,
      );
    }
    if (!compact) return;
    // The pane is one that the scope gives, so it has an address; the index
    // stands in for one without, as the full-screen layer's own redirect does.
    const route =
      paneRoute(pane, scopeSlugs(scope.value)) ??
      settingsPath({ pane: "sections" });
    const rest = queryWithoutSettings(search);
    replaceAddress(router, rest.length > 0 ? `${route}?${rest}` : route);
  }, [open, compact, scope, requested, userId, router, pathname, search]);
}
