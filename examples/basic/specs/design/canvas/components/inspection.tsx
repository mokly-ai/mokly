import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import { detailsFrames } from "../parts/changes_sketches.js";
import { CANVAS_ENTRIES } from "../parts/entries.js";
import { useShownFrame } from "../parts/inspect_layers.js";
import { CanvasShell } from "../parts/shell.js";
import { FITS } from "../parts/sketches.js";
import { CanvasStage } from "../parts/stage.js";

import { InspectionBrowse } from "./parts/browse.js";
import { EXPLORER_PAGES as E } from "./parts/destinations.js";
import {
  InspectionInspect,
  type InspectionState,
} from "./parts/inspect_states.js";
import { explorerMetadata, explorerState } from "./parts/metadata.js";

/** The artboard of each inspection state, on Inspect and on Browse. */
const INSPECTION_PAGES = {
  inspect: {
    waiting: E.explorerInspection,
    unavailable: E.explorerInspectionUnavailable,
  },
  browse: {
    waiting: E.explorerInspectionBrowse,
    unavailable: E.explorerInspectionUnavailableBrowse,
  },
} as const satisfies Record<
  "browse" | "inspect",
  Record<InspectionState, string>
>;

/**
 * Details, which the canonical branch added, as four frames whose view's
 * usage is not ready: the frames show the preview, while Inspect's Layers
 * tree waits for the component preview or says that inspection is
 * unavailable, and Browse's Highlight components says the same and stays
 * disabled, because the shell cannot highlight the view. On a phone, the
 * open sheet takes its expanded height, with the tree at the top of
 * Inspect, and Browse scrolled to the Frames section.
 */
function Inspection({
  state,
  tab,
  viewport,
}: {
  state: InspectionState;
  tab: "browse" | "inspect";
  viewport: ArtboardViewport;
}) {
  const entry = CANVAS_ENTRIES.details;
  const frames = detailsFrames();
  const shown = useShownFrame(frames, viewport);
  return (
    <CanvasShell
      catalogue={{ filter: "all", activeKey: "details" }}
      compactZoom={FITS.phone}
      design={INSPECTION_PAGES[tab][state]}
      entry={entry}
      expanded
      panel={
        tab === "browse" ? (
          <InspectionBrowse state={state} />
        ) : (
          <InspectionInspect frame={shown} state={state} />
        )
      }
      sheet="panel"
      tab={tab}
      viewport={viewport}
      zoom={FITS.welcome}
    >
      <CanvasStage
        entry={entry}
        frames={frames}
        view={{ highlight: state === "waiting" ? "loading" : "unavailable" }}
        zoom={FITS.welcome}
      />
    </CanvasShell>
  );
}

export const canvasExplorerInspectionScreen = defineScreen({
  ...explorerMetadata,
  description:
    "Screen inspection before a view's usage is ready: the head of Details' Layers tree reads Waiting for the component preview. until the frame adopts its usage, and Props waits with it.",
  ...artboardStates(
    {
      state: "waiting",
      title: "Waiting for the component preview",
      desktop: <Inspection state="waiting" tab="inspect" viewport="desktop" />,
      mobile: <Inspection state="waiting" tab="inspect" viewport="mobile" />,
    },
    [
      explorerState(
        "unavailable",
        "Inspection unavailable",
        "The view has no inspection metadata: the Layers tree's head says that inspection is unavailable, Props that props are unavailable, and Usage that the catalogue has not been checked. Nothing claims an empty list.",
        (viewport) => (
          <Inspection state="unavailable" tab="inspect" viewport={viewport} />
        ),
      ),
      explorerState(
        "browse",
        "Waiting on Browse",
        "Browse while the view's usage is not ready: Highlight components reads Waiting for the component preview. and stays disabled until the frame adopts its usage. On a phone, the Browse sheet is open at its expanded height, at the Frames section.",
        (viewport) => (
          <Inspection state="waiting" tab="browse" viewport={viewport} />
        ),
      ),
      explorerState(
        "unavailable-browse",
        "Inspection unavailable on Browse",
        "Browse for a view without inspection metadata: Highlight components says that component inspection is unavailable for this view, and stays disabled. On a phone, the Browse sheet is open at its expanded height, at the Frames section.",
        (viewport) => (
          <Inspection state="unavailable" tab="browse" viewport={viewport} />
        ),
      ),
    ],
  ),
  slug: "inspection",
  rationale:
    "Pending usage is neither empty nor unavailable, so each state keeps its own words, and none of them reads as a view without components.",
  title: "Screen inspection",
});
