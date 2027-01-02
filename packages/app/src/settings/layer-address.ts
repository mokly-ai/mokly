import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

import { asApiError, unexpectedError } from "../api/errors";
import type { ApiError } from "../api/errors";
import type { Resource } from "../data/use-resource";
import { replaceAddress } from "../navigation/address";
import { resolveHome } from "../navigation/destinations";
import { projectPath, settingsPath } from "../navigation/paths";

import { reopenAddress } from "./billing-return";
import type { BillingVisit } from "./billing-visit";
import type { SurfaceId } from "./panes";
import type { RouteFailure } from "./route-failure";
import {
  movedPane,
  movedQuery,
  onSettingsRoute,
  paneRoute,
  queryWithoutProject,
} from "./routes";
import { scopeSlugs } from "./scope";
import type { SettingsScope } from "./scope";

/** What the wide hand-over tells the route that it leaves. */
export interface LayerAddress {
  /** The failed read of the page to hand over to, if it failed. */
  failure: RouteFailure | undefined;
  /** The reader leaves by a way out of the wait, so nothing hands over. */
  leave: () => void;
}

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
 * wait until then, with its own ways out, so a reader who left meanwhile
 * stays where they went.
 *
 * The hand-over effect owns the read of the reader's home. A change of any
 * input, such as the width or the query, drops the answer of a running read,
 * so an old answer never moves a newer visit. A failed read stops there, and
 * the route draws it with a retry until an input changes. The route is left
 * once, by the hand-over or by the reader's press. It can still be drawn while
 * the router moves away from it, so it hands over only at a settings address,
 * and a step that comes back to that address starts again.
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
  visit: Pick<BillingVisit, "landing" | "page" | "endReturn">;
}): LayerAddress {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<ApiError | undefined>(undefined);
  const left = useRef(false);
  const { page } = visit;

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
    if (!onSettingsRoute(pathname)) {
      left.current = false;
      return;
    }
    if (compact || left.current || !signedIn || scope.status !== "ready")
      return;
    const handOver = (address: string) => {
      left.current = true;
      replaceAddress(router, address);
    };
    if (page !== undefined) {
      handOver(reopenAddress(page, requested, search));
      return;
    }
    // The page to hand over to gives the dialog its project, so the project
    // that the index kept beside its route goes no further.
    const query = queryWithoutProject(search);
    const from = namesWorkspace ? scope.value.workspace?.id : undefined;
    const resolvedProject = scope.value.project;
    if (resolvedProject) {
      handOver(
        movedPane(
          projectPath(resolvedProject.workspaceSlug, resolvedProject.slug),
          requested,
          query,
          { from, to: resolvedProject.workspaceId },
        ),
      );
      return;
    }
    let current = true;
    resolveHome(scope.value.workspace).then(
      ({ href, project, workspace }) => {
        if (!current || left.current) return;
        const to = project?.workspaceId ?? workspace?.id;
        handOver(movedPane(href, requested, query, { from, to }));
      },
      (caught: unknown) => {
        if (current) setError(asApiError(caught) ?? unexpectedError());
      },
    );
    return () => {
      current = false;
      setError(undefined);
    };
  }, [
    attempt,
    compact,
    pathname,
    signedIn,
    requested,
    namesWorkspace,
    scope,
    router,
    search,
    page,
  ]);

  useCompactReturn(compact, visit, scope);

  const leave = useCallback(() => {
    left.current = true;
  }, []);
  const retry = () => setAttempt((count) => count + 1);
  return { failure: error && { error, retry }, leave };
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
  visit: Pick<BillingVisit, "landing" | "page" | "endReturn">,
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
