import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";

import type { Resource } from "../data/use-resource";
import { replaceAddress } from "../navigation/address";
import { resolveHome } from "../navigation/destinations";
import { projectPath, settingsPath } from "../navigation/paths";

import { reopenAddress } from "./billing-return";
import type { BillingVisit } from "./billing-visit";
import { endCheckoutReturn } from "./checkout-record";
import type { SurfaceId } from "./panes";
import { paneQuery, paneRoute } from "./routes";
import { scopeSlugs } from "./scope";
import type { SettingsScope } from "./scope";

/**
 * Where a durable settings route belongs once its scope is known. On a compact
 * surface the route is the full-screen layer, so it moves to the pane's
 * canonical address; on a wide one it hands over to the dialog, over the
 * project the scope names, or else over the workspace's destination. A
 * Checkout landing whose Checkout record holds a page hands over to that page
 * instead, with the dialog's recorded keys back on it, so the pane reads the
 * workspace whose Checkout ended, also over a page that names that workspace
 * only through the dialog's project. The landing keeps the record, so a
 * reload or a change of width during the confirmation keeps the page. Any
 * other Billing visit that came from a page, such as one that the compact
 * dialog handed over and that then widens, hands over to the page of its
 * opening record the same way, titled or not. The route draws the dialog's
 * wait until then, with its own ways out, so a destination that is read
 * hands over only while the route is still shown: a reader who left
 * meanwhile stays where they went.
 */
export function useLayerAddress({
  compact,
  requested,
  scope,
  signedIn,
  pathname,
  search,
  visit,
}: {
  compact: boolean;
  requested: SurfaceId;
  scope: Resource<SettingsScope>;
  signedIn: boolean;
  pathname: string;
  search: string;
  visit: BillingVisit;
}): void {
  const router = useRouter();
  const [redirecting, setRedirecting] = useState(false);
  const { landing, landingPage, openedOver } = visit;
  // The application renders one route at a time, so the route is shown
  // exactly while it is mounted.
  const shown = useRef(false);
  useEffect(() => {
    shown.current = true;
    return () => {
      shown.current = false;
    };
  }, []);

  useEffect(() => {
    if (!compact || scope.status !== "ready") return;
    // A pane that the scope gives no address, such as a project's pane whose
    // project the reader cannot open, lands on the settings index.
    const canonical =
      paneRoute(requested, scopeSlugs(scope.value)) ??
      settingsPath({ pane: "sections" });
    if (canonical !== pathname) replaceAddress(router, canonical + search);
  }, [compact, pathname, requested, router, scope, search]);

  useEffect(() => {
    if (compact || redirecting || !signedIn || scope.status !== "ready") {
      return;
    }
    setRedirecting(true);
    // A landing's page is its Checkout record's. Any other visit's page is the
    // one that the dialog handed it over from, if any.
    const page = landing === undefined ? openedOver() : landingPage;
    if (page !== undefined) {
      replaceAddress(router, reopenAddress(page, requested, search));
      return;
    }
    const resolvedProject = scope.value.project;
    if (resolvedProject) {
      replaceAddress(
        router,
        paneQuery(
          projectPath(resolvedProject.workspaceSlug, resolvedProject.slug),
          requested,
          search,
        ),
      );
      return;
    }
    resolveHome(scope.value.workspace)
      .then((destination) => {
        if (!shown.current) return;
        replaceAddress(router, paneQuery(destination.href, requested, search));
      })
      .catch(() => setRedirecting(false));
  }, [
    compact,
    redirecting,
    signedIn,
    requested,
    scope,
    router,
    search,
    landing,
    landingPage,
    openedOver,
  ]);

  useCompactReturn(compact, landing, landingPage, scope);
}

/**
 * A Checkout landing on a compact surface, where the full-screen pane
 * confirms the plan. Once the landing's workspace reads Team, or at once for
 * a cancelled landing, the reader goes back to the page of the landing's
 * Checkout record in place of the landing's address, and the return ends
 * there. A confirmation that is delayed or fails keeps the pane, which never
 * offers Upgrade to Team again, and keeps the record.
 */
function useCompactReturn(
  compact: boolean,
  landing: BillingVisit["landing"],
  landingPage: BillingVisit["landingPage"],
  scope: Resource<SettingsScope>,
): void {
  const router = useRouter();
  const returned = useRef(false);
  useEffect(() => {
    if (!compact || landing === undefined || landingPage === undefined) return;
    if (returned.current || scope.status !== "ready") return;
    const workspace = scope.value.workspace;
    if (!workspace) return;
    if (landing === "success" && workspace.plan !== "team") return;
    returned.current = true;
    endCheckoutReturn(workspace.id);
    replaceAddress(router, landingPage.page);
  }, [compact, landing, landingPage, scope, router]);
}
