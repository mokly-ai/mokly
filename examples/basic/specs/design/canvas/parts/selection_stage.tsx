import type { ReactNode } from "react";

import type { ArtboardViewport } from "../../parts/artboards.js";
import type { DepictedView } from "../../parts/depicted_view.js";

import type { CatalogueView } from "./catalogue.js";
import type { CanvasDestination } from "./destinations.js";
import type { CanvasEntry } from "./entries.js";
import type { CanvasFrameSpec } from "./frames.js";
import type { CanvasInstance } from "./instances.js";
import { SelectionPill } from "./selection.js";
import type { SheetPan } from "./sheet_pan.js";
import { CanvasShell, type CanvasSheet } from "./shell.js";
import { FITS } from "./sketches.js";
import { CanvasStage } from "./stage.js";

/**
 * A screen with one of its instances selected on its phone frame, on
 * Inspect: the canvas, zoomed onto that frame, draws the selection and
 * lights the frame's label, and the Inspect that the caller gives opens its
 * details at the Selection section. Under a highlight, the selection's name
 * tag takes the place of the instance's label on that frame. On a phone, the
 * one frame draws the selection, and the pill above the dock names it, or
 * the Inspect sheet that the caller opens holds the selection, and the
 * canvas pans the selection above the sheet.
 */
export function ScreenSelection({
  catalogue,
  design,
  entry,
  frames,
  instance,
  panel,
  sheet,
  sheetPan,
  view,
  viewport,
}: {
  catalogue: CatalogueView;
  /** The artboard; the instance's own selection by default. */
  design?: CanvasDestination | undefined;
  entry: CanvasEntry;
  frames: readonly CanvasFrameSpec[];
  instance: CanvasInstance;
  /** Inspect with the instance selected. */
  panel: ReactNode;
  /** The sheet that a phone shows open; none by default. */
  sheet?: CanvasSheet | undefined;
  /** How the canvas pans otherwise than by default, on a phone. */
  sheetPan?: SheetPan | undefined;
  view: DepictedView;
  viewport: ArtboardViewport;
}) {
  return (
    <CanvasShell
      catalogue={catalogue}
      compactZoom={FITS.phone}
      design={design ?? instance.page}
      entry={entry}
      panel={panel}
      pill={<SelectionPill instance={instance} />}
      sheet={sheet}
      tab="inspect"
      viewport={viewport}
      zoom={100}
    >
      <CanvasStage
        entry={entry}
        frames={frames}
        pan="end"
        picked={instance.frame.id}
        selection={{ instance }}
        sheetPan={sheetPan}
        view={view}
        zoom={100}
      />
    </CanvasShell>
  );
}
