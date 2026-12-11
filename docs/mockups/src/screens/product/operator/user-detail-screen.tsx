import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import {
  operatorNewUser,
  operatorUser,
} from "../../../fixtures/operator-records";
import type { OperatorMembership } from "../../../fixtures/operator-records";
import type { ScreenState } from "../../../fixtures/product-states";
import { stateScreenPath } from "../../../fixtures/product-states";
import { DataCard, CardNote } from "../dashboard/card";
import { DetailHeader } from "../dashboard/detail-header";
import { ListTable } from "../dashboard/list-table";
import { RecordCell, RecordMark } from "../dashboard/record-cells";
import { StatStrip } from "../dashboard/stat-strip";
import { Pending } from "../page-parts";
import { TextBar } from "../placeholders";

import { PlanBadge } from "./record-badges";
import { MarkPlaceholder, largeMark } from "./record-placeholders";
import { ReadFailed, RecordUnavailable } from "./record-states";
import { OperatorSurface, operatorPath } from "./surface";
import { userDetailPath } from "./users-screen";
import { workspaceDetailPath } from "./workspaces-screen";

/** The columns of a user's workspaces and project grants. */
const columns = [
  { key: "workspace", label: "Workspace" },
  { key: "plan", label: "Plan" },
  { key: "role", label: "Role" },
] as const;

/** A workspace or a grant as its row reads, leading to that workspace. */
function membershipRow(membership: OperatorMembership) {
  return {
    id: membership.id,
    to: workspaceDetailPath,
    cells: {
      workspace: (
        <RecordCell
          mark={
            <RecordMark
              kind="workspace"
              text={membership.name}
              size={28}
              instance={"operator-membership-" + membership.id}
            />
          }
          title={membership.name}
          detail={membership.slug}
          mono
        />
      ),
      plan: (
        <PlanBadge
          plan={membership.plan}
          instance={"operator-membership-plan-" + membership.id}
        />
      ),
      role: membership.role,
    },
  };
}

/** One list of the account's places, or the line that says it has none. */
function Places({
  title,
  none,
  rows,
  state,
}: {
  title: string;
  none: string;
  rows: readonly OperatorMembership[];
  state: ScreenState;
}) {
  return (
    <DataCard title={title} flush>
      {state === "empty" ? (
        <CardNote>{none}</CardNote>
      ) : (
        <ListTable
          label={title}
          layout="memberships"
          columns={columns}
          rows={rows.map(membershipRow)}
          waiting={state === "loading"}
        />
      )}
    </DataCard>
  );
}

/**
 * One account: its initials, its address as the page's heading over its
 * GitHub login, its key facts, then the workspaces it belongs to and the
 * project grants it holds, each row opening that workspace. While the account
 * is read, the address is a bar that holds the read's name for screen
 * readers, each fact's value is a bar, and each list draws one row.
 */
function UserRecord({
  state,
  viewport,
  name,
}: {
  state: ScreenState;
  viewport: Viewport;
  name?: ReactNode;
}) {
  const waiting = state === "loading";
  const user = state === "empty" ? operatorNewUser : operatorUser;
  const counts =
    state === "empty"
      ? { workspaces: "0", grants: "0" }
      : {
          workspaces: String(operatorUser.workspaces.length),
          grants: String(operatorUser.grants.length),
        };
  return (
    <>
      <DetailHeader
        {...(viewport === "desktop"
          ? { crumb: { to: operatorPath("users"), label: "Users" } }
          : {})}
        mark={
          waiting ? (
            <MarkPlaceholder kind="person" />
          ) : (
            <RecordMark
              kind="person"
              text={user.email}
              size={largeMark}
              instance="operator-user-mark"
            />
          )
        }
        name={name ?? user.email}
        {...(waiting
          ? { detail: <TextBar width="7em" /> }
          : "github" in user
            ? { detail: <span className="fo-mono">{user.github}</span> }
            : {})}
      />
      <StatStrip
        label="Account"
        waiting={waiting}
        stats={[
          ["Joined", user.joined],
          ["Last active", user.active],
          ["Active sessions", user.sessions],
          ["Workspaces", counts.workspaces],
          ["Project grants", counts.grants],
        ]}
      />
      <div className="fo-detail-pair">
        <Places
          title="Workspaces"
          none="No workspaces yet."
          rows={operatorUser.workspaces}
          state={state}
        />
        <Places
          title="Project grants"
          none="No project grants."
          rows={operatorUser.grants}
          state={state}
        />
      </div>
    </>
  );
}

/** A detail's states, and the record the API answers not-found for. */
type DetailState = ScreenState | "not-found";

function UserDetailPane({
  viewport,
  state,
}: {
  viewport: Viewport;
  state: DetailState;
}) {
  const back = { to: operatorPath("users"), label: "Users" };
  return (
    <OperatorSurface
      pane="users"
      viewport={viewport}
      {...(state === "error" || state === "not-found" ? { title: "User" } : {})}
      screen={stateScreenPath(userDetailPath, state)}
      back={back}
    >
      {state === "loading" ? (
        <Pending label="Loading this user" labelMode="screen-reader-only">
          {(name) => (
            <UserRecord
              state={state}
              viewport={viewport}
              name={
                <>
                  <TextBar width="9em" />
                  {name}
                </>
              }
            />
          )}
        </Pending>
      ) : state === "not-found" ? (
        <RecordUnavailable
          title="This user is unavailable"
          back={{ to: operatorPath("users"), label: "Back to users" }}
        />
      ) : state === "error" ? (
        <ReadFailed title="This user couldn’t load" retry={userDetailPath} />
      ) : (
        <UserRecord state={state} viewport={viewport} />
      )}
    </OperatorSurface>
  );
}

export function OperatorUserScreen({ viewport }: { viewport: Viewport }) {
  return <UserDetailPane viewport={viewport} state="default" />;
}

/** An account that signed up today and has no workspace or grant yet. */
export function OperatorUserEmptyScreen({ viewport }: { viewport: Viewport }) {
  return <UserDetailPane viewport={viewport} state="empty" />;
}

export function OperatorUserLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <UserDetailPane viewport={viewport} state="loading" />;
}

export function OperatorUserErrorScreen({ viewport }: { viewport: Viewport }) {
  return <UserDetailPane viewport={viewport} state="error" />;
}

/** A user that never existed or was deleted: the API answers not-found. */
export function OperatorUserNotFoundScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <UserDetailPane viewport={viewport} state="not-found" />;
}
