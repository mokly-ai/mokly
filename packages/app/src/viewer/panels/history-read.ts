import { useMemo } from "react";

import { readHistory } from "../../data/history";
import { useResource } from "../../data/use-resource";

import { historyGroups } from "./history-rows";
import type { HistoryPlace } from "./history-rows";
import { keptHistory, useKeptPaletteReads } from "./kept-reads";
import { refRowId } from "./ref-rows";
import type { ListGroup } from "./search-list";

/** Whose history the palette reads, and where its rows lead. */
export interface HistoryInput extends HistoryPlace {
  projectId: string;
  /**
   * What the History tab calls the reference. It can hold the title of a pull
   * request, which arrives late and changes, so no key uses it.
   */
  refLabel?: string;
  onFollow: (href: string) => void;
}

/**
 * The read of this reference's history, which the palette's History tab and
 * All's search share, and its groups, each row that leads somewhere with the
 * press that follows it. The rows are listed once the read answers, or at once
 * from the reference's kept page when a palette opens again, also when the
 * stage shows another commit since then. The kept row of the commit on the
 * stage joins that page only on the stage that it was read for. Nothing is
 * read until `enabled`.
 */
export function useHistoryRead(input: HistoryInput, enabled = true) {
  const { projectId, publicationRef, shownCommit, publicationId } = input;
  const reads = useKeptPaletteReads();
  const key = publicationRef ? refRowId(publicationRef) : "everything";
  // The shown commit only adds the pinned row, so the kept page is the
  // reference's, whatever the stage shows.
  const reference = ["viewer-history", projectId, key].join(":");
  const stage = [reference, shownCommit ?? "", publicationId ?? ""].join(":");
  const answers = useMemo(
    () => reads && keptHistory(reads, stage, publicationId),
    [reads, stage, publicationId],
  );
  const history = useResource(
    () =>
      readHistory(projectId, publicationRef, {
        commit: shownCommit,
        publicationId,
      }),
    stage,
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
