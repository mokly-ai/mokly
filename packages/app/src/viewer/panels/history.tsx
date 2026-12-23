import { Action } from "../../components/action";
import { Pending, StateMessage } from "../../components/page-parts";
import { PaneResource } from "../../components/resource-state";

import type { HistoryRead } from "./history-read";
import { paletteNoMatch, matchingWords } from "./palette-tabs";
import { PanelList } from "./panel-rows";
import type { WaitingPanelRow } from "./panel-rows";
import { SearchList } from "./search-list";
import type { ListField } from "./search-list";

/**
 * An entry while the history's read runs: its state, its time and its head
 * are the read's.
 */
const waitingEntry: WaitingPanelRow = {
  id: "waiting",
  waiting: true,
  title: "",
  detail: "",
  status: true,
  sha: true,
};

/**
 * This reference's publications and builds, newest first. Every row is an
 * immutable link, a failed attempt opens its own details rather than an absent
 * catalogue, and a build opens its build's details. The entry the stage shows
 * always has its row, pinned first when the page does not hold it, and the
 * search's keys start on it. It is the command palette's History tab, whose
 * `query` and `history` the palette holds: the read is the one that All's
 * search shares, and the search keeps the rows whose words hold the query,
 * as `SearchList` gives the keys.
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
  const { state, reload, rows } = history;
  const label = refLabel ?? "Every publication";
  // The loaded listbox and its placeholder list are one list to a screen
  // reader, so both take one name.
  const listName = refLabel ? "Publications of " + refLabel : label;
  const shown = matchingWords(rows, query);
  return (
    <SearchList
      field={field}
      query={query}
      onQuery={onQuery}
      groups={[{ label, name: refLabel !== undefined, rows: shown }]}
      start={shown.find((row) => row.current)?.id}
      listName={listName}
    >
      {({ listbox }) => (
        <PaneResource
          resource={state}
          waiting={
            // The list draws one placeholder row in the row's own frame. No
            // text place here is the read's, so it is named for screen
            // readers.
            <Pending label="Loading history" labelMode="screen-reader-only">
              <PanelList label={listName} rows={[waitingEntry]} />
            </Pending>
          }
          failure="History couldn’t load"
          onRetry={reload}
        >
          {() =>
            rows.length === 0 ? (
              <StateMessage
                title="No earlier publications"
                icon="branch"
                action={
                  <Action
                    label="Choose another branch"
                    tone="primary"
                    size="md"
                    onPress={onChoose}
                    testID="history-choose-publication"
                  />
                }
              />
            ) : shown.length === 0 ? (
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
