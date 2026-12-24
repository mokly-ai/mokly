import type { Build, HistoryEntry, Publication } from "../../api/types";
import { readHistory } from "../../data/builds";
import type { HistoryPage } from "../../data/builds";
import type { PublicationRef } from "../../data/publications";
import { useResource } from "../../data/use-resource";
import { buildPath, referencePath } from "../../navigation/paths";
import { buildSlot } from "../build-state";
import { publicationReference } from "../entry-parts";
import {
  publicationState,
  publicationTones,
  publishedMoment,
  refOf,
  shortSha,
  uploadedFor,
} from "../resolution";
import { publicationStatus, stateWords } from "../state-words";

import { useKeptPaletteReads } from "./kept-reads";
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
  /** The reference whose history this is. */
  publicationRef?: PublicationRef;
  currentId?: string;
  currentBuildId?: string;
  /** The one commit that the address names. */
  commit?: string;
  /** Whether the stage is an agent branch's, which can show its start branch. */
  agentStage?: boolean;
}

/**
 * The reference that a publication's row opens at its commit: the reader's own
 * reference, also when another reference uploaded the publication. An agent
 * branch that shows its start branch's publication opens the start branch.
 */
function rowReference(
  publication: Publication,
  { publicationRef: reader, agentStage }: RowContext,
): PublicationRef | undefined {
  if (!reader) return publicationReference(publication);
  return agentStage && !uploadedFor(publication, reader)
    ? refOf(publication)
    : reader;
}

/**
 * The publication the stage shows takes the neutral fill, and its state line
 * already says Current publication, so it carries no mark. At its commit's
 * address the reader is already there, so it carries no destination. At its
 * reference's address it opens the commit, as every other row does.
 */
function publicationRow(
  publication: Publication,
  context: RowContext,
): PanelRow {
  const current = publication.id === context.currentId;
  const state = publicationState(publication);
  const ref = rowReference(publication, context);
  const openable =
    (state === "ready" || state === "failed") && ref && publication.headSha;
  return {
    id: publication.id,
    title: publishedMoment(publication.publishedAt),
    detail: detailFor(publication, current),
    status: publicationTones[state],
    sha: shortSha(publication.headSha),
    current,
    ...((current && context.commit === publication.headSha) || !openable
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

function rowFor(
  entry: HistoryEntry,
  context: RowContext,
  index: number,
): PanelRow {
  const { publicationId, failedBuildId, uploadFailed, sha } = entry;
  const { workspaceSlug, projectSlug, publicationRef, commit } = context;
  const currentPublication =
    publicationId !== null && publicationId === context.currentId;
  const currentBuild =
    failedBuildId !== null && failedBuildId === context.currentBuildId;
  const state = uploadFailed || failedBuildId ? "failed" : "ready";
  const href = failedBuildId
    ? currentBuild
      ? undefined
      : buildPath(workspaceSlug, projectSlug, failedBuildId)
    : publicationRef && !uploadFailed && commit !== sha
      ? referencePath(workspaceSlug, projectSlug, publicationRef, sha)
      : undefined;
  return {
    id: publicationId ?? failedBuildId ?? `${sha}:${entry.time}:${index}`,
    title: publishedMoment(entry.time),
    detail: currentPublication
      ? "Current publication"
      : uploadFailed
        ? "Upload failed"
        : publicationId || failedBuildId
          ? stateWords[state]
          : undefined,
    status:
      publicationId || failedBuildId || uploadFailed
        ? publicationTones[state]
        : undefined,
    sha: shortSha(sha),
    current: currentPublication || currentBuild,
    href,
  };
}

/**
 * History's rows: the entry the stage shows first, pinned, when the
 * page does not hold it, then the page newest first.
 */
function historyRows(read: HistoryPage, context: RowContext): PanelRow[] {
  const rows = read.items.map((entry, index) => rowFor(entry, context, index));
  const pinned = read.pinned;
  if (!pinned) return rows;
  const row =
    pinned.kind === "build"
      ? buildRow(pinned.build, context)
      : publicationRow(pinned.publication, context);
  return [{ ...row, pinned: true }, ...rows];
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
  /** The one commit that the address names. */
  commit?: string;
  /** Whether the stage is an agent branch's. */
  agentStage?: boolean;
  onFollow: (href: string) => void;
}

/**
 * The read of this reference's history, which the palette's History tab and
 * All's search share, and its rows, each row that leads somewhere with the
 * press that follows it. The rows are listed once the read answers, or at once
 * from the reference's kept answer when a palette opens again, also when the
 * stage shows another entry since then. Nothing is read until `enabled`.
 */
export function useHistoryRead(place: HistoryPlace, enabled = true) {
  const { projectId, publicationRef, currentId, currentBuildId } = place;
  const answers = useKeptPaletteReads()?.history;
  const key = publicationRef
    ? publicationRef.kind + ":" + place.refLabel
    : "everything";
  // The shown entry only adds the pinned row, so the kept answer is the
  // reference's, whatever the stage shows.
  const reference = ["viewer-history", projectId, key].join(":");
  const history = useResource(
    () =>
      readHistory(projectId, publicationRef, {
        publicationId: currentId,
        buildId: currentBuildId,
      }),
    [reference, currentId ?? "", currentBuildId ?? ""].join(":"),
    enabled,
    [],
    { kept: answers && { answers, key: reference } },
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
