import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";

import type { Resource } from "../data/use-resource";
import { replaceAddress } from "../navigation/address";
import { resolveHome } from "../navigation/destinations";
import { projectPath, settingsPath } from "../navigation/paths";

import { reopenAddress } from "./billing-return";
import type { BillingVisit } from "./billing-visit";
import type { SurfaceId } from "./panes";
import { movedPane, movedQuery, paneRoute } from "./routes";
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
 * only through the dialog's project. A landing goes along only to a page of
 * its own workspace: an account that cannot open that workspace reaches its
 * own home without the landing, and so does a route that names no workspace,
 * such as Account pressed during the wait. The landing keeps the record, so a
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
  namesWorkspace,
  scope,
  signedIn,
  pathname,
  search,
  visit,
}: {
  compact: boolean;
  requested: SurfaceId;
  /** Whether the route names a workspace, which its landing is then for. */
  namesWorkspace: boolean;
  scope: Resource<SettingsScope>;
  signedIn: boolean;
  pathname: string;
  search: string;
  visit: BillingVisit;
}): void {
  const router = useRouter();
  const [redirecting, setRedirecting] = useState(false);
  const { page } = visit;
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
    if (canonical === pathname) return;
    const from = namesWorkspace ? scope.value.workspace?.id : undefined;
    const query = movedQuery(search, { from, to: from });
    replaceAddress(router, query ? `${canonical}?${query}` : canonical);
  }, [compact, namesWorkspace, pathname, requested, router, scope, search]);

  useEffect(() => {
    if (compact || redirecting || !signedIn || scope.status !== "ready") {
      return;
    }
    setRedirecting(true);
    if (page !== undefined) {
      replaceAddress(router, reopenAddress(page, requested, search));
      return;
    }
    const from = namesWorkspace ? scope.value.workspace?.id : undefined;
    const resolvedProject = scope.value.project;
    if (resolvedProject) {
      replaceAddress(
        router,
        movedPane(
          projectPath(resolvedProject.workspaceSlug, resolvedProject.slug),
          requested,
          search,
          { from, to: resolvedProject.workspaceId },
        ),
      );
      return;
    }
    resolveHome(scope.value.workspace)
      .then((destination) => {
        if (!shown.current) return;
        const { href, project, workspace } = destination;
        const to = project?.workspaceId ?? workspace?.id;
        replaceAddress(
          router,
          movedPane(href, requested, search, { from, to }),
        );
      })
      .catch(() => setRedirecting(false));
  }, [
    compact,
    redirecting,
    signedIn,
    requested,
    namesWorkspace,
    scope,
    router,
    search,
    page,
  ]);

  useCompactReturn(compact, visit, scope);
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
  visit: BillingVisit,
  scope: Resource<SettingsScope>,
): void {
  const router = useRouter();
  const returned = useRef(false);
  const { landing, page, endReturn } = visit;
  useEffect(() => {
    if (!compact || landing === undefined || page === undefined) return;
    if (returned.current || scope.status !== "ready") return;
    const workspace = scope.value.workspace;
    if (!workspace) return;
    if (landing === "success" && workspace.plan !== "team") return;
    returned.current = true;
    endReturn(workspace.id);
    replaceAddress(router, page.page);
  }, [compact, landing, page, endReturn, scope, router]);
}
