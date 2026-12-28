import type { OverlayOpener } from "../focus";
import type { PanelId } from "../selection";

import type { BranchEntry } from "./branch-entries";
import type { PanelRow } from "./panel-rows";

/**
 * The tabs of the command palette, in their order, by the `panel` value of
 * the viewer's address that opens each: All is `search`, and every other tab has
 * its own name.
 */
export const paletteTabs = [
  "search",
  "threads",
  "history",
  "screens",
  "actions",
] as const satisfies readonly PanelId[];

export type PaletteTab = (typeof paletteTabs)[number];

/** Whether a panel is one tab of the palette. */
export function isPaletteTab(panel: PanelId): panel is PaletteTab {
  return paletteTabs.some((tab) => tab === panel);
}

export const paletteTabLabels: Readonly<Record<PaletteTab, string>> = {
  search: "All",
  threads: "Threads",
  history: "History",
  screens: "Screens",
  actions: "Actions",
};

/** The palette's name, which its dialog, its heading and its field carry. */
export const paletteTitle = "Search";

/**
 * What the empty field of each tab says it finds. The compact sheet has no
 * room for the long words of All and Threads.
 */
export function palettePlaceholder(tab: PaletteTab, compact: boolean): string {
  if (tab === "search") {
    return compact
      ? paletteTitle
      : "Search threads, branches, screens and actions";
  }
  return {
    threads: compact
      ? "Search threads and branches"
      : "Search threads, branches and pull requests",
    history: "Search history",
    screens: "Search screens",
    actions: "Search actions",
  }[tab];
}

/** What a search that matches nothing says, on the tab it was typed on. */
export const paletteNoMatch: Readonly<
  Record<PaletteTab, { title: string; line: string }>
> = {
  search: {
    title: "Nothing matches",
    line: "Try another word, or clear the search.",
  },
  threads: {
    title: "No thread or branch matches",
    line: "Clear the search to see every thread.",
  },
  history: {
    title: "No commit matches",
    line: "Clear the search to see this branch’s commits.",
  },
  screens: {
    title: "No screen matches",
    line: "Clear the search to see every screen.",
  },
  actions: {
    title: "No action matches",
    line: "Clear the search to see every action.",
  },
};

/**
 * The control whose overlay a panel is, which focus returns to when it
 * closes. All, Screens, Actions and Send feedback have no control of their own
 * in the bar, so no control takes the focus back from them.
 */
export function panelOpener(panel: PanelId): OverlayOpener | undefined {
  switch (panel) {
    case "search":
    case "screens":
    case "actions":
    case "feedback":
      return undefined;
    default:
      return panel;
  }
}

/**
 * The control that the opening of `next` over `open` names, which focus
 * returns to when the overlay closes: the new panel's own control, except on
 * a change of the palette's tab, which keeps the control that opened the
 * palette, so nothing is named.
 */
export function openingOpener(
  open: PanelId | undefined,
  next: PanelId,
): OverlayOpener | undefined {
  if (open !== undefined && isPaletteTab(open) && isPaletteTab(next))
    return undefined;
  return panelOpener(next);
}

/** How many rows each group of All lists at most. */
export const allGroupSize = 5;

/** The first rows of a group of All. */
export function allRows<T>(rows: readonly T[], size = allGroupSize): T[] {
  return rows.slice(0, size);
}

/** When an entry of the Branches group last moved, in ms, or none. */
function lastActivity(entry: BranchEntry): number | undefined {
  const times =
    entry.kind === "agent"
      ? [entry.branch.createdAt]
      : [entry.row.newest?.publishedAt, entry.row.newestBuild?.createdAt];
  const known = times
    .filter((time): time is string => typeof time === "string")
    .map((time) => Date.parse(time))
    .filter((time) => !Number.isNaN(time));
  return known.length === 0 ? undefined : Math.max(...known);
}

/**
 * The branches that All lists with an empty search: the entries whose
 * newest publication, build or start is newest, newest first. An entry with
 * none of them comes after the others, in the list's own order.
 */
export function recentBranches(
  entries: readonly BranchEntry[],
  size = allGroupSize,
): BranchEntry[] {
  return entries
    .map((entry, index) => ({ entry, index, time: lastActivity(entry) }))
    .sort((left, right) => {
      if (left.time === right.time) return left.index - right.index;
      if (left.time === undefined) return 1;
      if (right.time === undefined) return -1;
      return right.time - left.time;
    })
    .slice(0, size)
    .map(({ entry }) => entry);
}

/**
 * The rows whose title, detail, short SHA or status holds the search, ignoring
 * case and outer spaces, as History's search matches the words of its rows.
 */
export function matchingWords(
  rows: readonly PanelRow[],
  search: string,
): PanelRow[] {
  const needle = search.trim().toLowerCase();
  if (needle.length === 0) return [...rows];
  return rows.filter((row) =>
    [row.title, row.detail, row.sha, row.flag?.label].some((text) =>
      text?.toLowerCase().includes(needle),
    ),
  );
}
