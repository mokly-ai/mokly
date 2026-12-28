import { Action } from "../../components/action";
import { Pending, StateMessage } from "../../components/page-parts";
import { PaneResource } from "../../components/resource-state";

import type { HistoryRead } from "./history-read";
import { paletteNoMatch, matchingWords } from "./palette-tabs";
import type { WaitingPanelRow } from "./panel-rows";
import { RefGroup } from "./ref-group";
import { SearchList } from "./search-list";
import type { ListField } from "./search-list";

/**
 * A commit while the history's read runs, in the commit row's shape: its
 * title, its line and its SHA are the read's, and it has no dot.
 */
const waitingCommit: WaitingPanelRow = {
  id: "waiting",
  waiting: true,
  title: "",
  detail: "",
  sha: true,
};

/**
 * The commits of this reference by day, newest first, or the uploads of a
 * project with no GitHub link in the same shape. A row opens the reference at
 * its commit, and names no state but one failure at its end. The commit on
 * the stage always has its row, pinned first when the page does not hold it,
 * and the search's keys start on it. It is the command palette's History tab,
 * whose `query` and `history` the palette holds: the read is the one that
 * All's search shares, and the search keeps the rows whose words hold the
 * query, as `SearchList` gives the keys.
 */
export function HistoryPanel({
  refLabel,
  query,
  onQuery,
  field,
  history,
  onChoose,
}: {
  refLabel?: string;
  query: string;
  onQuery: (next: string) => void;
  field: ListField;
  /** The palette's read of this history, which All shares. */
  history: HistoryRead;
  onChoose: () => void;
}) {
  const { state, reload, groups, rows } = history;
  // The loaded listbox and its placeholder list are one list to a screen
  // reader, so both take one name.
  const listName = refLabel ? "History of " + refLabel : "History";
  const shown = groups.map((group) => ({
    ...group,
    rows: matchingWords(group.rows, query),
  }));
  const matched = shown.flatMap((group) => group.rows);
  return (
    <SearchList
      field={field}
      query={query}
      onQuery={onQuery}
      groups={shown}
      start={matched.find((row) => row.current)?.id}
      listName={listName}
    >
      {({ listbox }) => (
        <PaneResource
          resource={state}
          waiting={
            // The group draws one placeholder row in the commit row's own
            // frame. No text place here is the read's, so it is named for
            // screen readers.
            <Pending label="Loading history" labelMode="screen-reader-only">
              <RefGroup label={listName} waiting="6em" row={waitingCommit} />
            </Pending>
          }
          failure="History couldn’t load"
          onRetry={reload}
        >
          {() =>
            rows.length === 0 ? (
              <StateMessage
                title="No earlier commits"
                icon="branch"
                action={
                  <Action
                    label="Choose another branch"
                    tone="primary"
                    size="md"
                    onPress={onChoose}
                    testID="history-choose-branch"
                  />
                }
              />
            ) : matched.length === 0 ? (
              <StateMessage title={paletteNoMatch.history.title}>
                {paletteNoMatch.history.line}
              </StateMessage>
            ) : (
              listbox
            )
          }
        </PaneResource>
      )}
    </SearchList>
  );
}
