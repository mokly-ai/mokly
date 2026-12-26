import type { ArtboardViewport } from "../../../parts/artboards.js";
import type { NavNode } from "../../../parts/nav.js";
import type { CatalogueTag } from "../../../parts/tags.js";
import {
  CANVAS_PAGES,
  type CanvasDestination,
} from "../../parts/destinations.js";
import { CANVAS_ENTRIES } from "../../parts/entries.js";
import { WelcomeBrowse } from "../../parts/inspect_welcome.js";
import { CANVAS_CHANGES } from "../../parts/nav_rows.js";
import { CanvasShell } from "../../parts/shell.js";
import { FITS, WELCOME_VIEW, welcomeFrames } from "../../parts/sketches.js";
import { CanvasStage } from "../../parts/stage.js";

import { taggedRows, titledRows } from "./tagged_rows.js";
import { tagFilterPage } from "./tags.js";

interface SearchState {
  active?: CatalogueTag | undefined;
  /** The search is closed, and the catalogue sheet stays open on a phone. */
  closed?: boolean | undefined;
  design: CanvasDestination;
  picker?: boolean | undefined;
  rows?: readonly NavNode[] | undefined;
  value?: string | undefined;
  viewport: ArtboardViewport;
}

/**
 * Welcome in Current while the search is open: no artboard shows another mode
 * with the search, so the other modes are pictures.
 */
const SEARCHED = { mode: "current", destinations: {} } as const;

/**
 * Welcome on the overview with the catalogue's search open over the rows that
 * its query keeps. On a phone, the catalogue sheet is open, because the
 * search stands in it.
 */
function WelcomeSearch({
  active,
  closed = false,
  design,
  picker = false,
  rows,
  value,
  viewport,
}: SearchState) {
  const entry = CANVAS_ENTRIES.welcome;
  return (
    <CanvasShell
      catalogue={{
        filter: "all",
        activeKey: "welcome",
        rows,
        changes: CANVAS_CHANGES,
        search: closed
          ? undefined
          : { value, activeTag: active, pickerOpen: picker },
      }}
      compactZoom={FITS.phone}
      design={design}
      entry={entry}
      panel={
        <WelcomeBrowse
          activeTag={active}
          comparison={closed ? undefined : SEARCHED}
        />
      }
      sheet="catalogue"
      tab="browse"
      viewport={viewport}
      zoom={FITS.welcome}
    >
      <CanvasStage
        entry={entry}
        frames={welcomeFrames()}
        view={WELCOME_VIEW}
        zoom={FITS.welcome}
      />
    </CanvasShell>
  );
}

/**
 * The search with no query over the whole catalogue, or with the query
 * `welcome`, which keeps Welcome alone.
 */
export function SearchArtboard({
  query = false,
  viewport,
}: {
  query?: boolean;
  viewport: ArtboardViewport;
}) {
  return (
    <WelcomeSearch
      design={query ? CANVAS_PAGES.searchQuery : CANVAS_PAGES.searchField}
      rows={query ? titledRows("Welcome") : undefined}
      value={query ? "welcome" : undefined}
      viewport={viewport}
    />
  );
}

/**
 * The catalogue after the search closes: the whole catalogue in All, which on
 * a phone stands in its open sheet.
 */
export function ClosedSearchArtboard({
  viewport,
}: {
  viewport: ArtboardViewport;
}) {
  return (
    <WelcomeSearch
      closed
      design={CANVAS_PAGES.searchClosed}
      viewport={viewport}
    />
  );
}

/**
 * The search that enters a tag or opens the tag picker: the field holds
 * `tag:<tag>`, the picker under it marks that tag's chip, the catalogue in
 * All keeps only the rows that match, and Browse's Tags row reads the same
 * tag. Without a tag, the field is empty and the catalogue whole.
 */
export function TagSearchArtboard({
  active,
  picker,
  viewport,
}: {
  active?: CatalogueTag | undefined;
  picker: boolean;
  viewport: ArtboardViewport;
}) {
  return (
    <WelcomeSearch
      active={active}
      design={tagFilterPage(active, picker)}
      picker={picker}
      rows={active === undefined ? undefined : taggedRows(active)}
      value={active === undefined ? undefined : `tag:${active}`}
      viewport={viewport}
    />
  );
}
