import type { Viewport } from "@mokly/mokly";

import type { PaletteTab } from "../../../fixtures/command-palette";
import {
  paletteQueries,
  paletteTabPaths,
} from "../../../fixtures/command-palette";
import { sydneyThread, threads } from "../../../fixtures/threads";
import { viewerCatalogue } from "../../../fixtures/viewer-catalogue";
import { useMockupRenderContext } from "../../../render-context";
import { Action, StateMessage } from "../page-parts";

import { PaletteScreen } from "./palette-frame";
import {
  PaletteArchived,
  PaletteGroup,
  PaletteLooseRefs,
  PaletteThreads,
} from "./palette-groups";
import {
  CommitGroups,
  historyViewers,
  OlderCommitGroups,
  UploadGroups,
} from "./palette-history";
import { actionRow, paletteActions, screenRows } from "./palette-rows";
import { Failed, NoReferences, noMatch, Waiting } from "./palette-states";
import type { PanelRow } from "./panel-rows";

/**
 * The situations that the palette's drawings show. `search` types the query
 * of its tab. `empty` types a query that nothing matches, except on History,
 * where it is a branch with no earlier commit. History also draws `older`, a
 * commit older than its page, and `uploads`, a project with no GitHub link.
 * Threads also draws `no-branches`, a project whose repository Mokly has not
 * seen.
 */
export type PaletteState =
  | "default"
  | "search"
  | "empty"
  | "loading"
  | "error"
  | "older"
  | "uploads"
  | "no-branches";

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
  const listed = !["empty", "loading", "error", "no-branches"].includes(state);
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
      ) : state === "no-branches" ? (
        <NoReferences />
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
