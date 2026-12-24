import type {
  CommitRecord,
  UploadRecord,
} from "../../../fixtures/commit-history";
import {
  commits,
  historyDays,
  olderCommit,
  uploads,
} from "../../../fixtures/commit-history";

import { PaletteGroup, waitingRow } from "./palette-groups";
import { PanelList } from "./panel-rows";
import type { LoadedPanelRow, PanelRow } from "./panel-rows";

/**
 * The History tab of the command palette: the commits of the open branch by
 * day, newest first, or the uploads of a project with no GitHub link in the
 * same shape. A row has no dot and names no state but one failure, at its
 * end in the danger tone.
 */

/** What a commit's row opens: its stored render, or its live screens. */
function commitTarget(commit: CommitRecord): string {
  return commit.stored ? "app/viewer/branch" : "app/viewer/branch/live/commit";
}

/**
 * One commit's row: its title, its author and time, and its short SHA. The
 * commit on the stage says Current. For a member, a commit whose build
 * failed says Build failed, a link to the build's details beside the row's
 * own link, which still opens the commit.
 */
function commitRow(commit: CommitRecord, active: boolean): PanelRow {
  return {
    id: "commit-" + commit.sha,
    title: commit.title,
    detail: commit.author + " · " + commit.time,
    sha: commit.sha,
    to: commitTarget(commit),
    ...(commit.current
      ? { current: true, mark: "Current", active }
      : commit.buildFailed
        ? {
            flag: {
              label: "Build failed",
              to: "app/viewer/branch/build/failed",
            },
          }
        : {}),
  };
}

/**
 * One upload's row: its time and its short SHA. An upload that failed has
 * nothing to open, so its row is no link and says Upload failed.
 */
function uploadRow(upload: UploadRecord, active: boolean): PanelRow {
  const id = "upload-" + upload.day + "-" + upload.time;
  if (upload.failed)
    return {
      id,
      title: upload.time,
      sha: upload.sha,
      flag: { label: "Upload failed" },
    };
  return {
    id,
    title: upload.time,
    sha: upload.sha,
    to: "app/viewer/branch",
    ...(upload.current ? { current: true, mark: "Current", active } : {}),
  };
}

/** The day groups of some rows, in History's order, each with its rows. */
function DayGroups<Row extends { day: string }>({
  rows,
  draw,
}: {
  rows: readonly Row[];
  draw: (row: Row) => PanelRow;
}) {
  return historyDays.map((day) => {
    const shown = rows.filter((row) => row.day === day);
    return shown.length === 0 ? null : (
      <PaletteGroup key={day} label={day} rows={shown.map(draw)} />
    );
  });
}

/** The commits of the open branch. `active` puts the keys on Current. */
export function CommitGroups({ active }: { active: boolean }) {
  return (
    <DayGroups rows={commits} draw={(commit) => commitRow(commit, active)} />
  );
}

/** The uploads of a project with no GitHub link. */
export function UploadGroups({ active }: { active: boolean }) {
  return (
    <DayGroups rows={uploads} draw={(upload) => uploadRow(upload, active)} />
  );
}

/**
 * History for a commit older than every commit of its page: the open
 * commit's row stands first, pinned, with its date, because no day group
 * holds it, and the page's commits follow with none of them Current. The
 * address names that commit, so its row is no link.
 */
export function OlderCommitGroups({ active }: { active: boolean }) {
  const pinned: LoadedPanelRow = {
    id: "commit-" + olderCommit.sha,
    title: olderCommit.title,
    detail: olderCommit.author + " · " + olderCommit.date,
    sha: olderCommit.sha,
    current: true,
    pinned: true,
    mark: "Current",
    active,
  };
  const page = commits.map((commit) => ({ ...commit, current: false }));
  return (
    <>
      <section className="fo-ref-group">
        <PanelList label="Open commit" rows={[pinned]} />
      </section>
      <DayGroups rows={page} draw={(commit) => commitRow(commit, false)} />
    </>
  );
}

/** History's placeholder row, in the row's shape: a title, a line, a SHA. */
export const waitingCommitRow: PanelRow = { ...waitingRow, sha: "" };
