import type { Build, HistoryEntry, Publication } from "../../api/types";
import { Action } from "../../components/action";
import { Pending, StateMessage } from "../../components/page-parts";
import { PaneResource } from "../../components/resource-state";
import { readHistory } from "../../data/builds";
import type { PublicationRef } from "../../data/publications";
import { useResource } from "../../data/use-resource";
import { buildPath, publicationPath } from "../../navigation/paths";
import { buildSlot } from "../build-state";
import {
  publicationState,
  publicationTones,
  publishedMoment,
  shortSha,
} from "../resolution";
import { publicationStatus } from "../state-words";

import { paletteNoMatch, matchingWords } from "./palette-tabs";
import { PanelList } from "./panel-rows";
import type { PanelRow, WaitingPanelRow } from "./panel-rows";
import { SearchList } from "./search-list";
import type { ListField } from "./search-list";

/**
 * What one attempt on this reference says about itself: Current publication
 * for the one the stage shows, else the words that the pill gives its state.
 */
function detailFor(publication: Publication, current: boolean): string {
  return current
    ? "Current publication"
    : publicationStatus(publication).detail;
}

/** Where history rows lead, and which entry the stage is already showing. */
interface RowContext {
  workspaceSlug: string;
  projectSlug: string;
  currentId?: string;
  currentBuildId?: string;
}

/**
 * The publication the stage shows is where the reader already is, so it takes
 * the signal-soft fill and carries no destination, and its state line already
 * says Current publication, so it carries no mark either.
 */
function publicationRow(
  publication: Publication,
  context: RowContext,
): PanelRow {
  const current = publication.id === context.currentId;
  const state = publicationState(publication);
  const openable = state === "ready" || state === "failed";
  return {
    id: publication.id,
    title: publishedMoment(publication.publishedAt),
    detail: detailFor(publication, current),
    status: publicationTones[state],
    sha: shortSha(publication.headSha),
    current,
    ...(current || !openable
      ? {}
      : {
          href: publicationPath(
            context.workspaceSlug,
            context.projectSlug,
            publication.id,
          ),
        }),
  };
}

/**
 * A build stands for its own upload until that upload commits, in the words
 * that the pill says of it, so History and the pill never name one build in
 * two ways. Its details are the build's own address, and the build the stage
 * shows is where the reader already is, as the current publication is.
 */
function buildRow(build: Build, context: RowContext): PanelRow {
  const slot = buildSlot(build);
  const current = build.id === context.currentBuildId;
  return {
    id: build.id,
    title: publishedMoment(build.createdAt),
    detail: slot.detail,
    status: publicationTones[slot.state],
    sha: shortSha(build.headSha),
    current,
    ...(current
      ? {}
      : {
          href: buildPath(context.workspaceSlug, context.projectSlug, build.id),
        }),
  };
}

function rowFor(entry: HistoryEntry, context: RowContext): PanelRow {
  return entry.kind === "build"
    ? buildRow(entry.build, context)
    : publicationRow(entry.publication, context);
}

/**
 * History's rows: the entry the stage shows first, pinned, when the
 * page does not hold it, then the page newest first.
 */
function historyRows(
  read: { items: HistoryEntry[]; pinned?: HistoryEntry },
  context: RowContext,
): PanelRow[] {
  const rows = read.items.map((entry) => rowFor(entry, context));
  return read.pinned
    ? [{ ...rowFor(read.pinned, context), pinned: true }, ...rows]
    : rows;
}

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
  onFollow: (href: string) => void;
  onChoose: () => void;
}) {
  const key = publicationRef
    ? publicationRef.kind + ":" + refLabel
    : "everything";
  const history = useResource(
    () =>
      readHistory(projectId, publicationRef, {
        publicationId: currentId,
        buildId: currentBuildId,
      }),
    [
      "viewer-history",
      projectId,
      key,
      currentId ?? "",
      currentBuildId ?? "",
    ].join(":"),
  );
  const context = { workspaceSlug, projectSlug, currentId, currentBuildId };
  const label = refLabel ?? "Every publication";
  const read =
    history.state.status === "ready" ? history.state.value : undefined;
  const rows = read
    ? historyRows(read, context).map((row) =>
        row.href
          ? { ...row, onFollow: () => onFollow(row.href as string) }
          : row,
      )
    : [];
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
          resource={history.state}
          waiting={
            // The list draws one placeholder row in the row's own frame. No
            // text place here is the read's, so it is named for screen
            // readers.
            <Pending label="Loading history" labelMode="screen-reader-only">
              <PanelList label={label} rows={[waitingEntry]} />
            </Pending>
          }
          failure="History couldn’t load"
          onRetry={history.reload}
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
