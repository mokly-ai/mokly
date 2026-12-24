import { readHistory } from "../../data/history";
import { useResource } from "../../data/use-resource";

import { historyGroups } from "./history-rows";
import type { HistoryPlace } from "./history-rows";
import { useKeptPaletteReads } from "./kept-reads";
import type { ListGroup } from "./search-list";

/** Whose history the palette reads, and where its rows lead. */
export interface HistoryInput extends HistoryPlace {
  projectId: string;
  refLabel?: string;
  onFollow: (href: string) => void;
}

/**
 * The read of this reference's history, which the palette's History tab and
 * All's search share, and its groups, each row that leads somewhere with the
 * press that follows it. The rows are listed once the read answers, or at once
 * from the reference's kept answer when a palette opens again, also when the
 * stage shows another commit since then. Nothing is read until `enabled`.
 */
export function useHistoryRead(input: HistoryInput, enabled = true) {
  const { projectId, publicationRef, shownCommit, publicationId } = input;
  const answers = useKeptPaletteReads()?.history;
  const key = publicationRef
    ? publicationRef.kind + ":" + input.refLabel
    : "everything";
  // The shown commit only adds the pinned row, so the kept answer is the
  // reference's, whatever the stage shows.
  const reference = ["viewer-history", projectId, key].join(":");
  const history = useResource(
    () =>
      readHistory(projectId, publicationRef, {
        commit: shownCommit,
        publicationId,
      }),
    [reference, shownCommit ?? "", publicationId ?? ""].join(":"),
    enabled,
    [],
    { kept: answers && { answers, key: reference } },
  );
  const read =
    history.state.status === "ready" ? history.state.value : undefined;
  const groups: ListGroup[] = read
    ? historyGroups(read, input, new Date())
    : [];
  const rows = groups.flatMap((group) => group.rows);
  return { state: history.state, reload: history.reload, groups, rows };
}

/** The palette's read of the history, as `useHistoryRead` gives it. */
export type HistoryRead = ReturnType<typeof useHistoryRead>;
