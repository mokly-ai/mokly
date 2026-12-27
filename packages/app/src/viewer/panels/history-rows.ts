import type { HistoryEntry } from "../../api/types";
import { rowPublication } from "../../data/history";
import type { HistoryPage } from "../../data/history";
import type { PublicationRef } from "../../data/publications";
import { buildPath, referencePath } from "../../navigation/paths";
import { publishedDay, publishedMoment, shortSha } from "../resolution";

import type { PanelRow } from "./panel-rows";
import type { ListGroup } from "./search-list";

const timeFormat = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
});

/** Where History's rows lead, and which commit the stage shows. */
export interface HistoryPlace {
  workspaceSlug: string;
  projectSlug: string;
  /** The reference whose history this is, which each row opens. */
  publicationRef?: PublicationRef;
  /** The full SHA of the commit on the stage, whose row says Current. */
  shownCommit?: string;
  /** The stored render on the stage, which names one upload of a commit. */
  publicationId?: string;
  /** The one commit that the address names. */
  commit?: string;
  /** Follows a row's or a Build failed's address, in place of the link. */
  onFollow?: (href: string) => void;
}

/** The name of the pinned group, which only assistive technology reads. */
export const pinnedGroupLabel = "Open commit";

/** The local calendar day of a time, as a key that compares days. */
function dayKey(time: Date): string {
  return [time.getFullYear(), time.getMonth(), time.getDate()].join("-");
}

/** The label of a day group in the reader's time zone: Today, Yesterday or the date. */
export function dayLabel(at: string, now: Date): string {
  const time = new Date(at);
  const yesterday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 1,
  );
  if (dayKey(time) === dayKey(now)) return "Today";
  if (dayKey(time) === dayKey(yesterday)) return "Yesterday";
  return publishedDay(at, now);
}

/**
 * The row of the commit on the stage: the row of that upload when the stage
 * names one, else the first row of the commit. Only one row says Current.
 */
function currentRow(
  entries: readonly HistoryEntry[],
  place: HistoryPlace,
): HistoryEntry | undefined {
  const ofCommit = entries.filter((entry) => entry.sha === place.shownCommit);
  return (
    ofCommit.find((entry) => rowPublication(entry) === place.publicationId) ??
    ofCommit[0]
  );
}

/** A row's key, which stays the same across reads of the same list. */
function rowId(entry: HistoryEntry): string {
  return (
    rowPublication(entry) ?? entry.failedBuildId ?? entry.sha + "@" + entry.time
  );
}

/**
 * One row: the commit's title, its author and time, and its short SHA. A row
 * with no title names its time as its title. The commit on the stage says
 * Current, a member's failed build ends with Build failed, a link of its own
 * to the build, and a failed upload ends with Upload failed and opens nothing.
 * Every other row opens the reference at its commit, except the current row
 * once the address names that commit.
 */
function historyRow(
  entry: HistoryEntry,
  place: HistoryPlace,
  current: boolean,
  when: string,
): PanelRow {
  const { workspaceSlug, projectSlug, publicationRef } = place;
  const words =
    entry.title === null
      ? { title: when, detail: entry.author ?? undefined }
      : {
          title: entry.title,
          detail: [entry.author, when].filter(Boolean).join(" · "),
        };
  const opens =
    !entry.uploadFailed &&
    publicationRef !== undefined &&
    !(current && place.commit === entry.sha);
  const follow = (href: string) => ({
    href,
    ...(place.onFollow ? { onFollow: () => place.onFollow?.(href) } : {}),
  });
  const build =
    entry.failedBuildId &&
    buildPath(workspaceSlug, projectSlug, entry.failedBuildId);
  return {
    id: rowId(entry),
    ...words,
    sha: shortSha(entry.sha),
    ...(current
      ? { current: true, mark: "Current" }
      : entry.uploadFailed
        ? { flag: { label: "Upload failed" } }
        : build
          ? { flag: { label: "Build failed", ...follow(build) } }
          : {}),
    ...(opens
      ? follow(
          referencePath(workspaceSlug, projectSlug, publicationRef, entry.sha),
        )
      : {}),
  };
}

/**
 * History's groups: the commit on the stage first, pinned, with its date,
 * when the page does not hold it, then the page's rows by day in the reader's
 * time zone. The groups follow the order of their first rows, and each group
 * keeps its rows in the page's order. The day, not its label, makes the group.
 */
export function historyGroups(
  read: HistoryPage,
  place: HistoryPlace,
  now: Date,
): ListGroup[] {
  const current = currentRow(
    read.pinned ? [read.pinned, ...read.items] : read.items,
    place,
  );
  const groups: ListGroup[] = [];
  if (read.pinned) {
    const { pinned } = read;
    const row = historyRow(
      pinned,
      place,
      pinned === current,
      publishedMoment(pinned.time, now),
    );
    groups.push({
      label: pinnedGroupLabel,
      hidden: true,
      rows: [{ ...row, pinned: true }],
    });
  }
  const days = new Map<string, ListGroup>();
  for (const entry of read.items) {
    const day = dayKey(new Date(entry.time));
    const row = historyRow(
      entry,
      place,
      entry === current,
      timeFormat.format(new Date(entry.time)),
    );
    const open = days.get(day);
    if (open) {
      open.rows.push(row);
      continue;
    }
    const group = { label: dayLabel(entry.time, now), rows: [row] };
    days.set(day, group);
    groups.push(group);
  }
  return groups;
}
