import { Action } from "../../components/action";
import { Pending, StateMessage } from "../../components/page-parts";
import { PaneResource } from "../../components/resource-state";
import type { PublicationRef } from "../../data/publications";

import { useHistoryRead } from "./history-read";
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
 * `query` the palette holds: the search keeps the rows whose words hold it,
 * as `SearchList` gives the keys.
 */
export function HistoryPanel({
  projectId,
  workspaceSlug,
  projectSlug,
  currentId,
  currentBuildId,
  refLabel,
  publicationRef,
  query = "",
  onQuery = () => undefined,
  field,
  history,
  onFollow,
  onChoose,
}: {
  projectId: string;
  workspaceSlug: string;
  projectSlug: string;
  currentId?: string;
  currentBuildId?: string;
  refLabel?: string;
  publicationRef?: PublicationRef;
  query?: string;
  onQuery?: (next: string) => void;
  field?: ListField;
  /** The palette's read of this history, which All shares; else its own. */
  history?: HistoryRead;
  onFollow: (href: string) => void;
  onChoose: () => void;
}) {
  const own = useHistoryRead(
    {
      projectId,
      workspaceSlug,
      projectSlug,
      currentId,
      currentBuildId,
      refLabel,
      publicationRef,
      onFollow,
    },
    history === undefined,
  );
  const { state, reload, rows } = history ?? own;
  const label = refLabel ?? "Every publication";
  const shown = matchingWords(rows, query);
  return (
    <SearchList
      field={field}
      query={query}
      onQuery={onQuery}
      groups={[{ label, name: refLabel !== undefined, rows: shown }]}
      start={shown.find((row) => row.current)?.id}
      listName={refLabel ? "Publications of " + refLabel : label}
    >
      {({ listbox }) => (
        <PaneResource
          resource={state}
          waiting={
            // The list draws one placeholder row in the row's own frame. No
            // text place here is the read's, so it is named for screen
            // readers.
            <Pending label="Loading history" labelMode="screen-reader-only">
              <PanelList label={label} rows={[waitingEntry]} />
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
