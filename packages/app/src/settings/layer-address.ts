import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";

import type { Resource } from "../data/use-resource";
import { replaceAddress } from "../navigation/address";
import { resolveHome } from "../navigation/destinations";
import { projectPath, settingsPath } from "../navigation/paths";

import { reopenAddress, takeBillingReturn } from "./billing-return";
import type { SurfaceId } from "./panes";
import { landingOf } from "./panes/billing-stripe";
import type { Landing } from "./panes/billing-stripe";
import { paneQuery, paneRoute } from "./routes";
import { scopeSlugs } from "./scope";
import type { SettingsScope } from "./scope";

/**
 * Where a durable settings route belongs once its scope is known. On a compact
 * surface the route is the full-screen layer, so it moves to the pane's
 * canonical address; on a wide one it hands over to the dialog, over the
 * project the scope names, or else over the workspace's destination. A
 * Checkout landing with a live record of the page beneath the Billing pane
 * hands over to that page instead, with the dialog's recorded keys back on
 * it, so the pane reads the workspace whose Checkout ended, also over a page
 * that names that workspace only through the dialog's project. The route
 * draws the dialog's wait until then, with its own ways out, so a destination
 * that is read hands over only while the route is still shown: a reader who
 * left meanwhile stays where they went.
 */
export function useLayerAddress({
  compact,
  requested,
  scope,
  signedIn,
  pathname,
  search,
}: {
  compact: boolean;
  requested: SurfaceId;
  scope: Resource<SettingsScope>;
  signedIn: boolean;
  pathname: string;
  search: string;
}): void {
  const router = useRouter();
  const [redirecting, setRedirecting] = useState(false);
  // The Checkout landing the route opened with. The compact pane takes its
  // parameter off the address before the plan is confirmed, so it is read
  // once, as the route opens.
  const [landing] = useState(() =>
    requested === "billing" ? landingOf(search) : undefined,
  );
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
    const workspace = scope.value.workspace;
    const recorded =
      landing && workspace
        ? takeBillingReturn(workspace.id, Date.now())
        : undefined;
    if (recorded !== undefined) {
      replaceAddress(router, reopenAddress(recorded, requested, search));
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
  ]);

  useCompactReturn(compact, landing, scope);
}

/**
 * A Checkout landing on a compact surface, where the full-screen pane
 * confirms the plan. The landing takes the tab's record of the page beneath
 * the Billing pane once its workspace is read. Once that workspace reads
 * Team, or at once for a cancelled landing, the reader goes back to that page
 * in place of the landing's address. A confirmation that is delayed or fails
 * keeps the pane, which never offers Upgrade to Team again.
 */
function useCompactReturn(
  compact: boolean,
  landing: Landing | undefined,
  scope: Resource<SettingsScope>,
): void {
  const router = useRouter();
  const recorded = useRef<{ page: string | undefined } | undefined>(undefined);
  useEffect(() => {
    if (!compact || landing === undefined || scope.status !== "ready") return;
    const workspace = scope.value.workspace;
    if (!workspace) return;
    recorded.current ??= {
      page: takeBillingReturn(workspace.id, Date.now())?.page,
    };
    const page = recorded.current.page;
    if (page === undefined) return;
    if (landing === "success" && workspace.plan !== "team") return;
    recorded.current = { page: undefined };
    replaceAddress(router, page);
  }, [compact, landing, scope, router]);
}
