import { FileText } from "lucide-react-native";

import type { CatalogueSearchEntry, CatalogueSearchKind } from "@mokly/viewer";

import { Action } from "../../components/action";
import { Pending, StateMessage } from "../../components/page-parts";
import { catalogueSearch } from "../catalogue-search";
import { Glyph } from "../glyphs";
import type { HostedCatalogue } from "../host";

import { paletteNoMatch } from "./palette-tabs";
import type { PanelRow, WaitingPanelRow } from "./panel-rows";
import { PanelList } from "./panel-rows";
import { SearchList } from "./search-list";
import type { ListField, ListGroup } from "./search-list";

/** A catalogue index, as the app reads it for a ready publication. */
type CatalogueIndex = Extract<
  HostedCatalogue,
  { kind: "publication" }
>["index"];

/**
 * What the palette can list of the open catalogue: its index once the app
 * has read it, the wait for that read, or the stage's own failures with the
 * stage's way on: Try again for a refused or failed read, a new tab for a
 * browser that keeps the catalogue's cookie out, and Reload for a version
 * failure, which the tab names as its own failure. A branch with no published catalogue has nothing to list, and the
 * live screens of an agent branch are read by the viewer alone.
 */
export type PaletteScreens =
  | { status: "ready"; index: CatalogueIndex }
  | { status: "waiting" }
  | { status: "failed"; retry: () => void }
  | { status: "blocked"; catalogueUrl: string }
  | { status: "version"; reload: () => void }
  | { status: "none"; live: boolean };

/** What a row says of its entry's kind. */
const kindWords: Readonly<Record<CatalogueSearchKind, string>> = {
  screen: "Screen",
  component: "Component",
  "use-case": "Use case",
  document: "Document",
};

/** The key of an entry's row, which no reference's row shares. */
export function screenRowId(path: string): string {
  return "screen:" + path;
}

/**
 * The rows of the entries that the catalogue's search keeps for `query`, in
 * catalogue order. A row says its entry's kind and whether it changed, and a
 * variant's title leads with its parent's. The selected entry says Current
 * and leads nowhere. Choosing any other row selects its entry. With
 * `changes`, only the entries that the Changes view keeps are listed.
 */
export function screenRows(
  index: CatalogueIndex,
  query: string,
  selected: string | undefined,
  onSelect: (path: string) => void,
  view: "all" | "changes" = "all",
): PanelRow[] {
  const titles = new Map(
    catalogueSearch(index, "").map((entry) => [entry.path, entry.title]),
  );
  const title = (entry: CatalogueSearchEntry) => {
    const parent =
      entry.variantOf === undefined ? undefined : titles.get(entry.variantOf);
    return parent === undefined ? entry.title : parent + " · " + entry.title;
  };
  return catalogueSearch(index, query, view).map((entry) => {
    const shown = {
      id: screenRowId(entry.path),
      title: title(entry),
      detail: kindWords[entry.kind] + (entry.changed ? " · Changed" : ""),
      glyph: <Glyph shape={FileText} />,
    };
    return entry.path === selected
      ? { ...shown, current: true, mark: "Current" }
      : { ...shown, onChoose: () => onSelect(entry.path) };
  });
}

/** The outermost folder of each entry under one, by its path. */
function sections(index: CatalogueIndex): Map<string, string> {
  const found = new Map<string, string>();
  const walk = (nodes: CatalogueIndex["tree"], section: string) => {
    for (const node of nodes) {
      if (node.kind === "entry") found.set(node.path, section);
      if (node.children) walk(node.children, section);
    }
  };
  for (const node of index.tree)
    if (node.kind === "folder") walk(node.children, node.title);
  return found;
}

/**
 * The Screens tab's groups: each run of rows under one outermost folder of
 * the catalogue, named by that folder's title, which keeps its case, and the
 * entries outside every folder under Screens.
 */
export function screenGroups(
  index: CatalogueIndex,
  rows: readonly PanelRow[],
): ListGroup[] {
  const of = sections(index);
  const groups: ListGroup[] = [];
  for (const row of rows) {
    const section = of.get(row.id.slice(screenRowId("").length));
    const label = section ?? "Screens";
    const last = groups.at(-1);
    if (last?.label === label) last.rows.push(row);
    else groups.push({ label, name: section !== undefined, rows: [row] });
  }
  return groups;
}

/** A screen while the index's read runs. */
const waitingScreen: WaitingPanelRow = {
  id: "waiting",
  waiting: true,
  title: "",
  detail: "",
};

/** The Screens tab while it lists no rows: its wait, failure or absence. */
export function ScreensState({ screens }: { screens: PaletteScreens }) {
  if (screens.status === "waiting" || screens.status === "ready")
    return (
      <Pending label="Loading screens" labelMode="screen-reader-only">
        <PanelList label="Screens" rows={[waitingScreen]} />
      </Pending>
    );
  // A failed read and a version failure are both the tab's own failure. The
  // stage's version headline stays the stage card's own, so the tab gives
  // its own words with the stage's way on: Try again, or Reload.
  if (screens.status === "failed" || screens.status === "version")
    return (
      <StateMessage
        title="Screens couldn’t load"
        error
        action={
          screens.status === "failed" ? (
            <Action
              label="Try again"
              tone="primary"
              size="md"
              icon="retry"
              onPress={screens.retry}
            />
          ) : (
            <Action
              label="Reload"
              tone="primary"
              size="md"
              icon="retry"
              onPress={screens.reload}
            />
          )
        }
      />
    );
  if (screens.status === "blocked")
    return (
      <StateMessage
        title="Open the catalogue in its own tab"
        error
        action={
          <Action
            label="Open catalogue in a new tab"
            tone="primary"
            size="md"
            icon="external"
            onPress={() =>
              window.open(screens.catalogueUrl, "_blank", "noopener")
            }
          />
        }
      />
    );
  return (
    <StateMessage title="No screens to search">
      {screens.live
        ? "Search this branch’s live screens in the catalogue."
        : "This branch has no published catalogue."}
    </StateMessage>
  );
}

/**
 * The command palette's Screens tab: the open catalogue's entries that its
 * search keeps, as `screenRows` gives them, with the keys of `SearchList`.
 * The selected entry's row is where the keys start.
 */
export function ScreensTab({
  screens,
  selected,
  onSelect,
  query,
  onQuery,
  field,
}: {
  screens: PaletteScreens;
  selected: string | undefined;
  onSelect: (path: string) => void;
  query: string;
  onQuery: (next: string) => void;
  field: ListField;
}) {
  const index = screens.status === "ready" ? screens.index : undefined;
  const rows = index ? screenRows(index, query, selected, onSelect) : [];
  return (
    <SearchList
      field={field}
      query={query}
      onQuery={onQuery}
      groups={index ? screenGroups(index, rows) : []}
      start={selected === undefined ? undefined : screenRowId(selected)}
      listName="Screens"
    >
      {({ listbox }) =>
        screens.status !== "ready" ? (
          <ScreensState screens={screens} />
        ) : rows.length > 0 ? (
          listbox
        ) : (
          <StateMessage title={paletteNoMatch.screens.title}>
            {paletteNoMatch.screens.line}
          </StateMessage>
        )
      }
    </SearchList>
  );
}
