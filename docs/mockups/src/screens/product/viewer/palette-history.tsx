import type {
  CommitRecord,
  UploadRecord,
} from "../../../fixtures/commit-history";
import {
  commits,
  currentCommit,
  currentUpload,
  historyBranch,
  historyDays,
  newestCommit,
  olderCommit,
  uploads,
  uploadsBranch,
} from "../../../fixtures/commit-history";

import type { LatestCommit } from "./latest-offer";
import type { PaletteViewer } from "./palette-frame";
import { PaletteGroup, waitingRow } from "./palette-groups";
import { PanelList } from "./panel-rows";
import type { LoadedPanelRow, PanelRow } from "./panel-rows";
import { viewerDestination } from "./viewer-destinations";

/**
 * The History tab of the command palette: the commits of the open branch by
 * day, newest first, or the uploads of a project with no GitHub link in the
 * same shape. A row has no dot and names no state but one failure, at its
 * end in the danger tone.
 */

/**
 * Where a row leads: the drawing of its own project, branch and commit, or
 * nowhere where no drawing shows that commit, so the row is no link.
 */
function rowTarget(
  branch: typeof historyBranch | typeof uploadsBranch,
  sha: string,
): { to?: string } {
  const to = viewerDestination({ ...branch, commit: sha });
  return to === undefined ? {} : { to };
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
    ...rowTarget(historyBranch, commit.sha),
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
    ...rowTarget(uploadsBranch, upload.sha),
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

/**
 * The newest commit of History's branch, newer than every commit that the
 * stage shows in these drawings: its build runs, so the bar offers it as
 * getting ready.
 */
export const historyOffer: LatestCommit = {
  sha: newestCommit.sha,
  state: "waiting",
};

/** The viewer of History's branch at one commit, with the offer. */
function branchViewer(commit: string): PaletteViewer {
  return {
    subject: {
      label: historyBranch.reference,
      meta: { sha: commit },
      kind: "branch",
      latest: historyOffer,
    },
    access: "start",
    close: viewerDestination({ ...historyBranch, commit }),
  };
}

/**
 * The viewer beneath each History drawing that lists rows: the branch at
 * the commit that its Current row names. An unlinked project has no
 * repository to push to, so its reader adds no thread and has no Agent tab,
 * and keeps Comments.
 */
export const historyViewers = {
  default: branchViewer(currentCommit.sha),
  older: branchViewer(olderCommit.sha),
  uploads: {
    subject: {
      label: uploadsBranch.reference,
      meta: { sha: currentUpload.sha },
      kind: "branch",
    },
    access: "none",
    commentsTab: true,
    close: viewerDestination({ ...uploadsBranch, commit: currentUpload.sha }),
  },
} as const satisfies Record<string, PaletteViewer>;
