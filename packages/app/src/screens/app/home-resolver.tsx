import { useRouter } from "expo-router";
import { useEffect, useState } from "react";

import { asApiError } from "../../api/errors";
import type { ApiError } from "../../api/errors";
import type { Workspace, User } from "../../api/types";
import { Action } from "../../components/action";
import { ErrorDetails } from "../../components/error-details";
import { StateMessage } from "../../components/page-parts";
import { resolveHome } from "../../navigation/destinations";
import { AccountShell } from "../account/account-shell";
import type { WaitingIdentity } from "../account/account-shell";

import { ResolverWait } from "./resolver-wait";

/** The resolver's wait, for the identity the header draws while it runs. */
export function HomeWait({ identity }: { identity: WaitingIdentity }) {
  return (
    <ResolverWait
      screen="app-home"
      title="Opening your workspace"
      identity={identity}
    />
  );
}

/**
 * Where the reader's access ends. `projects` opens Projects over the
 * reader's project, for the desktop app with nothing to open.
 */
export function Resolver({
  workspace,
  user,
  projects = false,
}: {
  workspace?: Workspace;
  user: User;
  projects?: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<ApiError | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    resolveHome(workspace)
      .then((destination) => {
        if (!live) return;
        const withProjects = projects && destination.project !== undefined;
        router.replace(
          destination.href + (withProjects ? "?panel=projects" : ""),
        );
      })
      .catch((caught: unknown) => {
        if (live) setError(asApiError(caught));
      });
    return () => {
      live = false;
    };
  }, [workspace, router, attempt, projects]);

  if (!error) return <HomeWait identity={{ kind: "signed-in", user }} />;
  return (
    <AccountShell
      screen="app-home"
      title="This couldn’t load"
      identity={{ kind: "signed-in", user }}
    >
      <StateMessage
        title="Try again in a moment"
        error
        details={<ErrorDetails reference={error.requestId} />}
      />
      <div className="fo-account-actions">
        <Action
          label="Try again"
          tone="primary"
          icon="retry"
          block
          onPress={() => {
            setError(undefined);
            setAttempt((count) => count + 1);
          }}
        />
      </div>
    </AccountShell>
  );
}
