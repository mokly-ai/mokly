import type { Viewport } from "@mokly/mokly";

import {
  notRecorded,
  operatorUsers,
  unmatchedUserSearch,
} from "../../../fixtures/operator-records";
import type { OperatorUserRow } from "../../../fixtures/operator-records";
import { RecordCell, RecordMark, RelativeDay } from "../dashboard/record-cells";

import type { ListCopy } from "./list-pane";
import { ListPane } from "./list-pane";

/** The catalogue entry of the user detail, which every row opens. */
export const userDetailPath = "product/operator/users/detail";

/** The users table's columns. */
const columns = [
  { key: "user", label: "User" },
  { key: "workspaces", label: "Workspaces", numeric: true },
  { key: "joined", label: "Joined" },
  { key: "active", label: "Last active" },
] as const;

/**
 * One account as its row reads: its initials, its address in semibold over
 * its GitHub login, its workspaces, the day it joined, and when it was last
 * active as a relative time with the exact day as its tooltip.
 */
function userRow(user: OperatorUserRow) {
  return {
    id: user.id,
    to: userDetailPath,
    cells: {
      user: (
        <RecordCell
          mark={
            <RecordMark
              kind="person"
              text={user.email}
              size={32}
              instance={"operator-user-" + user.id}
            />
          }
          title={user.email}
          {...(user.github === undefined
            ? {}
            : { detail: user.github, mono: true })}
        />
      ),
      workspaces: String(user.workspaces),
      joined: user.joined,
      active:
        user.active === undefined ? (
          <RelativeDay text={notRecorded} />
        ) : (
          <RelativeDay text={user.active.ago} date={user.active.date} />
        ),
    },
  };
}

const users: ListCopy = {
  pane: "users",
  title: "Users",
  search: { label: "Search by email", name: "operator-user-email" },
  unmatched: unmatchedUserSearch,
  noMatch: "No matching users",
  none: "No users yet.",
  loading: "Loading users",
  failed: "Users couldn’t load",
  layout: "users",
  columns,
  rows: operatorUsers.map(userRow),
};

export function OperatorUsersScreen({ viewport }: { viewport: Viewport }) {
  return <ListPane copy={users} viewport={viewport} state="default" />;
}

/** A search for an address no account has. */
export function OperatorUsersEmptyScreen({ viewport }: { viewport: Viewport }) {
  return <ListPane copy={users} viewport={viewport} state="empty" />;
}

export function OperatorUsersLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ListPane copy={users} viewport={viewport} state="loading" />;
}

export function OperatorUsersErrorScreen({ viewport }: { viewport: Viewport }) {
  return <ListPane copy={users} viewport={viewport} state="error" />;
}

/** A fresh environment: the list holds no record and no search is given. */
export function OperatorUsersNoneScreen({ viewport }: { viewport: Viewport }) {
  return <ListPane copy={users} viewport={viewport} state="none" />;
}
