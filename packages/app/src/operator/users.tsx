import type { OperatorUser } from "../api/types";
import { listOperatorUsers } from "../data/operator";
import { operatorUserPath } from "../navigation/paths";

import { counted, instantDay, calendarDay, notRecorded } from "./format";
import { ListPane, ListWait } from "./list";
import type { ListCopy } from "./list";
import type { RecordRow } from "./parts";
import { OperatorRoute } from "./route";

/** What the users list says. */
const users: ListCopy = {
  part: "users",
  screen: "operator-users",
  title: "Users",
  search: { label: "Search by email", name: "operator-user-email" },
  noMatch: "No matching users",
  none: "No users yet.",
  loading: "Loading users",
  failed: "Users couldn’t load",
};

/**
 * One account as its row reads: the address, then its GitHub login, its
 * workspaces and the day it joined, and the day it was last active at the
 * row's end, or Not recorded where Mokly has no such day.
 */
export function userRow(user: OperatorUser): RecordRow {
  return {
    id: user.id,
    title: user.email,
    detail: [
      ...(user.githubLogin === null ? [] : [user.githubLogin]),
      counted(user.workspaceCount, "workspace"),
      "Joined " + instantDay(user.createdAt),
    ].join(" · "),
    meta:
      "Active: " +
      (user.lastActiveOn === null
        ? notRecorded
        : calendarDay(user.lastActiveOn)),
    href: operatorUserPath(user.id),
  };
}

/** Every account, newest first, with a search by email. */
export function OperatorUsersScreen() {
  return (
    <OperatorRoute waiting={<ListWait copy={users} />}>
      {() => <ListPane copy={users} read={listOperatorUsers} row={userRow} />}
    </OperatorRoute>
  );
}
