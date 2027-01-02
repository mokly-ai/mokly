import type { ReactNode } from "react";

import { useOpening } from "../../data/optional-configuration";
import { parseInstallationId } from "../../navigation/installation-id";
import { RequireSession } from "../../session/guard";
import { ConnectScreen, ConnectWait } from "../account/connect-screen";
import { InstallScreen, InstallWait } from "../account/install-screen";

import { WorkspaceRoute } from "./workspace-route";

/**
 * A step once the page's configuration answer settled, and its wait before
 * that. The answer says whether App installation opens soon, so the step's
 * control does not move when the answer comes.
 */
function OnceAnswered({
  waiting,
  children,
}: {
  waiting: ReactNode;
  children: ReactNode;
}) {
  return useOpening("github") === "waiting" ? waiting : children;
}

/**
 * The install step. An address that names an installation is the connect
 * situation, which needs a signed-in reader but no workspace yet: choosing
 * one is what it asks. Every other address is resolved against the workspace
 * it installs for. An `installationId` that is not an id names nothing, so it
 * is read as absent. Each read that the route waits for draws its screen's own
 * wait.
 */
export function InstallRoute({
  workspaceId,
  installationId,
}: {
  workspaceId?: string;
  installationId?: string;
}) {
  const candidate = parseInstallationId(installationId);
  if (candidate !== undefined) {
    return (
      <RequireSession waiting={<ConnectWait identity={{ kind: "waiting" }} />}>
        {({ user }) => (
          <OnceAnswered
            waiting={<ConnectWait identity={{ kind: "signed-in", user }} />}
          >
            <ConnectScreen
              user={user}
              installationId={candidate}
              workspaceId={workspaceId}
            />
          </OnceAnswered>
        )}
      </RequireSession>
    );
  }
  return (
    <WorkspaceRoute
      workspaceId={workspaceId}
      title="Install the Mokly app"
      waiting={(identity) => <InstallWait identity={identity} />}
    >
      {({ session: { user }, workspace }) => (
        <OnceAnswered
          waiting={<InstallWait identity={{ kind: "signed-in", user }} />}
        >
          <InstallScreen user={user} workspace={workspace} />
        </OnceAnswered>
      )}
    </WorkspaceRoute>
  );
}
