import { agentBranches } from "../../../fixtures/agent-session";
import { localCopy } from "../../../fixtures/local-mode";
import { failureReference } from "../../../fixtures/product-states";
import {
  branches,
  listBranches,
  pullRequests,
} from "../../../fixtures/publications";
import { Action, StateMessage } from "../page-parts";

import { localPath } from "./local-viewer";
import { RefGroup } from "./rows";

// status: "ahead" (local mode)

/** The switcher's drawing in local mode. */
export const switcherPath = localPath + "/switcher";

/** What the switcher can read of the matched project's branches. */
export type CloudRows =
  "listed" | "signed-out" | "offline" | "failed" | "no-project";

/** The matched project's published branches and pull requests. */
export function CloudGroups() {
  return (
    <>
      <RefGroup
        kind="branch"
        label="Branches"
        refs={listBranches([...branches, ...agentBranches])}
        destination="app/viewer/branch/mac-app"
        unpublished="app/viewer/branch/live/starting"
        agent="app/viewer/branch/agent"
      />
      <RefGroup
        kind="pullRequest"
        label="Pull requests"
        refs={pullRequests}
        destination="app/viewer/pull-request"
        unpublished="app/viewer/pull-request/live/starting"
      />
    </>
  );
}

/** The create-project step, which Create project opens. */
const createProjectPath = "app/account/choose-repository";

/**
 * The cloud switcher's failure, as the cloud switcher draws it when its read
 * of the branches fails: the title, the request reference and Try again,
 * which reads the session and the project match again.
 */
function CloudFailure() {
  return (
    <StateMessage
      title={localCopy.switcher.failed}
      error
      reference={failureReference}
      action={
        <Action
          instance="local-switcher-failed-retry"
          label={localCopy.host.retry}
          to={switcherPath}
          tone="primary"
          size="md"
          icon="retry"
        />
      }
    />
  );
}

/**
 * In place of the published branches: Sign in while the app is signed out,
 * Create project while the checkout matches no project, the offline line
 * with Try again while the read cannot reach Mokly, and the cloud switcher's
 * failure while Mokly answers the read with a failure.
 */
export function CloudMessage({ rows }: { rows: Exclude<CloudRows, "listed"> }) {
  if (rows === "failed") return <CloudFailure />;
  if (rows === "no-project")
    return (
      <StateMessage
        icon="project"
        action={
          <Action
            instance="local-switcher-create-project"
            label={localCopy.switcher.createProject}
            to={createProjectPath}
            tone="secondary"
            size="md"
            icon="start"
          />
        }
      >
        {localCopy.switcher.noProject}
      </StateMessage>
    );
  if (rows === "signed-out")
    return (
      <StateMessage
        icon="branch"
        action={
          <Action
            instance="local-switcher-sign-in"
            label={localCopy.signIn}
            to="app/account/sign-in/mac-app"
            tone="secondary"
            size="md"
            icon="external"
          />
        }
      >
        {localCopy.switcher.signedOut}
      </StateMessage>
    );
  return (
    <StateMessage
      title={localCopy.switcher.offline}
      error
      action={
        <Action
          instance="local-switcher-retry"
          label={localCopy.host.retry}
          to={switcherPath}
          tone="secondary"
          size="md"
          icon="retry"
        />
      }
    />
  );
}
