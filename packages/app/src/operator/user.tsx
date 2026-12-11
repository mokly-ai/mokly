import type { ReactNode } from "react";

import { planLabel, roleLabel } from "../api/labels";
import type { OperatorUserDetail } from "../api/types";
import { Action } from "../components/action";
import { formatCount } from "../components/charts/format";
import { CardNote, DataCard, StatStrip } from "../components/dashboard/card";
import {
  DetailHeader,
  MarkPlaceholder,
  largeMark,
} from "../components/dashboard/detail-header";
import { ListTable } from "../components/dashboard/list-table";
import type { ListRow } from "../components/dashboard/list-table";
import {
  PlanBadge,
  RecordCell,
  RecordMark,
} from "../components/dashboard/record-cells";
import { ErrorDetails } from "../components/error-details";
import { Pending, StateMessage } from "../components/page-parts";
import { TextBar } from "../components/placeholders";
import { PaneError } from "../components/resource-state";
import { readOperatorUser } from "../data/operator";
import { useResource } from "../data/use-resource";
import type { Resource } from "../data/use-resource";
import { useCompact } from "../layout/viewport";
import { operatorPath, operatorWorkspacePath } from "../navigation/paths";

import { calendarDay, instantDay, notRecorded } from "./format";
import { OperatorRoute, unknownRecord } from "./route";
import { OperatorSurface } from "./surface";

/** The columns of a user's workspaces and project grants. */
const columns = [
  { key: "workspace", label: "Workspace" },
  { key: "plan", label: "Plan" },
  { key: "role", label: "Role" },
] as const;

type WorkspaceRef = OperatorUserDetail["workspaces"][number]["workspace"];

/** A workspace or a grant as its row reads, leading to that workspace. */
function placeRow(
  id: string,
  title: string,
  workspace: WorkspaceRef,
  role: string,
): ListRow {
  return {
    id,
    href: operatorWorkspacePath(workspace.id),
    cells: {
      workspace: (
        <RecordCell
          mark={<RecordMark kind="workspace" text={title} size={28} />}
          title={title}
          detail={workspace.slug}
          mono
        />
      ),
      plan: <PlanBadge plan={planLabel(workspace.plan)} />,
      role: roleLabel(role),
    },
  };
}

/** One list of the account's places, or the line that says it has none. */
function Places({
  title,
  none,
  rows,
}: {
  title: string;
  none: string;
  /** The rows, or nothing while the account is read. */
  rows: readonly ListRow[] | undefined;
}) {
  return (
    <DataCard title={title} flush>
      {rows !== undefined && rows.length === 0 ? (
        <CardNote>{none}</CardNote>
      ) : (
        <ListTable
          label={title}
          layout="memberships"
          columns={columns}
          rows={rows ?? []}
          waiting={rows === undefined}
        />
      )}
    </DataCard>
  );
}

/**
 * One account, as the catalogue's `user-detail-screen.tsx` draws it: its
 * initials, its address as the page's heading over its GitHub login, its key
 * facts, then the workspaces it belongs to and the project grants it holds,
 * each row opening that workspace. While the account is read, `name` holds a
 * bar and the read's name for screen readers.
 */
function UserRecord({
  user,
  name,
}: {
  user: OperatorUserDetail | undefined;
  name?: ReactNode;
}) {
  const compact = useCompact();
  const waiting = user === undefined;
  return (
    <>
      <DetailHeader
        {...(compact
          ? {}
          : { crumb: { href: operatorPath("users"), label: "Users" } })}
        mark={
          user === undefined ? (
            <MarkPlaceholder kind="person" />
          ) : (
            <RecordMark kind="person" text={user.email} size={largeMark} />
          )
        }
        name={name ?? user?.email}
        {...(user === undefined
          ? { detail: <TextBar width="7em" /> }
          : user.githubLogin === null
            ? {}
            : { detail: <span className="fo-mono">{user.githubLogin}</span> })}
      />
      <StatStrip
        label="Account"
        waiting={waiting}
        stats={[
          ["Joined", user === undefined ? "" : instantDay(user.createdAt)],
          [
            "Last active",
            user?.lastActiveOn == null
              ? notRecorded
              : calendarDay(user.lastActiveOn, true),
          ],
          ["Active sessions", formatCount(user?.activeSessions ?? 0)],
          ["Workspaces", formatCount(user?.workspaces.length ?? 0)],
          ["Project grants", formatCount(user?.grants.length ?? 0)],
        ]}
      />
      <div className="fo-detail-pair">
        <Places
          title="Workspaces"
          none="No workspaces yet."
          rows={user?.workspaces.map((membership) =>
            placeRow(
              membership.workspace.id,
              membership.workspace.name,
              membership.workspace,
              membership.role,
            ),
          )}
        />
        <Places
          title="Project grants"
          none="No project grants."
          rows={user?.grants.map((grant) =>
            placeRow(
              grant.id,
              grant.workspace.name + " / " + grant.projectName,
              grant.workspace,
              grant.role,
            ),
          )}
        />
      </div>
    </>
  );
}

/** One account in its page, in the state its read is in. */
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
      {...(user.status === "error" ? { title: "User" } : {})}
      documentTitle="User"
      back={{ href: operatorPath("users"), label: "Users" }}
    >
      {user.status === "loading" ? (
        <Pending label="Loading this user" labelMode="screen-reader-only">
          {(name) => (
            <UserRecord
              user={undefined}
              name={
                <>
                  <TextBar width="9em" />
                  {name}
                </>
              }
            />
          )}
        </Pending>
      ) : user.status === "error" ? (
        unknownRecord(user.error) ? (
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
        ) : (
          <PaneError
            title="This user couldn’t load"
            error={user.error}
            onRetry={onRetry}
          />
        )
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
