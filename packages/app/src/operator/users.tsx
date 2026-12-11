import type { OperatorUser } from "../api/types";
import { formatCount } from "../components/charts/format";
import type { ListRow } from "../components/dashboard/list-table";
import {
  RecordCell,
  RecordMark,
  RelativeDay,
} from "../components/dashboard/record-cells";
import { listOperatorUsers } from "../data/operator";
import { operatorUserPath } from "../navigation/paths";

import {
  calendarDay,
  instantDay,
  notRecorded,
  relativeDay,
  utcToday,
} from "./format";
import { ListPane, ListWait } from "./list";
import type { ListCopy } from "./list";
import { OperatorRoute } from "./route";

/** What the users list says, and its table's columns. */
const users: ListCopy = {
  part: "users",
  screen: "operator-users",
  title: "Users",
  search: { label: "Search by email", name: "operator-user-email" },
  noMatch: "No matching users",
  none: "No users yet.",
  loading: "Loading users",
  failed: "Users couldn’t load",
  layout: "users",
  columns: [
    { key: "user", label: "User" },
    { key: "workspaces", label: "Workspaces", numeric: true },
    { key: "joined", label: "Joined" },
    { key: "active", label: "Last active" },
  ],
};

/**
 * When an account was last active, as a relative day from the stored UTC
 * day with the exact date as its tooltip, or Not recorded where Mokly has no
 * such day.
 */
export function LastActive({
  date,
  today,
}: {
  date: string | null;
  today: string;
}) {
  return date === null ? (
    <RelativeDay text={notRecorded} />
  ) : (
    <RelativeDay
      text={relativeDay(date, today)}
      date={calendarDay(date, true)}
    />
  );
}

/**
 * One account as its row reads: its initials, its address in semibold over
 * its GitHub login, its workspaces, the day it joined, and when it was last
 * active. The row opens the account.
 */
export function userRow(user: OperatorUser, today: string): ListRow {
  return {
    id: user.id,
    href: operatorUserPath(user.id),
    cells: {
      user: (
        <RecordCell
          mark={<RecordMark kind="person" text={user.email} size={32} />}
          title={user.email}
          {...(user.githubLogin === null
            ? {}
            : { detail: user.githubLogin, mono: true })}
        />
      ),
      workspaces: formatCount(user.workspaceCount),
      joined: instantDay(user.createdAt),
      active: <LastActive date={user.lastActiveOn} today={today} />,
    },
  };
}

/** Every account, newest first, with a search by email. */
export function OperatorUsersScreen() {
  const today = utcToday();
  return (
    <OperatorRoute waiting={<ListWait copy={users} />}>
      {() => (
        <ListPane
          copy={users}
          read={listOperatorUsers}
          row={(user) => userRow(user, today)}
        />
      )}
    </OperatorRoute>
  );
}
