import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import { CANVAS_ENTRIES } from "../parts/entries.js";
import { shownFrames } from "../parts/inspect_layers.js";
import { WelcomeInspect } from "../parts/inspect_welcome.js";
import { CanvasShell } from "../parts/shell.js";
import { FITS, WELCOME_VIEW, welcomeFrames } from "../parts/sketches.js";
import { CanvasStage } from "../parts/stage.js";

import { LAYERS_PAGES as L } from "./parts/destinations.js";
import { HighlightInspect, NestedHighlight } from "./parts/highlight.js";
import { LoadingInspect, LoadingSelected } from "./parts/loading.js";
import { layersMetadata } from "./parts/metadata.js";

/**
 * Welcome's four frames on Inspect with nothing selected: the Layers tree at
 * the top lists the page of the first shown frame at its default depth, and
 * the details under it hold the Selection hint and the folded Props and
 * Usage. On a phone, the expanded Inspect sheet lists the page of the frame
 * that the compact form shows, or, once the reader closes the sheet, the
 * dock names Inspect over the canvas.
 */
function Default({
  closed = false,
  viewport,
}: {
  /** The phone's Inspect sheet is closed. */
  closed?: boolean;
  viewport: ArtboardViewport;
}) {
  const entry = CANVAS_ENTRIES.welcome;
  const frames = welcomeFrames();
  const design = closed ? L.layersDefaultClosed : L.layersDefault;
  return (
    <CanvasShell
      catalogue={{ filter: "all", activeKey: "welcome" }}
      compactZoom={FITS.phone}
      design={design}
      entry={entry}
      expanded={!closed}
      panel={
        <WelcomeInspect
          design={design}
          frames={shownFrames(frames, viewport)}
        />
      }
      sheet={closed ? undefined : "panel"}
      tab="inspect"
      viewport={viewport}
      zoom={FITS.welcome}
    >
      <CanvasStage
        entry={entry}
        frames={frames}
        view={WELCOME_VIEW}
        zoom={FITS.welcome}
      />
    </CanvasShell>
  );
}

export const layersDefaultScreen = defineScreen({
  ...layersMetadata,
  description:
    "Inspect with nothing selected: the Layers tree at the top lists the page of Desktop · Light, the first shown frame, at its default depth. Only the rows that hold a component stand open, so the paths down to Welcome's outermost components show, the View details Action and the Toolbar, and each row opens its selection. The details below hold the Selection hint, Props, and Usage. On a phone, the expanded Inspect sheet lists the page of the shown frame.",
  ...artboardStates(
    {
      state: "default",
      title: "Default depth",
      desktop: <Default viewport="desktop" />,
      mobile: <Default viewport="mobile" />,
    },
    [
      {
        colorSchemes: layersMetadata.colorSchemes,
        description:
          "Inspect with nothing selected after the reader closes the Inspect sheet on a phone: the dock still names Inspect, so a tap on the page still selects, and the dock opens the sheet again. A desktop shows the same Inspect as the default depth.",
        desktop: <Default closed viewport="desktop" />,
        mobile: <Default closed viewport="mobile" />,
        slug: "closed",
        title: "Sheet closed",
      },
      {
        colorSchemes: layersMetadata.colorSchemes,
        description:
          "Inspect at 100% after Browse turned Highlight components on: the masks and the labels stay on Welcome's outermost components, and each label selects its component. The reader opened the Toolbar's row in the Layers tree, which shows the Toolbar's two Actions and selects nothing, so the highlight keeps its depth. On a phone, the Inspect sheet holds the tree under the highlighted frame.",
        desktop: <HighlightInspect viewport="desktop" />,
        mobile: <HighlightInspect viewport="mobile" />,
        slug: "highlight",
        title: "Highlight on",
      },
      {
        colorSchemes: layersMetadata.colorSchemes,
        description:
          "The Toolbar's first Action selected from its Layers row while Highlight components is on: the highlight moves to the Toolbar's two Actions, and the rest of the page dims. On Mobile · Light, the selection's name tag takes the place of the first Action's label. On the phone frames, the label Action · secondary stands below the second Action, because the selected Action above it would hide it. The size tag keeps its place. The tree opens the Action's path and its own row, and the details open at the Selection section. On a phone, the Inspect sheet at its first height holds the tree and the selection, and the canvas pans the selected Action, its tags, and the label Action · secondary above the sheet.",
        desktop: <NestedHighlight viewport="desktop" />,
        mobile: <NestedHighlight viewport="mobile" />,
        slug: "highlight-nested",
        title: "Nested Action under the highlight",
      },
      {
        colorSchemes: layersMetadata.colorSchemes,
        description:
          "The same nested Action selected after the reader closes the Inspect sheet on a phone: the canvas keeps its pan and shows the selected first Action under the highlight, with the selection's name tag in the place of its label, and the size tag below it. The label Action · secondary stands below the second Action, because the selected Action above it would hide it. The pill above the dock names the selection, and the pill and the dock open the sheet again. A desktop shows the same Inspect as the nested Action under the highlight.",
        desktop: <NestedHighlight closed viewport="desktop" />,
        mobile: <NestedHighlight closed viewport="mobile" />,
        slug: "highlight-nested-closed",
        title: "Nested Action with the sheet closed",
      },
      {
        colorSchemes: layersMetadata.colorSchemes,
        description:
          "Inspect right after it opens, with nothing selected, while each frame's element details load: the Layers tree lists the component rows alone, closed, and its head reads Loading element details… below the count line. The Selection section reads the same line above its hint. A click on a component selects it at once. On a phone, the Inspect sheet at its first height lists the page of the shown frame.",
        desktop: <LoadingInspect viewport="desktop" />,
        mobile: <LoadingInspect viewport="mobile" />,
        slug: "loading",
        title: "Element details loading",
      },
      {
        colorSchemes: layersMetadata.colorSchemes,
        description:
          "The View details Action selected on Mobile · Light while the element details load: the click selects the Action at once, and the Layers tree lists the component rows alone with the Action's row marked. The Selection section shows the Action's head, then Loading element details…, then its props, size, box model, and source. On a phone, the Inspect sheet at its first height holds the tree and the selection, below the selected Action and its tags.",
        desktop: <LoadingSelected viewport="desktop" />,
        mobile: <LoadingSelected viewport="mobile" />,
        slug: "loading-selected",
        title: "View details selected while details load",
      },
    ],
  ),
  slug: "default",
  rationale:
    "The default depth shows a page's outermost components, as the Components section showed its top instances, and keeps every other element one row away.",
  title: "Default depth",
});
