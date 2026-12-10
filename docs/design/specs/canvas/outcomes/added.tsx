import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardVariant,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import { DetailsChanges } from "../parts/changes.js";
import { DETAILS_VIEW, detailsFrames } from "../parts/changes_sketches.js";
import { CANVAS_PAGES, type CanvasDestination } from "../parts/destinations.js";
import { CANVAS_ENTRIES } from "../parts/entries.js";
import { DetailsBrowse, DetailsInspect } from "../parts/inspect_details.js";
import { shownFrames } from "../parts/inspect_layers.js";
import {
  DETAILS_INSTANCES,
  type DetailsInstanceId,
} from "../parts/instance_records.js";
import { canvasChangesMetadata } from "../parts/metadata.js";
import type { PanelTab } from "../parts/panel.js";
import { ScreenSelection } from "../parts/selection_stage.js";
import { CanvasShell, type CanvasSheet } from "../parts/shell.js";
import { FITS } from "../parts/sketches.js";
import { CanvasStage } from "../parts/stage.js";

/**
 * Each state of the added entry with nothing selected: its artboard, its
 * tab, and the sheet that a phone shows open, if any.
 */
const ADDED_STATES = {
  browse: { design: CANVAS_PAGES.added, tab: "browse", sheet: undefined },
  changes: {
    design: CANVAS_PAGES.addedChanges,
    tab: "changes",
    sheet: "panel",
  },
  inspect: {
    design: CANVAS_PAGES.addedInspect,
    tab: "inspect",
    sheet: undefined,
  },
  "inspect-sheet": {
    design: CANVAS_PAGES.addedInspectSheet,
    tab: "inspect",
    sheet: "panel",
  },
} as const satisfies Record<
  string,
  { design: CanvasDestination; tab: PanelTab; sheet: CanvasSheet | undefined }
>;

/** A state of the added entry with nothing selected. */
type AddedState = keyof typeof ADDED_STATES;

/**
 * Details, which the canonical branch added, as four frames: on Browse or
 * on Inspect with nothing selected and the catalogue in All, or on the
 * Changes tab with the catalogue in the Changes filter, whose rows keep the
 * tab. On a phone, the compact layout, with the Changes sheet open on the
 * Changes tab; on Inspect, the sheet is closed, as after the reader closed
 * it, and the dock names Inspect, or the sheet is open, as the dock opens
 * it again.
 */
function Added({
  state,
  viewport,
}: {
  state: AddedState;
  viewport: ArtboardViewport;
}) {
  const entry = CANVAS_ENTRIES.details;
  const { design, sheet, tab } = ADDED_STATES[state];
  const changes = tab === "changes";
  const frames = detailsFrames();
  return (
    <CanvasShell
      catalogue={
        changes
          ? {
              filter: "changes",
              activeKey: "details",
              targets: { welcome: CANVAS_PAGES.changesCurrent },
            }
          : { filter: "all", activeKey: "details" }
      }
      compactZoom={FITS.phone}
      design={design}
      entry={entry}
      panel={
        tab === "changes" ? (
          <DetailsChanges />
        ) : tab === "inspect" ? (
          <DetailsInspect
            design={design}
            frames={shownFrames(frames, viewport)}
          />
        ) : (
          <DetailsBrowse />
        )
      }
      sheet={sheet}
      tab={tab}
      viewport={viewport}
      zoom={FITS.welcome}
    >
      <CanvasStage
        entry={entry}
        frames={frames}
        view={DETAILS_VIEW}
        zoom={FITS.welcome}
      />
    </CanvasShell>
  );
}

/**
 * Details with one of its instances selected on Mobile · Light, as its
 * Layers tree selects it: the canvas zoomed onto that frame draws the
 * selection, the tree marks its row, and the details open at the Selection
 * section.
 */
function Selected({
  instance: id,
  viewport,
}: {
  instance: DetailsInstanceId;
  viewport: ArtboardViewport;
}) {
  const instance = DETAILS_INSTANCES[id];
  return (
    <ScreenSelection
      catalogue={{ filter: "all", activeKey: "details" }}
      entry={CANVAS_ENTRIES.details}
      frames={detailsFrames()}
      instance={instance}
      panel={
        <DetailsInspect
          design={instance.page}
          initial="selection"
          selected={id}
        />
      }
      view={DETAILS_VIEW}
      viewport={viewport}
    />
  );
}

/** A saved state that selects one of Details' instances. */
function selected(
  id: DetailsInstanceId,
  title: string,
  description: string,
): ArtboardVariant {
  return {
    colorSchemes: canvasChangesMetadata.colorSchemes,
    description,
    desktop: <Selected instance={id} viewport="desktop" />,
    mobile: <Selected instance={id} viewport="mobile" />,
    slug: id,
    title,
  };
}

export const canvasAddedScreen = defineScreen({
  ...canvasChangesMetadata,
  description:
    "Details, which the branch added: its section names it Added, and the right panel has Browse, Inspect, and Changes. On a phone, the compact layout with the dock.",
  ...artboardStates(
    {
      state: "browse",
      title: "Browse",
      desktop: <Added state="browse" viewport="desktop" />,
      mobile: <Added state="browse" viewport="mobile" />,
    },
    [
      {
        colorSchemes: canvasChangesMetadata.colorSchemes,
        description:
          "The Changes tab of an added entry: its place among the branch's changes, the current version alone, and Current, the one mode it offers. On a phone, the Changes sheet is open.",
        desktop: <Added state="changes" viewport="desktop" />,
        mobile: <Added state="changes" viewport="mobile" />,
        slug: "changes",
        title: "Changes",
      },
      {
        colorSchemes: canvasChangesMetadata.colorSchemes,
        description:
          "Details on Inspect with nothing selected: the Layers tree lists the page of the first shown frame at its default depth, above the Selection hint and the folded Props and Usage. On a phone, the reader closed the Inspect sheet, and the dock still names Inspect, so a tap on the page still selects.",
        desktop: <Added state="inspect" viewport="desktop" />,
        mobile: <Added state="inspect" viewport="mobile" />,
        slug: "inspect",
        title: "Inspect",
      },
      {
        colorSchemes: canvasChangesMetadata.colorSchemes,
        description:
          "Details on Inspect with nothing selected and the Inspect sheet open on a phone, as the dock opens it again: the Layers tree lists the page of the shown frame at its default depth, above the Selection hint and the folded Props and Usage. The sheet's close returns to the closed sheet. A desktop shows the same Inspect.",
        desktop: <Added state="inspect-sheet" viewport="desktop" />,
        mobile: <Added state="inspect-sheet" viewport="mobile" />,
        slug: "inspect-sheet",
        title: "Inspect sheet",
      },
      selected(
        "welcome",
        "Action · welcome",
        "Details' own Action, which returns to Welcome, selected from its Layers tree.",
      ),
      selected(
        "toolbar",
        "Toolbar · toolbar",
        "Details' Toolbar selected, with its padding on all four sides.",
      ),
      selected(
        "primary",
        "Action · primary",
        "The Toolbar's first Action selected, an instance nested in Details' Toolbar.",
      ),
      selected(
        "secondary",
        "Action · secondary",
        "The Toolbar's second Action selected, an instance nested in Details' Toolbar.",
      ),
    ],
  ),
  slug: "added",
  rationale:
    "An added entry has no version before, so Changes offers it only in Current and says why, while the stepper still steps through the branch's changes.",
  title: "Added entry",
});
