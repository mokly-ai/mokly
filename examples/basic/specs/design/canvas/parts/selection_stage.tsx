import type { ReactNode } from "react";

import type { ArtboardViewport } from "../../parts/artboards.js";
import type { DepictedView } from "../../parts/depicted_view.js";

import type { CatalogueView } from "./catalogue.js";
import type { CanvasDestination } from "./destinations.js";
import type { CanvasEntry } from "./entries.js";
import type { CanvasFrameSpec } from "./frames.js";
import type { CanvasInstance } from "./instances.js";
import { SelectionPill } from "./selection.js";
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
 * the Inspect sheet that the caller opens holds the selection.
 */
export function ScreenSelection({
  catalogue,
  design,
  entry,
  expanded,
  frames,
  instance,
  panel,
  sheet,
  view,
  viewport,
}: {
  catalogue: CatalogueView;
  /** The artboard; the instance's own selection by default. */
  design?: CanvasDestination | undefined;
  entry: CanvasEntry;
  /** The open sheet takes its expanded height. */
  expanded?: boolean | undefined;
  frames: readonly CanvasFrameSpec[];
  instance: CanvasInstance;
  /** Inspect with the instance selected. */
  panel: ReactNode;
  /** The sheet that a phone shows open; none by default. */
  sheet?: CanvasSheet | undefined;
  view: DepictedView;
  viewport: ArtboardViewport;
}) {
  return (
    <CanvasShell
      catalogue={catalogue}
      compactZoom={FITS.phone}
      design={design ?? instance.page}
      entry={entry}
      expanded={expanded}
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
        selection={instance}
        view={view}
        zoom={100}
      />
    </CanvasShell>
  );
}
