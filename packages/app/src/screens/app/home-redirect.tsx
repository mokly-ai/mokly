import { readLocalBridge } from "../../local/bridge";
import { dashboardPath } from "../../navigation/paths";
import { RequireSession } from "../../session/guard";

import { DesktopHome } from "./desktop-home";
import { HomeWait, Resolver } from "./home-resolver";
import { WorkspaceRoute } from "./workspace-route";

/**
 * `/dashboard` is a resolver, never a page: it ends at
 * the reader's viewer where they have a project, and in onboarding where they
 * have none. The desktop app's bridge starts it at a checkout first.
 */
export function HomeRedirect() {
  const local = readLocalBridge();
  if (local.status === "available")
    return <DesktopHome bridge={local.bridge} />;
  return (
    <RequireSession
      returnTo={dashboardPath}
      waiting={<HomeWait identity={{ kind: "waiting" }} />}
    >
      {(session) => <Resolver user={session.user} />}
    </RequireSession>
  );
}

/** One workspace slug resolves to its last opened or first project. */
export function WorkspaceHomeRedirect({
  workspaceSlug,
}: {
  workspaceSlug: string;
}) {
  return (
    <WorkspaceRoute
      workspaceSlug={workspaceSlug}
      title="Opening your workspace"
      waiting={(identity) => <HomeWait identity={identity} />}
    >
      {({ session, workspace }) => (
        <Resolver workspace={workspace} user={session.user} />
      )}
    </WorkspaceRoute>
  );
}
