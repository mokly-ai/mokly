import type { Viewport } from "@mokly/mokly";

import {
  operatorNewUser,
  operatorUser,
} from "../../../fixtures/operator-records";
import type { OperatorMembership } from "../../../fixtures/operator-records";
import type { ScreenState } from "../../../fixtures/product-states";
import { stateScreenPath } from "../../../fixtures/product-states";
import { Pending, Section } from "../page-parts";

import { Counts, NoneYet, RecordList } from "./parts";
import { ReadFailed, RecordUnavailable } from "./record-states";
import { OperatorSurface, operatorPath } from "./surface";
import { userDetailPath } from "./users-screen";
import { workspaceDetailPath } from "./workspaces-screen";

/** A workspace or a grant as its row reads, leading to that workspace. */
function membershipRow(membership: OperatorMembership) {
  return {
    id: membership.id,
    title: membership.name,
    detail: membership.slug + " · " + membership.plan,
    meta: membership.role,
    to: workspaceDetailPath,
  };
}

/**
 * The facts of one account under its address: the GitHub login when it has
 * one, the day it joined, the day it was last active and its sessions.
 */
function accountFacts(state: ScreenState) {
  const user = state === "empty" ? operatorNewUser : operatorUser;
  return [
    ...("github" in user ? [["GitHub", user.github] as const] : []),
    ["Joined", user.joined],
    ["Last active", user.active],
    ["Active sessions", user.sessions],
  ] as const;
}

/**
 * One account: its address as the first heading over its facts, then the
 * workspaces it belongs to and the project grants it holds, each with its
 * role, each row opening that workspace. While the account is read, the
 * address waits as a bar, the facts keep their labels, and each list draws
 * one placeholder row.
 */
function UserRecord({ state }: { state: ScreenState }) {
  const waiting = state === "loading";
  const empty = state === "empty";
  const email = empty ? operatorNewUser.email : operatorUser.email;
  return (
    <div className="fo-stack">
      <Section title={waiting ? { bar: "8em" } : email}>
        <Counts rows={accountFacts(state)} waiting={waiting} />
      </Section>
      <Section title="Workspaces">
        {empty ? (
          <NoneYet>No workspaces yet.</NoneYet>
        ) : (
          <RecordList
            label="Workspaces"
            instance="operator-user-workspaces"
            rows={operatorUser.workspaces.map(membershipRow)}
            waiting={waiting}
          />
        )}
      </Section>
      <Section title="Project grants">
        {empty ? (
          <NoneYet>No project grants.</NoneYet>
        ) : (
          <RecordList
            label="Project grants"
            instance="operator-user-grants"
            rows={operatorUser.grants.map(membershipRow)}
            waiting={waiting}
          />
        )}
      </Section>
    </div>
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
  return (
    <OperatorSurface
      pane="users"
      viewport={viewport}
      title="User"
      screen={stateScreenPath(userDetailPath, state)}
      back={{ to: operatorPath("users"), label: "Users" }}
    >
      {state === "loading" ? (
        <Pending label="Loading this user" labelMode="screen-reader-only">
          <UserRecord state={state} />
        </Pending>
      ) : state === "not-found" ? (
        <RecordUnavailable
          title="This user is unavailable"
          back={{ to: operatorPath("users"), label: "Back to users" }}
        />
      ) : state === "error" ? (
        <ReadFailed title="This user couldn’t load" retry={userDetailPath} />
      ) : (
        <UserRecord state={state} />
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
