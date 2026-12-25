import {
  branches,
  listBranches,
  pullRequests,
} from "../../../fixtures/publications";
import type { PublicationRef } from "../../../fixtures/publications";
import {
  archivedThread,
  mainBranchName,
  sydneyThread as currentThread,
  threadCopy,
  threads,
} from "../../../fixtures/threads";
import type { Thread } from "../../../fixtures/threads";
import { Icon } from "../icons";
import { TextBar } from "../placeholders";

import { PanelList } from "./panel-rows";
import type { PanelRow } from "./panel-rows";
import { PersonAvatar } from "./presence-person";

/**
 * The groups of the command palette's results: a label over the rows of one
 * kind.
 */

/** One placeholder row, in the loaded row's frame, while a read runs. */
export const waitingRow: PanelRow = {
  id: "waiting",
  title: "",
  detail: "",
  waiting: true,
};

/**
 * One group: its label over its rows. The tool's own labels read in
 * uppercase mono. A `name` label is a name that a person wrote, such as a
 * branch or a catalogue section, so it keeps its own case. While a read runs,
 * `waiting` is the label's width, and the label draws as a bar.
 */
export function PaletteGroup({
  label,
  rows,
  name = false,
  waiting,
}: {
  label: string;
  rows: readonly PanelRow[];
  name?: boolean;
  waiting?: string;
}) {
  return (
    <section className="fo-ref-group">
      {waiting === undefined ? (
        <span
          className={name ? "fo-group-label fo-palette-name" : "fo-group-label"}
        >
          {label}
        </span>
      ) : (
        <span className="fo-group-label" aria-hidden="true">
          <TextBar width={waiting} />
        </span>
      )}
      <PanelList label={label || "Loading"} rows={rows} />
    </section>
  );
}

/** Where a reference that belongs to no thread leads. */
const branchDestinations = {
  destination: "app/viewer/branch",
  unpublished: "app/viewer/branch/live/starting",
} as const;

/** The branches and pull requests that belong to no thread. */
const looseRefs: readonly PublicationRef[] = [
  ...listBranches(branches).filter(
    ({ name }) =>
      name !== mainBranchName && !threads.some(({ branch }) => branch === name),
  ),
  ...pullRequests,
];

/** The default branch's row, which leads the threads as it does in the panel. */
const mainRow: PanelRow = {
  id: "main",
  title: mainBranchName,
  detail: threadCopy.palette.main,
  glyph: <Icon name="branch" />,
  to: "app/viewer/threads/empty",
};

/** One thread's row: its avatar, its title and its branch. */
function threadRow(thread: Thread, active: string | undefined): PanelRow {
  return {
    id: thread.id,
    title: thread.title,
    detail: thread.branch,
    glyph: <PersonAvatar person={thread.person} size="small" />,
    active: thread.id === active,
    ...(thread.id === currentThread.id
      ? { current: true, mark: "Current" }
      : { to: thread.to }),
  };
}

/** The group of threads that `rows` names, over the row of the active one. */
export function PaletteThreads({
  rows = threads,
  main = false,
  active,
}: {
  rows?: readonly Thread[];
  /** Whether the default branch leads the group. */
  main?: boolean;
  active?: string | undefined;
}) {
  return (
    <PaletteGroup
      label={threadCopy.title}
      rows={[
        ...(main ? [mainRow] : []),
        ...rows.map((thread) => threadRow(thread, active)),
      ]}
    />
  );
}

/** The archived threads that a search matches. Opening one restores it. */
export function PaletteArchived() {
  return (
    <PaletteGroup
      label={threadCopy.palette.archived}
      rows={[threadRow(archivedThread, undefined)]}
    />
  );
}

/**
 * The branches and pull requests that belong to no thread. Opening one adds
 * it as a thread, which its name names.
 */
export function PaletteLooseRefs() {
  return (
    <PaletteGroup
      label={threadCopy.palette.add}
      rows={looseRefs.map((ref): PanelRow => {
        const pull = ref.name.startsWith("#");
        const detail = [ref.author, ref.sha].filter((part) => part).join(" · ");
        const { destination, unpublished } = pull
          ? pullRequestDestinations
          : branchDestinations;
        return {
          id: ref.id,
          title: ref.name,
          form: pull ? "pullRequest" : "reference",
          ...(detail === "" ? {} : { detail }),
          glyph: <Icon name={pull ? "pullRequest" : "branch"} />,
          to: ref.ready ? destination : unpublished,
        };
      })}
    />
  );
}

/** Where a pull request row leads. */
const pullRequestDestinations = {
  destination: "app/viewer/pull-request",
  unpublished: "app/viewer/pull-request/live/starting",
} as const;
