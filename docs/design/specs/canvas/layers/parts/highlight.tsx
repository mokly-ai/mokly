import type { ArtboardViewport } from "../../../parts/artboards.js";
import type {
  DepictedView,
  HighlightRegion,
  PreviewRegions,
} from "../../../parts/depicted_view.js";
import { CANVAS_ENTRIES } from "../../parts/entries.js";
import { shownFrames } from "../../parts/inspect_layers.js";
import { WelcomeInspect } from "../../parts/inspect_welcome.js";
import { WELCOME_INSTANCES } from "../../parts/instance_records.js";
import { instanceLabel, type SketchBox } from "../../parts/instances.js";
import { WELCOME_LAYERS } from "../../parts/layer_screens.js";
import type { LayerNode } from "../../parts/layers.js";
import { useOpeningFrame } from "../../parts/picked_frames.js";
import { ScreenSelection } from "../../parts/selection_stage.js";
import { CanvasShell } from "../../parts/shell.js";
import {
  FITS,
  welcomeFrames,
  welcomeHighlighted,
} from "../../parts/sketches.js";
import { CanvasStage } from "../../parts/stage.js";

import { LAYERS_PAGES as L } from "./destinations.js";

/** The gap between the Toolbar's Actions in a row of a desktop sketch. */
const ACTION_GAP = 6;

/** The component rows that a row holds, without the rows inside them. */
function heldComponents(node: LayerNode): LayerNode[] {
  return node.children.flatMap((child) =>
    child.kind === "component" ? [child] : heldComponents(child),
  );
}

/** At least one region, as a preview's highlight holds. */
function regions(list: readonly HighlightRegion[]): PreviewRegions {
  const [first, ...rest] = list;
  if (first === undefined) throw new Error("A highlight marks an instance.");
  return [first, ...rest];
}

/**
 * Welcome's highlight at the nested depth of its Toolbar, as the explorer
 * contract draws it while a nested Action is selected: the masks cut out
 * the Toolbar's two Actions, the component rows that the Toolbar's row
 * holds in the Layers tree, each region with the label that names it, while
 * the rest of the page dims. A phone frame marks each at its instance
 * record's box, and a desktop frame stands them in one row, as the desktop
 * sketch lays out the Toolbar's Actions.
 */
export function welcomeNestedHighlight(): DepictedView {
  const records = heldComponents(WELCOME_LAYERS.toolbar).map((node) => {
    const record = Object.values(WELCOME_INSTANCES).find(
      (instance) => instance.page === node.to,
    );
    if (record === undefined) throw new Error(`No record of ${node.name}.`);
    return record;
  });
  let x = records[0]?.box.x ?? 0;
  const inRow = (box: SketchBox): SketchBox => {
    const placed = { ...box, x, y: records[0]?.box.y ?? box.y };
    x += box.width + ACTION_GAP;
    return placed;
  };
  return {
    highlight: "on",
    regions: {
      desktop: regions(
        records.map((record) => ({
          box: inRow(record.box),
          label: instanceLabel(record),
        })),
      ),
      mobile: regions(
        records.map((record) => ({
          box: record.box,
          label: instanceLabel(record),
        })),
      ),
    },
  };
}

/**
 * Welcome on Inspect at 100%, panned onto Mobile · Light, with nothing
 * selected, after Browse turned Highlight components on: the masks and the
 * labels stay on Welcome's outermost components. The reader opened the
 * Toolbar's row in the Layers tree, which selects nothing, so the highlight
 * keeps its depth. The row of the Toolbar's first Action opens its
 * selection under the highlight; every other row and label opens its
 * canonical selection. On a phone, the Inspect sheet holds the tree under
 * the highlighted frame that the phone opens on.
 */
export function HighlightInspect({ viewport }: { viewport: ArtboardViewport }) {
  const entry = CANVAS_ENTRIES.welcome;
  const frames = welcomeFrames();
  const opening = useOpeningFrame(frames);
  return (
    <CanvasShell
      catalogue={{ filter: "all", activeKey: "welcome" }}
      compactZoom={FITS.phone}
      design={L.layersHighlight}
      entry={entry}
      panel={
        <WelcomeInspect
          design={L.layersHighlight}
          frames={shownFrames(frames, viewport)}
          openRows={[WELCOME_LAYERS.toolbar]}
          rowLinks={new Map([[WELCOME_LAYERS.primary, L.layersNested]])}
        />
      }
      sheet="panel"
      tab="inspect"
      viewport={viewport}
      zoom={100}
    >
      <CanvasStage
        entry={entry}
        frames={frames}
        pan="end"
        picked={opening}
        view={welcomeHighlighted()}
        zoom={100}
      />
    </CanvasShell>
  );
}

/**
 * The Toolbar's first Action selected on Mobile · Light from its Layers row
 * while Highlight components is on: the highlight moves to the Toolbar's two
 * Actions, the selection's outline marks the first, the tree opens its path
 * and its own row, and the details open at the Selection section. On a
 * phone, the Inspect sheet at its first height holds the tree and the
 * selection, and the canvas pans the selection, its tags, and the label of
 * the second Action above the sheet. Once the reader closes the sheet, the
 * canvas keeps that pan and shows the selection under the highlight, and
 * the pill above the dock names it. A desktop shows the same Inspect in both
 * states.
 */
export function NestedHighlight({
  closed = false,
  viewport,
}: {
  /** The phone's Inspect sheet is closed. */
  closed?: boolean;
  viewport: ArtboardViewport;
}) {
  const instance = WELCOME_INSTANCES.primary;
  const design = closed ? L.layersNestedClosed : L.layersNested;
  return (
    <ScreenSelection
      catalogue={{ filter: "all", activeKey: "welcome" }}
      design={design}
      entry={CANVAS_ENTRIES.welcome}
      frames={welcomeFrames()}
      instance={instance}
      panel={
        <WelcomeInspect
          design={design}
          initial="selection"
          selected="primary"
        />
      }
      sheet={closed ? undefined : "panel"}
      sheetPan={closed ? "kept" : undefined}
      view={welcomeNestedHighlight()}
      viewport={viewport}
    />
  );
}
