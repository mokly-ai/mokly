import { Pending, StateMessage } from "../../components/page-parts";
import { PaneResource } from "../../components/resource-state";

import { screenRows } from "./palette-screens";
import type { PaletteScreens } from "./palette-screens";
import {
  allRows,
  matchingWords,
  paletteNoMatch,
  recentBranches,
} from "./palette-tabs";
import type { PanelRow } from "./panel-rows";
import { RefGroup } from "./ref-group";
import type { Refs } from "./ref-rows";
import { matching } from "./ref-rows";
import { refRows } from "./refs-read";
import type { RefPlace, RefsRead } from "./refs-read";
import { SearchList } from "./search-list";
import type { ListField, ListGroup } from "./search-list";

/** How many actions All lists with an empty search. */
const firstActions = 4;

/** What All lists from: every other tab's rows, and how to choose them. */
export interface AllInput {
  refs: Refs | undefined;
  place: RefPlace;
  /** This branch's history rows, once its read answers. */
  history: readonly PanelRow[];
  screens: PaletteScreens;
  selected: string | undefined;
  onSelect: (path: string) => void;
  actions: readonly ListGroup[];
}

/**
 * All's groups, at most five rows in each. With an empty search: the most
 * recent branches, the changed screens and the first actions. With a search:
 * the branches, the history, the screens and the actions that it matches,
 * each by its own tab's rule. A group that the search empties, or whose read
 * has not answered, does not show.
 */
export function allGroups(input: AllInput, query: string): ListGroup[] {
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
    const recent = input.refs && {
      ...input.refs,
      branches: recentBranches(input.refs.branches),
      pullRequests: [],
    };
    return [
      { label: "Recent branches", rows: refRows(recent, input.place).branches },
      { label: "Changed screens", rows: allRows(screens) },
      { label: "Actions", rows: actions.slice(0, firstActions) },
    ];
  }
  const branches = refRows(input.refs, input.place).branches;
  return [
    { label: "Branches", rows: allRows(matching(branches, query)) },
    { label: "History", rows: allRows(matchingWords(input.history, query)) },
    { label: "Screens", rows: allRows(screens) },
    { label: "Actions", rows: allRows(matching(actions, query)) },
  ];
}

/**
 * The command palette's All tab: a few rows of each other tab in one
 * listbox, so the keys move through every group, as `allGroups` gives them.
 * It waits for the references, and their failure is its failure.
 */
export function AllTab({
  input,
  refs,
  query,
  onQuery,
  field,
}: {
  input: Omit<AllInput, "refs">;
  refs: RefsRead;
  query: string;
  onQuery: (next: string) => void;
  field: ListField;
}) {
  const loaded = refs.state.status === "ready" ? refs.state.value : undefined;
  return (
    <SearchList
      field={field}
      query={query}
      onQuery={onQuery}
      groups={allGroups({ ...input, refs: loaded }, query)}
      listName="Results"
    >
      {({ listbox, rows }) => (
        <PaneResource
          resource={refs.state}
          waiting={
            // No text place here is the read's, so it is named for screen
            // readers only.
            <Pending label="Loading" labelMode="screen-reader-only">
              <RefGroup label="Branches" waiting="6em" />
              <RefGroup label="Screens" waiting="6em" />
            </Pending>
          }
          failure="Search couldn’t load"
          onRetry={refs.reload}
        >
          {() =>
            rows > 0 ? (
              listbox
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
