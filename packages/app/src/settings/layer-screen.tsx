import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";

import { PaneError } from "../components/resource-state";
import { useCompact } from "../layout/viewport";
import {
  replaceAddress,
  useAddressPathname,
  useAddressSearch,
} from "../navigation/address";
import { signInHref } from "../navigation/destinations";
import { dashboardPath } from "../navigation/paths";
import { PresenceWithoutPlace } from "../presence/page";
import { useSession } from "../session/context";

import { useBillingVisit } from "./billing-visit";
import { SettingsProvider } from "./context";
import { endLandingReturn, openOverLanded } from "./dialog-opening";
import { useDirtyState } from "./dirty";
import { DiscardConfirmation } from "./discard";
import { useLayerAddress } from "./layer-address";
import { useLayerExits } from "./layer-exits";
import { PaneView } from "./pane-view";
import { availablePanes, paneTitle, resolvePane } from "./panes";
import type { SurfaceId } from "./panes";
import { routeFailure } from "./route-failure";
import { SettingsRouteWait } from "./route-wait";
import { addressedProject, layerRoute, namesNoScope } from "./routes";
import { scopeSlugs, scopeWorkspaceId, useSettingsScope } from "./scope";
import { ScopeWait, scopePanes } from "./scope-wait";
import { SettingsLayer } from "./surface";

/**
 * The durable settings routes. On a compact surface they are the full-screen
 * layer; on a wide one they redirect onto the page the reader would be on with
 * the dialog open, so one link works everywhere. Both draw the requested
 * pane's wait from the session read on.
 */
export function SettingsRoute({
  pane: requested,
  workspaceId,
  projectId,
  workspaceSlug,
  projectSlug,
}: {
  pane: SurfaceId;
  workspaceId?: string;
  projectId?: string;
  workspaceSlug?: string;
  projectSlug?: string;
}) {
  const router = useRouter();
  const compact = useCompact();
  const pathname = useAddressPathname();
  const search = useAddressSearch();
  const sessionRead = useSession();
  const { state } = sessionRead;
  const drafts = useDirtyState();
  const [paneView, setPaneView] = useState<
    | {
        id: "slug";
        pane: "workspace" | "project";
        title: string;
      }
    | undefined
  >(undefined);
  // The settings index takes the project that its query keeps, and resolves the
  // reader's own one without it. The reader's own panes draw nothing of a
  // project, so only their hand-over to the dialog reads the kept one. Every
  // other route already carries the scope it manages.
  const kept = addressedProject(search);
  const unscoped =
    workspaceId === undefined &&
    (requested === "sections" || (!compact && namesNoScope(requested)));
  const scope = useSettingsScope({
    workspaceId,
    projectId: projectId ?? (unscoped ? kept : undefined),
    workspaceSlug,
    projectSlug,
    resolveProject: requested === "sections",
    enabled: state.status === "signed-in",
  });
  const reloadScope = scope.reload;

  useEffect(() => {
    if (state.status !== "signed-out") return;
    replaceAddress(router, signInHref(pathname + search));
  }, [pathname, router, search, state.status]);

  const visit = useBillingVisit({
    requested,
    workspaceSlug,
    scope: scope.state,
    pathname,
    search,
    userId: state.status === "signed-in" ? state.session.user.id : undefined,
  });
  const handOver = useLayerAddress({
    compact,
    requested,
    namesWorkspace: Boolean(workspaceSlug ?? workspaceId ?? projectId),
    scope: scope.state,
    signedIn: state.status === "signed-in",
    pathname,
    search,
    visit,
  });

  const exits = useLayerExits(compact, drafts);
  const { confirming } = exits;
  const replaceRoute = useCallback(
    (href: string) => {
      router.replace(href);
      reloadScope();
    },
    [reloadScope, router],
  );

  if (state.status === "signed-out") return null;
  const session = state.status === "signed-in" ? state.session : undefined;
  const discard = confirming && (
    <DiscardConfirmation
      onDiscard={() => exits.leave(confirming)}
      onCancel={exits.stay}
    />
  );
  const failure = routeFailure(sessionRead, scope, handOver.failure);
  if (!compact) {
    const closeWait = () => {
      const account = session?.user.id;
      endLandingReturn(search, account, scopeWorkspaceId(scope.state));
      handOver.leave();
      if (!visit.goBack()) router.replace(dashboardPath);
    };
    // The page that the visit's undo leads to takes the pane in its dialog, as
    // the dialog's own rail switches panes there.
    const goToWaitPane = (target: SurfaceId, address: string) => {
      handOver.leave();
      if (!visit.undo(() => openOverLanded(target)))
        replaceAddress(router, address);
    };
    // Until the route has handed over to the dialog, it draws that dialog's
    // wait, whose rail leads to each pane's own route.
    return (
      <SettingsRouteWait
        pane={requested}
        session={session}
        slugs={{ workspaceSlug, projectSlug }}
        search={search}
        scope={scope.state}
        failure={failure}
        onPane={goToWaitPane}
        onClose={() => exits.ask({ kind: "do", go: closeWait })}
        discard={discard}
      />
    );
  }
  // While the session and then the scope load, the layer draws the requested
  // pane's wait. Its bar goes back to the index until both reads say that the
  // reader may have Billing's own way back.
  const scoped = scope.state.status === "ready" ? scope.state.value : undefined;
  const available = scoped
    ? availablePanes({
        workspace: Boolean(scoped.workspace),
        project: Boolean(scoped.project),
        role: scoped.workspace?.role,
      })
    : scopePanes(
        requested === "sections" ||
          Boolean(projectId || (workspaceSlug && projectSlug)),
      );
  const pane =
    requested === "sections" ? "sections" : resolvePane(requested, available);
  const nestedView = scoped && paneView?.pane === pane ? paneView : undefined;
  const slugs = scopeSlugs(scoped);
  // The index lists the same project after a step to a pane and back.
  const listed =
    (projectSlug === undefined ? undefined : scoped?.project?.id) ?? kept;
  const href = (target: SurfaceId) => layerRoute(target, slugs, listed);
  // Each pane is its own screen here, so reaching one is a step the reader can
  // take back to the index they came from. A pane the scope gives no address
  // is not one to reach.
  const goToPane = (target: SurfaceId) => {
    const address = href(target);
    if (address === undefined) return;
    setPaneView(undefined);
    router.push(address);
  };
  // A nested view's way back is its pane, which this route draws. Billing
  // goes back to the page that its visit came from, when it came from one.
  const page = pane === "billing" ? visit.page : undefined;
  const back = nestedView
    ? {
        label: paneTitle(pane),
        href: href(pane) ?? pathname,
        onPress: () => setPaneView(undefined),
      }
    : pane === "sections"
      ? { label: "Close", href: dashboardPath }
      : page?.title !== undefined
        ? {
            label: page.title,
            href: page.page,
            onPress: () => exits.ask({ kind: "do", go: visit.goBack }),
          }
        : { label: "Settings", href: href("sections") ?? "/settings" };
  return (
    <SettingsLayer
      pane={pane}
      title={nestedView?.title ?? paneTitle(pane)}
      back={{
        ...back,
        onPress: back.onPress ?? (() => exits.guard(back.href)),
      }}
    >
      {failure ? (
        <PaneError
          title="Settings couldn’t load"
          error={failure.error}
          onRetry={failure.retry}
        />
      ) : session === undefined || scope.state.status !== "ready" ? (
        <ScopeWait pane={pane} panes={available} session={session} />
      ) : (
        <SettingsProvider
          value={{
            session,
            workspaces: scope.state.value.workspaces,
            workspace: scope.state.value.workspace,
            project: scope.state.value.project,
            paneView: nestedView,
            reload: reloadScope,
            replaceRoute,
            openPaneView: setPaneView,
            closePaneView: () => setPaneView(undefined),
            close: exits.close,
            leaveTo: exits.leaveTo,
            leaveBy: exits.leaveBy,
            leaveConfirmed: exits.leaveConfirmed,
            href,
            goToPane,
            checkout: {
              visit: () => ({
                userId: session.user.id,
                page: visit.page,
              }),
              // The layer's return ends when it returns to the page.
              landingCleared: () => undefined,
            },
          }}
        >
          {discard}
          {projectSlug !== undefined && scope.state.value.project && (
            <PresenceWithoutPlace
              session={session}
              project={scope.state.value.project}
            />
          )}
          <PaneView pane={pane} />
        </SettingsProvider>
      )}
    </SettingsLayer>
  );
}
