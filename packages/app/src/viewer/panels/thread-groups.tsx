import { AgentIcon } from "../../components/agent-icons";
import { Icon } from "../../components/icons";
import type { OpenedReference, Thread } from "../../data/threads";
import { branchPath, threadPath } from "../../navigation/paths";
import { personColor } from "../../presence/colors";
import { PersonAvatar } from "../presence-avatar";
import type { RefRow } from "../ref-row";
import { threadCopy } from "../threads/copy";

import { nameOf } from "./branch-entries";
import type { ThreadOpening } from "./open-thread";
import { matchingWords } from "./palette-tabs";
import type { PanelRow } from "./panel-rows";
import { matching, refRowId } from "./ref-rows";
import { refRows } from "./refs-read";
import type { RefPlace } from "./refs-read";
import type { ListGroup } from "./search-list";
import type { PaletteWork, ThreadPlace } from "./threads-read";

/**
 * The groups of the command palette's Threads tab, as
 * `viewer-chrome-palette.md` gives them: the threads under the default
 * branch, the archived ones that a search finds, and the references that
 * belong to no thread, whose press makes one.
 */

/** The key of a thread's row. */
function threadRowId(id: string): string {
  return "thread:" + id;
}

/** The row that the keys start on: the shown thread's, or the reference's. */
export function startRow(place: RefPlace): string | undefined {
  const shown = place.threads?.shown;
  if (shown !== undefined) return threadRowId(shown);
  return place.current && refRowId(place.current);
}

/** What a row says, apart from where it leads. */
type RowWords = Pick<PanelRow, "id" | "title" | "detail" | "glyph">;

/** Says Current on the row of the reader's own address, else leads there. */
function leads(
  row: RowWords,
  here: boolean,
  href: string,
  follow: () => void,
): PanelRow {
  return here
    ? { ...row, current: true, mark: "Current" }
    : { ...row, href, onFollow: follow };
}

function defaultRow(place: RefPlace, name: string): PanelRow {
  const { address, workspaceSlug, projectSlug, onFollow, onFollowAgent } =
    place;
  const ref = { kind: "branch", name } as const;
  const here = address?.kind === "branch" && address.name === name;
  const href = branchPath(workspaceSlug, projectSlug, name);
  const row: RowWords = {
    id: refRowId(ref),
    title: name,
    detail: threadCopy.palette.main,
    glyph: <Icon name="branch" />,
  };
  return leads(row, here, href, () => {
    onFollowAgent?.(name);
    onFollow(href);
  });
}

/** The avatar of the person who made the thread, or an empty one. */
function Maker({ thread }: { thread: Thread }) {
  const { createdById: id, createdByName: name } = thread;
  return id !== null && name !== null ? (
    <PersonAvatar person={{ name, color: personColor(id) }} size="small" />
  ) : (
    <span
      className="fo-canvas-avatar fo-presence-avatar fo-presence-small"
      aria-hidden="true"
    />
  );
}

function threadRow(
  thread: Thread,
  place: RefPlace,
  { shown, canOpen }: ThreadPlace,
  opening: ThreadOpening,
): PanelRow {
  const { workspaceSlug, projectSlug, onFollow, onFollowAgent } = place;
  const archived = thread.archivedAt !== null;
  const here = !archived && place.address !== undefined && thread.id === shown;
  const href = threadPath(workspaceSlug, projectSlug, thread.shortId);
  const id = threadRowId(thread.id);
  const row: RowWords = {
    id,
    title: thread.title,
    detail: thread.branch,
    glyph: <Maker thread={thread} />,
  };
  return leads(row, here, href, () => {
    if (archived && canOpen) {
      opening.open(id, { branch: thread.branch });
      return;
    }
    onFollowAgent?.(thread.branch);
    onFollow(href);
  });
}

/** A loose reference's row, whose press makes its thread where it can. */
function looseRow(
  row: PanelRow,
  reference: OpenedReference | undefined,
  glyph: "branch" | "pullRequest",
  opening: ThreadOpening,
): PanelRow {
  const shown: PanelRow = { ...row, glyph: <Icon name={glyph} /> };
  if (reference === undefined || shown.href === undefined) return shown;
  return { ...shown, onFollow: () => opening.open(row.id, reference) };
}

/** The branches and then the pull requests that belong to no thread. */
function looseRows(
  { refs, active, archived }: PaletteWork,
  place: RefPlace,
  { defaultBranch, canOpen }: ThreadPlace,
  opening: ThreadOpening,
): PanelRow[] {
  const taken = new Set([
    defaultBranch,
    ...[...active, ...archived].map((thread) => thread.branch),
  ]);
  const loose = (row: RefRow) =>
    row.branch === undefined || !taken.has(row.branch);
  const branches = refs.branches.filter((entry) => !taken.has(nameOf(entry)));
  const pullRequests = refs.pullRequests.filter(loose);
  const rows = refRows({ ...refs, branches, pullRequests }, place);
  return [
    ...rows.branches.map((row, index) =>
      looseRow(
        row,
        canOpen ? { branch: nameOf(branches[index]) } : undefined,
        "branch",
        opening,
      ),
    ),
    ...rows.pullRequests.map((row, index) => {
      const { ref, branch } = pullRequests[index];
      const opens =
        canOpen && branch !== undefined && ref.kind === "pull-request";
      return looseRow(
        row,
        opens ? { pullRequest: ref.number } : undefined,
        "pullRequest",
        opening,
      );
    }),
  ];
}

/** The working glyph on the row whose open runs. */
function working(rows: PanelRow[], opening: string | undefined): PanelRow[] {
  return rows.map((row) =>
    row.id === opening
      ? { ...row, glyph: <AgentIcon name="running" size={14} /> }
      : row,
  );
}

/**
 * The groups that a search keeps, or all of them but Archived with an empty
 * field. A reader without threads gets the branches and the pull requests.
 */
export function threadGroups(
  work: PaletteWork | undefined,
  place: RefPlace,
  query: string,
  opening: ThreadOpening,
): ListGroup[] {
  const threads = place.threads;
  if (threads === undefined) {
    const { branches, pullRequests } = refRows(work?.refs, place);
    return [
      { label: "Branches", rows: matching(branches, query) },
      { label: "Pull requests", rows: matching(pullRequests, query) },
    ];
  }
  if (work === undefined) return [];
  const rowOf = (thread: Thread) => threadRow(thread, place, threads, opening);
  const searching = query.trim().length > 0;
  const groups: ListGroup[] = [
    {
      label: threadCopy.title,
      rows: [
        ...matching([defaultRow(place, threads.defaultBranch)], query),
        ...matchingWords(work.active.map(rowOf), query),
      ],
    },
    {
      label: threadCopy.palette.archived,
      rows: searching ? matchingWords(work.archived.map(rowOf), query) : [],
    },
    {
      label: threadCopy.palette.add,
      rows: matching(looseRows(work, place, threads, opening), query),
    },
  ];
  return groups.map((group) => ({
    ...group,
    rows: working(group.rows, opening.opening),
  }));
}

/** The threads with the newest activity, which All lists with an empty search. */
export function newestThreads(
  work: PaletteWork | undefined,
  place: RefPlace,
  size: number,
  opening: ThreadOpening,
): PanelRow[] {
  const threads = place.threads;
  if (threads === undefined || work === undefined) return [];
  const rows = work.active
    .slice(0, size)
    .map((thread) => threadRow(thread, place, threads, opening));
  return working(rows, opening.opening);
}
