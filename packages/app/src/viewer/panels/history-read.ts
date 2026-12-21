import type { Build, HistoryEntry, Publication } from "../../api/types";
import { readHistory } from "../../data/builds";
import type { PublicationRef } from "../../data/publications";
import { useResource } from "../../data/use-resource";
import { buildPath, referencePath } from "../../navigation/paths";
import { buildSlot } from "../build-state";
import { publicationReference } from "../entry-parts";
import {
  publicationState,
  publicationTones,
  publishedMoment,
  shortSha,
} from "../resolution";
import { publicationStatus } from "../state-words";

import type { PanelRow } from "./panel-rows";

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
 * the neutral fill and carries no destination, and its state line already
 * says Current publication, so it carries no mark either.
 */
function publicationRow(
  publication: Publication,
  context: RowContext,
): PanelRow {
  const current = publication.id === context.currentId;
  const state = publicationState(publication);
  const ref = publicationReference(publication);
  const openable =
    (state === "ready" || state === "failed") && ref && publication.headSha;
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
          // The reference at the publication's commit, never the publication:
          // a ready one shows itself there, and a failed one leaves the commit
          // to its view sandbox.
          href: referencePath(
            context.workspaceSlug,
            context.projectSlug,
            ref,
            publication.headSha,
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

/** Whose history the palette reads, and where its rows lead. */
export interface HistoryPlace {
  projectId: string;
  workspaceSlug: string;
  projectSlug: string;
  /** The publication the stage shows, whose row says Current publication. */
  currentId?: string;
  /** The build the stage shows, whose row is where the reader is. */
  currentBuildId?: string;
  refLabel?: string;
  publicationRef?: PublicationRef;
  onFollow: (href: string) => void;
}

/**
 * The read of this reference's history, which the palette's History tab and
 * All's search share, and its rows, each row that leads somewhere with the
 * press that follows it. No row is listed until the read answers. Nothing is
 * read until `enabled`.
 */
export function useHistoryRead(place: HistoryPlace, enabled = true) {
  const { projectId, publicationRef, currentId, currentBuildId } = place;
  const key = publicationRef
    ? publicationRef.kind + ":" + place.refLabel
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
    enabled,
  );
  const read =
    history.state.status === "ready" ? history.state.value : undefined;
  const rows = read
    ? historyRows(read, place).map((row) =>
        row.href
          ? { ...row, onFollow: () => place.onFollow(row.href as string) }
          : row,
      )
    : [];
  return { state: history.state, reload: history.reload, rows };
}

/** The palette's read of the history, as `useHistoryRead` gives it. */
export type HistoryRead = ReturnType<typeof useHistoryRead>;
