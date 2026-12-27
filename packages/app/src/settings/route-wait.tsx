import { useRef } from "react";
import type { ReactNode } from "react";

import type { Session } from "../api/types";
import { PaneError } from "../components/resource-state";
import type { Resource } from "../data/use-resource";
import { ViewerMain } from "../screens/viewer/body";
import { ViewerStage } from "../viewer/placeholder";

import { availablePanes, paneTitle } from "./panes";
import type { SurfaceId } from "./panes";
import type { RouteFailure } from "./route-failure";
import { paneRoute } from "./routes";
import type { SettingsScopeSlugs } from "./routes";
import { scopeSlugs } from "./scope";
import type { SettingsScope } from "./scope";
import { ScopeWait, scopePanes } from "./scope-wait";
import { SettingsDialog } from "./surface";

/**
 * A durable settings route on a wide surface, until it hands over to the
 * dialog over the page that the reader belongs on: that dialog's own wait for
 * the pane the route names, over the stage placeholder that stands for the
 * page. The route reads the session, the scope and then the page to hand over
 * to, so the reader sees this for all three, also on a return from Stripe's
 * Checkout or Customer Portal.
 *
 * The hand-over most often lands on a project's viewer, so the rail draws the
 * panes that an owner has there, the project's included, as the dialog's own
 * wait then does. Each leads to its own route by the slugs that the address
 * names, then by the scope's once it is read, and keeps the route's full
 * query. `onPane` takes a press with it. A pane whose required slug is still
 * unknown has no address, and its entry waits disabled. `failure`, a failed
 * read of any of the three, says so in the dialog with its retry. `session` is
 * nothing while the session read runs or after it failed. `discard` is the
 * unsaved-work question, while it is asked.
 */
export function SettingsRouteWait({
  pane,
  session,
  slugs,
  search,
  scope,
  failure,
  onPane,
  onClose,
  discard,
}: {
  pane: SurfaceId;
  session: Session | undefined;
  slugs: SettingsScopeSlugs;
  search: string;
  scope: Resource<SettingsScope>;
  failure: RouteFailure | undefined;
  onPane: (pane: SurfaceId, href: string) => void;
  onClose: () => void;
  discard: ReactNode;
}) {
  const activeRef = useRef<HTMLAnchorElement | null>(null);
  const available = failure
    ? availablePanes({ workspace: false, project: false, role: undefined })
    : scopePanes(true);
  const shown = failure ? "sections" : pane;
  const read = scopeSlugs(scope.status === "ready" ? scope.value : undefined);
  const href = (target: SurfaceId) => {
    const address = paneRoute(target, {
      workspaceSlug: slugs.workspaceSlug ?? read.workspaceSlug,
      projectSlug: slugs.projectSlug ?? read.projectSlug,
    });
    return address === undefined ? undefined : address + search;
  };
  // The drawn pane's own entry is where the reader already is, so pressing it
  // changes nothing.
  const goToPane = (target: SurfaceId) => {
    const address = target === shown ? undefined : href(target);
    if (address !== undefined) onPane(target, address);
  };
  return (
    <div className="folio-root fo-viewer-screen">
      <ViewerMain beneath>
        <ViewerStage />
      </ViewerMain>
      <SettingsDialog
        pane={shown}
        title={paneTitle(shown)}
        available={available}
        href={href}
        goToPane={goToPane}
        onClose={onClose}
        activeRef={activeRef}
      >
        {discard}
        {failure ? (
          <PaneError
            title="Settings couldn’t load"
            error={failure.error}
            onRetry={failure.retry}
          />
        ) : (
          <ScopeWait pane={pane} panes={available} session={session} />
        )}
      </SettingsDialog>
    </div>
  );
}
