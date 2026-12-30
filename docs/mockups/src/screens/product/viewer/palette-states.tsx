import type { PaletteTab } from "../../../fixtures/command-palette";
import { paletteTabPaths } from "../../../fixtures/command-palette";
import { failureReference } from "../../../fixtures/product-states";
import { Action, Pending, StateMessage } from "../page-parts";

import { PaletteGroup, waitingRow } from "./palette-groups";
import { waitingCommitRow } from "./palette-history";

/**
 * The palette's bodies with no rows to open: a search that matches nothing,
 * a project with no branches, a read that runs and a read that failed.
 */

/** What a search that matches nothing says, for the open tab. */
export const noMatch: Readonly<
  Record<PaletteTab, { title: string; line: string }>
> = {
  all: {
    title: "Nothing matches",
    line: "Try another word, or clear the search.",
  },
  threads: {
    title: "No thread or branch matches",
    line: "Clear the search to see every thread.",
  },
  history: {
    title: "No commit matches",
    line: "Clear the search to see this branch’s commits.",
  },
  screens: {
    title: "No screen matches",
    line: "Clear the search to see every screen.",
  },
  actions: {
    title: "No action matches",
    line: "Clear the search to see every action.",
  },
};

/** The read that the open tab waits for, which its region names. */
const waits: Readonly<Record<PaletteTab, string>> = {
  all: "Loading",
  threads: "Loading threads",
  history: "Loading history",
  screens: "Loading screens",
  actions: "Loading actions",
};

/** The failure of the open tab's read. */
const failures: Readonly<Record<PaletteTab, string>> = {
  all: "Search couldn’t load",
  threads: "Threads couldn’t load",
  history: "History couldn’t load",
  screens: "Screens couldn’t load",
  actions: "Actions couldn’t load",
};

/**
 * A project Mokly has not observed yet has no branches and no pull requests,
 * which is different from a search that matches none of them: only one of the
 * two has a search to clear. Setting publishing up is an administrator's
 * action, so only an administrator is offered it.
 */
export function NoReferences() {
  return (
    <StateMessage
      title="No branches yet"
      icon="branch"
      action={
        <Action
          instance="palette-set-up-publishing"
          label="Set up publishing"
          to="app/account/project-created/empty"
          tone="primary"
          size="md"
          icon="external"
        />
      }
    >
      Branches appear here once Mokly has seen this repository.
    </StateMessage>
  );
}

/** The tab's body while its read runs: one placeholder row in each group. */
export function Waiting({ tab }: { tab: PaletteTab }) {
  return (
    <Pending label={waits[tab]} labelMode="screen-reader-only">
      {(tab === "threads" || tab === "all") && (
        <>
          <PaletteGroup label="" waiting="6em" rows={[waitingRow]} />
          <PaletteGroup label="" waiting="9em" rows={[waitingRow]} />
        </>
      )}
      {tab !== "threads" && (
        <PaletteGroup
          label=""
          waiting="6em"
          rows={[tab === "history" ? waitingCommitRow : waitingRow]}
        />
      )}
    </Pending>
  );
}

/** The tab's body after its read failed: the failure and one retry. */
export function Failed({ tab }: { tab: PaletteTab }) {
  return (
    <StateMessage
      title={failures[tab]}
      error
      reference={failureReference}
      action={
        <Action
          instance={"palette-" + tab + "-retry"}
          label="Try again"
          to={paletteTabPaths[tab]}
          tone="primary"
          size="md"
          icon="retry"
        />
      }
    />
  );
}
