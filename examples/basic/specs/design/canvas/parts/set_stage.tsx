import type { ReactNode } from "react";

import type { ArtboardViewport } from "../../parts/artboards.js";
import type { DepictedView } from "../../parts/depicted_view.js";

import type { CatalogueView } from "./catalogue.js";
import type { CompareMode } from "./changes_sketches.js";
import type { CanvasDestination } from "./destinations.js";
import type { CanvasEntry } from "./entries.js";
import type { CanvasFrameSpec } from "./frames.js";
import type { CanvasInstance } from "./instances.js";
import type { PanelTab } from "./panel.js";
import { SelectionPill, type DrawnSelection } from "./selection.js";
import type { SheetPan } from "./sheet_pan.js";
import { CanvasShell, type CanvasSheet } from "./shell.js";
import type { SetFit } from "./sketches.js";
import { CanvasStage } from "./stage.js";

/** What the reader selected on a variant set: a frame, or an instance on one. */
type SetSelection = { frame: CanvasFrameSpec } | { instance: CanvasInstance };

/**
 * A component opened as its variant set: its own example's frames and its
 * saved variants' frames at the set's fitted zoom, and the tab's body that
 * the caller gives. A selected frame draws its corners and size, and a
 * selected instance draws its selection on its frame on Inspect; the frame
 * that holds a drawn selection lights its label. Browse keeps an instance's
 * selection without drawing it. The compact form shows the whole set at the
 * set's compact zoom until a selection picks a frame, and then that frame
 * alone at the zoom that fits it, with the frame picker, the pill of a
 * selected instance on Inspect, and the open sheet that the state asks for,
 * with the canvas panned above the sheet. On the Changes tab, the frames
 * keep the compare mode that the state shows.
 */
export function VariantSetArtboard({
  catalogue,
  compare,
  design,
  entry,
  expanded,
  fit,
  frames,
  panel,
  selection,
  sheet,
  sheetPan,
  tab,
  view,
  viewport,
}: {
  catalogue: CatalogueView;
  /** The compare mode that the frames show; Current by default. */
  compare?: CompareMode | undefined;
  design: CanvasDestination;
  entry: CanvasEntry;
  /** The open sheet takes its expanded height. */
  expanded?: boolean | undefined;
  /** The zooms that fit the set, on a desktop and in the compact form. */
  fit: SetFit;
  frames: readonly CanvasFrameSpec[];
  panel: ReactNode;
  selection?: SetSelection | undefined;
  sheet?: CanvasSheet | undefined;
  /** How the canvas pans otherwise than by default, on a phone. */
  sheetPan?: SheetPan | undefined;
  /** The right panel's selected tab, whose body the panel holds. */
  tab: PanelTab;
  /** The set's depicted view, where its frames render registered instances. */
  view?: DepictedView | undefined;
  viewport: ArtboardViewport;
}) {
  const frame =
    selection !== undefined && "frame" in selection
      ? selection.frame
      : undefined;
  const instance =
    selection !== undefined && "instance" in selection
      ? selection.instance
      : undefined;
  const picked = frame?.id ?? instance?.frame.id;
  // Only Inspect draws an instance's selection; the other tabs keep it.
  const drawn = tab === "inspect" ? instance : undefined;
  const marks: DrawnSelection | undefined =
    frame === undefined
      ? drawn === undefined
        ? undefined
        : { instance: drawn }
      : { frame };
  return (
    <CanvasShell
      catalogue={catalogue}
      compactZoom={picked === undefined ? fit.phoneSet : fit.phonePicked}
      design={design}
      entry={entry}
      expanded={expanded}
      panel={panel}
      pill={
        drawn === undefined ? undefined : <SelectionPill instance={drawn} />
      }
      sheet={sheet}
      tab={tab}
      viewport={viewport}
      zoom={fit.zoom}
    >
      <CanvasStage
        compare={compare}
        entry={entry}
        frames={frames}
        picked={picked}
        selection={marks}
        sheetPan={sheetPan}
        view={view}
        zoom={fit.zoom}
      />
    </CanvasShell>
  );
}
