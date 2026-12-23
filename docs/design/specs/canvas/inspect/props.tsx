import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import { CANVAS_PAGES } from "../parts/destinations.js";
import { CANVAS_ENTRIES } from "../parts/entries.js";
import { WelcomeInspect } from "../parts/inspect_welcome.js";
import { canvasDesignMetadata } from "../parts/metadata.js";
import { useSelectedFrame } from "../parts/picked_frames.js";
import type { SelectionTab } from "../parts/selection_section.js";
import { CanvasShell } from "../parts/shell.js";
import { FITS, WELCOME_VIEW, welcomeFrames } from "../parts/sketches.js";
import { CanvasStage } from "../parts/stage.js";

/** The artboard of the selected frame on each tab of Selection. */
const PAGES = {
  detail: CANVAS_PAGES.frameDetail,
  props: CANVAS_PAGES.props,
} as const satisfies Record<SelectionTab, string>;

/**
 * Welcome's four frames with one of them selected from its row in the Layers
 * tree: Desktop · Light, and on a phone the frame that it opens on. Props
 * holds the controls that edit the screen's own props, which show on each of
 * its frames, and Detail the frame's own facts. On a phone, the Inspect sheet
 * holds the tree and the section.
 */
function SelectedFrame({
  tab,
  viewport,
}: {
  tab: SelectionTab;
  viewport: ArtboardViewport;
}) {
  const entry = CANVAS_ENTRIES.welcome;
  const frames = welcomeFrames();
  const frame = useSelectedFrame(frames, viewport);
  const design = PAGES[tab];
  return (
    <CanvasShell
      catalogue={{ filter: "all", activeKey: "welcome" }}
      compactZoom={FITS.phone}
      design={design}
      entry={entry}
      panel={
        <WelcomeInspect
          design={design}
          frame={frame}
          initial
          otherTab={tab === "props" ? PAGES.detail : PAGES.props}
          tab={tab}
        />
      }
      sheet="panel"
      tab="inspect"
      viewport={viewport}
      zoom={FITS.welcome}
    >
      <CanvasStage
        active={frame.id}
        entry={entry}
        frames={frames}
        picked={frame.id}
        selection={{ frame }}
        view={WELCOME_VIEW}
        zoom={FITS.welcome}
      />
    </CanvasShell>
  );
}

export const canvasPropsScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "A frame of Welcome selected from its row in the Layers tree, on the Props tab: the form that edits Welcome's own props, here its one prop, Empty workspace. An edit shows on each frame of the page. On a phone, the Inspect sheet holds the tree and the form.",
  ...artboardStates(
    {
      state: "props",
      title: "Frame on Props",
      desktop: <SelectedFrame tab="props" viewport="desktop" />,
      mobile: <SelectedFrame tab="props" viewport="mobile" />,
    },
    [
      {
        colorSchemes: canvasDesignMetadata.colorSchemes,
        description:
          "The same frame on the Detail tab: its label, its size, the components that it renders, and Welcome's source file. The chip names the page.",
        desktop: <SelectedFrame tab="detail" viewport="desktop" />,
        mobile: <SelectedFrame tab="detail" viewport="mobile" />,
        slug: "detail",
        title: "Frame on Detail",
      },
    ],
  ),
  slug: "props",
  title: "Selected frame",
});
