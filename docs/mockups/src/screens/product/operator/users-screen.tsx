import type { Viewport } from "@mokly/mokly";

import {
  notRecorded,
  operatorUsers,
  unmatchedUserSearch,
} from "../../../fixtures/operator-records";
import type { OperatorUserRow } from "../../../fixtures/operator-records";

import type { ListCopy } from "./list-pane";
import { ListPane } from "./list-pane";

/** The catalogue entry of the user detail, which every row opens. */
export const userDetailPath = "product/operator/users/detail";

/** How many workspaces an account belongs to, as a row says it. */
function workspaceCount(count: number): string {
  return count + (count === 1 ? " workspace" : " workspaces");
}

/**
 * One account as its row reads: the address, then its GitHub login, its
 * workspaces and the day it joined, and the day it was last active at the
 * row's end, or Not recorded where Mokly has no such day.
 */
function userRow(user: OperatorUserRow) {
  return {
    id: user.id,
    title: user.email,
    detail: [
      ...(user.github === undefined ? [] : [user.github]),
      workspaceCount(user.workspaces),
      "Joined " + user.joined,
    ].join(" · "),
    meta: "Active: " + (user.active ?? notRecorded),
    to: userDetailPath,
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
