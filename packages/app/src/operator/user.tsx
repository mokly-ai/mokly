import { planLabel, roleLabel } from "../api/labels";
import type { OperatorUserDetail } from "../api/types";
import { Action } from "../components/action";
import { ErrorDetails } from "../components/error-details";
import { Pending, Section, StateMessage } from "../components/page-parts";
import { PaneError } from "../components/resource-state";
import { readOperatorUser } from "../data/operator";
import { useResource } from "../data/use-resource";
import type { Resource } from "../data/use-resource";
import { operatorPath, operatorWorkspacePath } from "../navigation/paths";

import { calendarDay, count, instantDay, notRecorded } from "./format";
import { Counts, NoneYet, RecordList } from "./parts";
import type { CountRow, RecordRow } from "./parts";
import { OperatorRoute, unknownRecord } from "./route";
import { OperatorSurface } from "./surface";

/** A workspace as a membership or a grant names it, leading to it. */
function workspaceRow(
  id: string,
  title: string,
  workspace: OperatorUserDetail["workspaces"][number]["workspace"],
  role: string,
): RecordRow {
  return {
    id,
    title,
    detail: workspace.slug + " · " + planLabel(workspace.plan),
    meta: roleLabel(role),
    href: operatorWorkspacePath(workspace.id),
  };
}

/**
 * The facts of one account under its address: the GitHub login when it has
 * one, the day it joined, the day it was last active and its sessions. While
 * the account is read, the facts take the form of an account with a login.
 */
function accountFacts(user: OperatorUserDetail | undefined): CountRow[] {
  if (user === undefined)
    return [
      ["GitHub", ""],
      ["Joined", ""],
      ["Last active", ""],
      ["Active sessions", ""],
    ];
  return [
    ...(user.githubLogin === null
      ? []
      : [["GitHub", user.githubLogin] as const]),
    ["Joined", instantDay(user.createdAt)],
    [
      "Last active",
      user.lastActiveOn === null
        ? notRecorded
        : calendarDay(user.lastActiveOn, true),
    ],
    ["Active sessions", count(user.activeSessions)],
  ];
}

/**
 * One account: its address as the first heading over its facts, then the
 * workspaces it belongs to and the project grants it holds, each with its
 * role, each row opening that workspace. While the account is read, the
 * address waits as a bar, the facts keep their labels, and each list draws
 * one placeholder row.
 */
function UserRecord({ user }: { user: OperatorUserDetail | undefined }) {
  const waiting = user === undefined;
  return (
    <div className="fo-stack">
      <Section title={user?.email ?? { bar: "8em" }}>
        <Counts rows={accountFacts(user)} waiting={waiting} />
      </Section>
      <Section title="Workspaces">
        {user?.workspaces.length === 0 ? (
          <NoneYet>No workspaces yet.</NoneYet>
        ) : (
          <RecordList
            label="Workspaces"
            rows={(user?.workspaces ?? []).map((membership) =>
              workspaceRow(
                membership.workspace.id,
                membership.workspace.name,
                membership.workspace,
                membership.role,
              ),
            )}
            waiting={waiting}
          />
        )}
      </Section>
      <Section title="Project grants">
        {user?.grants.length === 0 ? (
          <NoneYet>No project grants.</NoneYet>
        ) : (
          <RecordList
            label="Project grants"
            rows={(user?.grants ?? []).map((grant) =>
              workspaceRow(
                grant.id,
                grant.workspace.name + " / " + grant.projectName,
                grant.workspace,
                grant.role,
              ),
            )}
            waiting={waiting}
          />
        )}
      </Section>
    </div>
  );
}

/** One account in its frame, in the state its read is in. */
function UserPane({
  user,
  onRetry,
}: {
  user: Resource<OperatorUserDetail>;
  onRetry: () => void;
}) {
  return (
    <OperatorSurface
      part="users"
      screen="operator-user"
      title="User"
      back={{ href: operatorPath("users"), label: "Users" }}
    >
      {user.status === "loading" ? (
        <Pending label="Loading this user" labelMode="screen-reader-only">
          <UserRecord user={undefined} />
        </Pending>
      ) : user.status === "error" && unknownRecord(user.error) ? (
        <StateMessage
          title="This user is unavailable"
          error
          details={<ErrorDetails reference={user.error.requestId} />}
          action={
            <Action
              label="Back to users"
              href={operatorPath("users")}
              tone="primary"
              size="md"
            />
          }
        />
      ) : user.status === "error" ? (
        <PaneError
          title="This user couldn’t load"
          error={user.error}
          onRetry={onRetry}
        />
      ) : (
        <UserRecord user={user.value} />
      )}
    </OperatorSurface>
  );
}

function UserRead({ userId }: { userId: string }) {
  const user = useResource(
    () => readOperatorUser(userId),
    "operator-user\n" + userId,
  );
  return <UserPane user={user.state} onRetry={user.reload} />;
}

/** `/admin/users/:userId`: one account, by its ID. */
export function OperatorUserScreen({ userId }: { userId: string }) {
  return (
    <OperatorRoute
      waiting={<UserPane user={{ status: "loading" }} onRetry={() => {}} />}
    >
      {() => <UserRead userId={userId} />}
    </OperatorRoute>
  );
}
