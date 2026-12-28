import type { Viewport } from "@mokly/mokly";

import type { PaletteTab } from "../../../fixtures/command-palette";
import {
  paletteQueries,
  paletteTabPaths,
} from "../../../fixtures/command-palette";
import { failureReference } from "../../../fixtures/product-states";
import { sydneyThread, threads } from "../../../fixtures/threads";
import { viewerCatalogue } from "../../../fixtures/viewer-catalogue";
import { useMockupRenderContext } from "../../../render-context";
import { Action, Pending, StateMessage } from "../page-parts";

import { PaletteScreen } from "./palette-frame";
import {
  PaletteArchived,
  PaletteGroup,
  PaletteLooseRefs,
  PaletteThreads,
  waitingRow,
} from "./palette-groups";
import {
  CommitGroups,
  historyViewers,
  OlderCommitGroups,
  UploadGroups,
  waitingCommitRow,
} from "./palette-history";
import { actionRow, paletteActions, screenRows } from "./palette-rows";
import type { PanelRow } from "./panel-rows";

/**
 * The situations that the palette's drawings show. `search` types the query
 * of its tab. `empty` types a query that nothing matches, except on History,
 * where it is a branch with no earlier commit. History also draws `older`, a
 * commit older than its page, and `uploads`, a project with no GitHub link.
 */
export type PaletteState =
  "default" | "search" | "empty" | "loading" | "error" | "older" | "uploads";

/** The drawing of one tab in one situation. */
function screenPath(tab: PaletteTab, state: PaletteState): string {
  const path = paletteTabPaths[tab];
  return state === "default" ? path : path + "/" + state;
}

/** The threads that the drawn search finds, by a word of their title. */
const foundThreads = threads.filter(({ title }) =>
  title
    .toLowerCase()
    .split(" ")
    .some((word) => word.startsWith(paletteQueries.search)),
);

/** The query that a drawing types in the field. */
function queryOf(tab: PaletteTab, state: PaletteState): string {
  if (state === "empty" && tab !== "history") return paletteQueries.noMatch;
  if (state !== "search") return "";
  return tab === "screens" ? paletteQueries.screens : paletteQueries.search;
}

/** What a search that matches nothing says, for the open tab. */
const noMatch: Readonly<Record<PaletteTab, { title: string; line: string }>> = {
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

/** The tab's body while its read runs: one placeholder row in each group. */
function Waiting({ tab }: { tab: PaletteTab }) {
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
function Failed({ tab }: { tab: PaletteTab }) {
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

/** The rows of All with an empty field, and with the search's query. */
function AllRows({ search, active }: { search: boolean; active: boolean }) {
  const { colorScheme } = useMockupRenderContext();
  const actions = paletteActions(colorScheme).flatMap((group) => group.actions);
  if (search) {
    const copy = actions.find((action) => action.id === "copy-link");
    const account = screenRows().filter((row) => row.id === "screen-account");
    return (
      <>
        <PaletteThreads
          rows={foundThreads}
          active={active ? foundThreads[0]?.id : undefined}
        />
        <PaletteGroup label="Screens" rows={account} />
        {copy && <PaletteGroup label="Actions" rows={[actionRow(copy)]} />}
      </>
    );
  }
  const changed = screenRows().filter((row) =>
    viewerCatalogue.screens.some(
      (screen) => "screen-" + screen.path === row.id && screen.changed,
    ),
  );
  return (
    <>
      <PaletteThreads
        rows={threads.slice(0, 3)}
        active={active ? threads[0]?.id : undefined}
      />
      <PaletteGroup label="Changed screens" rows={changed} />
      <PaletteGroup
        label="Actions"
        rows={actions.slice(0, 4).map((action) => actionRow(action))}
      />
    </>
  );
}

/** The loaded body of one tab. `active` says whether the keys are on a row. */
function TabRows({
  tab,
  search,
  active,
}: {
  tab: PaletteTab;
  search: boolean;
  active: boolean;
}) {
  const { colorScheme } = useMockupRenderContext();
  if (tab === "all") return <AllRows search={search} active={active} />;
  if (tab === "threads")
    return search ? (
      <>
        <PaletteThreads
          rows={foundThreads}
          active={active ? foundThreads[0]?.id : undefined}
        />
        <PaletteArchived />
      </>
    ) : (
      <>
        <PaletteThreads main active={active ? sydneyThread.id : undefined} />
        <PaletteLooseRefs />
      </>
    );
  if (tab === "history") return <CommitGroups active={active} />;
  if (tab === "screens") {
    const rows = screenRows(active ? viewerCatalogue.current : undefined);
    return (
      <PaletteGroup
        label={viewerCatalogue.section}
        name
        rows={
          search
            ? rows
                .filter((row) => row.id === "screen-account")
                .map((row): PanelRow =>
                  row.waiting ? row : { ...row, active },
                )
            : rows
        }
      />
    );
  }
  return paletteActions(colorScheme).map((group, index) => (
    <PaletteGroup
      key={group.label}
      label={group.label}
      rows={group.actions.map((action, row) =>
        actionRow(action, active && index === 0 && row === 0),
      )}
    />
  ));
}

/**
 * The palette open on one tab in one situation. A desktop's field takes the
 * focus as the palette opens, so the keys are on a row: the Current row on
 * Threads, History and Screens, and the first row elsewhere. A phone's sheet
 * leaves the field unfocused, so no row is active.
 */
export function PaletteTabScreen({
  tab,
  state,
  viewport,
}: {
  tab: PaletteTab;
  state: PaletteState;
  viewport: Viewport;
}) {
  const listed = state !== "empty" && state !== "loading" && state !== "error";
  const active = listed && viewport === "desktop";
  const beneath =
    tab === "history" &&
    (state === "default" || state === "older" || state === "uploads")
      ? historyViewers[state]
      : undefined;
  return (
    <PaletteScreen
      screen={screenPath(tab, state)}
      tab={tab}
      query={queryOf(tab, state)}
      viewport={viewport}
      rowActive={active}
      {...(beneath === undefined ? {} : { beneath })}
    >
      {state === "loading" ? (
        <Waiting tab={tab} />
      ) : state === "error" ? (
        <Failed tab={tab} />
      ) : state === "empty" && tab !== "history" ? (
        <StateMessage title={noMatch[tab].title}>
          {noMatch[tab].line}
        </StateMessage>
      ) : state === "empty" ? (
        <StateMessage
          title="No earlier commits"
          icon="branch"
          action={
            <Action
              instance="palette-history-threads"
              label="Choose another thread"
              to={paletteTabPaths.threads}
              tone="primary"
              size="md"
            />
          }
        />
      ) : state === "older" ? (
        <OlderCommitGroups active={active} />
      ) : state === "uploads" ? (
        <UploadGroups active={active} />
      ) : (
        <TabRows tab={tab} search={state === "search"} active={active} />
      )}
    </PaletteScreen>
  );
}
