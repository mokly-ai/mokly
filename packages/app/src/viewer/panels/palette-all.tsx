import { Pending, StateMessage } from "../../components/page-parts";
import { PaneResource } from "../../components/resource-state";
import type { Resource } from "../../data/use-resource";
import { threadCopy } from "../threads/copy";

import type { ThreadOpening } from "./open-thread";
import { OpeningFrame } from "./opening-frame";
import { screenRows } from "./palette-screens";
import type { PaletteScreens } from "./palette-screens";
import {
  allGroupSize,
  allRows,
  matchingWords,
  paletteNoMatch,
  recentBranches,
} from "./palette-tabs";
import type { PanelRow } from "./panel-rows";
import { RefGroup } from "./ref-group";
import { matching } from "./ref-rows";
import { refRows } from "./refs-read";
import type { RefPlace } from "./refs-read";
import { SearchList } from "./search-list";
import type { ListField, ListGroup } from "./search-list";
import { newestThreads, threadGroups } from "./thread-groups";
import type { PaletteWork } from "./threads-read";

/** How many actions All lists with an empty search. */
const firstActions = 4;

/** What All lists from: every other tab's rows, and how to choose them. */
export interface AllInput {
  work: PaletteWork | undefined;
  /** The open of a reference as a thread. */
  opening: ThreadOpening;
  place: RefPlace;
  /** This branch's history rows, once its read answers. */
  history: readonly PanelRow[];
  screens: PaletteScreens;
  selected: string | undefined;
  onSelect: (path: string) => void;
  actions: readonly ListGroup[];
}

/** The most recent branches, for a reader without threads. */
function recentRows({ work, place }: AllInput): PanelRow[] {
  const recent = work && {
    ...work.refs,
    branches: recentBranches(work.refs.branches),
    pullRequests: [],
  };
  return refRows(recent, place).branches;
}

/**
 * All's groups, at most five rows in each. With an empty search: the
 * newest threads, the changed screens and the first actions. With a search:
 * the groups of Threads, the history, the screens and the actions that it
 * matches, each by its own tab's rule. A reader without threads gets the
 * recent branches in their place. A group that the search empties, or whose read
 * has not answered, does not show.
 */
export function allGroups(input: AllInput, query: string): ListGroup[] {
  const { work, opening } = input;
  const searching = query.trim().length > 0;
  const actions = input.actions.flatMap((group) => group.rows);
  const index =
    input.screens.status === "ready" ? input.screens.index : undefined;
  const screens =
    index === undefined
      ? []
      : screenRows(
          index,
          query,
          input.selected,
          input.onSelect,
          searching ? "all" : "changes",
        );
  if (!searching) {
    return [
      input.place.threads
        ? {
            label: threadCopy.title,
            rows: newestThreads(work, input.place, allGroupSize, opening),
          }
        : { label: "Recent branches", rows: recentRows(input) },
      { label: "Changed screens", rows: allRows(screens) },
      { label: "Actions", rows: actions.slice(0, firstActions) },
    ];
  }
  return [
    ...threadGroups(work, input.place, query, opening).map((group) => ({
      ...group,
      rows: allRows(group.rows),
    })),
    { label: "History", rows: allRows(matchingWords(input.history, query)) },
    { label: "Screens", rows: allRows(screens) },
    { label: "Actions", rows: allRows(matching(actions, query)) },
  ];
}

/**
 * The command palette's All tab: a few rows of each other tab in one
 * listbox, so the keys move through every group, as `allGroups` gives them.
 * It waits for the threads and the references, and their failure is its
 * failure.
 */
export function AllTab({
  input,
  work,
  reload,
  opening,
  query,
  onQuery,
  field,
}: {
  input: Omit<AllInput, "work" | "opening">;
  work: Resource<PaletteWork>;
  reload: () => void;
  opening: ThreadOpening;
  query: string;
  onQuery: (next: string) => void;
  field: ListField;
}) {
  const loaded = work.status === "ready" ? work.value : undefined;
  return (
    <SearchList
      field={field}
      query={query}
      onQuery={onQuery}
      groups={allGroups({ ...input, work: loaded, opening }, query)}
      listName="Results"
    >
      {({ listbox, rows }) => (
        <PaneResource
          resource={work}
          waiting={
            // No text place here is the read's, so it is named for screen
            // readers only.
            <Pending label="Loading" labelMode="screen-reader-only">
              <RefGroup label={threadCopy.title} waiting="6em" />
              <RefGroup label="Screens" waiting="6em" />
            </Pending>
          }
          failure="Search couldn’t load"
          onRetry={reload}
        >
          {() =>
            rows > 0 ? (
              <OpeningFrame opening={opening}>{listbox}</OpeningFrame>
            ) : (
              <StateMessage title={paletteNoMatch.search.title}>
                {paletteNoMatch.search.line}
              </StateMessage>
            )
          }
        </PaneResource>
      )}
    </SearchList>
  );
}
