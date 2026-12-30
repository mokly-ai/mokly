import { defineScreen } from "@mokly/mokly";

import {
  artboardStates,
  type ArtboardViewport,
} from "../../parts/artboards.js";
import { CANVAS_ENTRIES } from "../parts/entries.js";
import type { ShownFrames } from "../parts/filter_states.js";
import type { FrameScheme } from "../parts/frames.js";
import { canvasDesignMetadata } from "../parts/metadata.js";
import { CanvasShell } from "../parts/shell.js";
import { FITS } from "../parts/sketches.js";

import { FLOW_PAGES as F, type FlowDestination } from "./parts/destinations.js";
import { UseCaseBrowse } from "./parts/inspect.js";
import { PENDING_TOUR, PendingUseCase } from "./parts/pending.js";
import { TourZoom, UseCaseStage } from "./parts/stage.js";
import { tourFit, TOUR_STEPS } from "./parts/steps.js";

/**
 * A state of the use case: the viewport that the Frames filter shows on a
 * desktop, where a phone shows Mobile, the scheme that it shows on both, or
 * every viewport and scheme on both, the step that a phone's frame picker
 * shows, and whether a phone opens the panel sheet.
 */
interface UseCaseState {
  design: FlowDestination;
  viewport: ArtboardViewport | "every";
  scheme?: FrameScheme | undefined;
  picked?: number | undefined;
  sheet?: boolean | undefined;
}

const STATES = {
  tour: { design: F.useCase, viewport: "desktop", scheme: "light" },
  mobile: {
    design: F.useCaseMobile,
    viewport: "mobile",
    scheme: "light",
    sheet: true,
  },
  dark: { design: F.useCaseDark, viewport: "desktop", scheme: "dark" },
  everyView: { design: F.useCaseEveryView, viewport: "every" },
  secondStep: {
    design: F.useCaseSecondStep,
    viewport: "desktop",
    scheme: "light",
    picked: 2,
  },
} as const satisfies Record<string, UseCaseState>;

/**
 * The Example tour as one section of its two steps on Browse, selected from
 * All. The Changes filter lists the tour, because the branch changed both
 * step screens, so the change stepper shows. On a desktop, the zoom pill
 * fits the section. On a phone, the compact layout shows the picked step's
 * Mobile frame, and the dock holds Catalogue, Browse and Fit.
 */
function UseCase({
  state,
  viewport,
}: {
  state: UseCaseState;
  viewport: ArtboardViewport;
}) {
  const entry = CANVAS_ENTRIES.tour;
  const sheet = viewport === "mobile" && state.sheet === true;
  const chosen: ShownFrames = {
    viewports:
      state.viewport === "every"
        ? ["desktop", "mobile"]
        : [viewport === "mobile" ? viewport : state.viewport],
    schemes: state.scheme === undefined ? ["light", "dark"] : [state.scheme],
  };
  return (
    <CanvasShell
      catalogue={{ filter: "all", activeKey: "example/tour" }}
      compactZoom={FITS.phone}
      design={state.design}
      entry={entry}
      panel={<UseCaseBrowse chosen={chosen} />}
      sheet={sheet ? "panel" : undefined}
      tab="browse"
      viewport={viewport}
      zoom={tourFit(chosen)}
      zoomPlace={<TourZoom chosen={chosen} />}
    >
      <UseCaseStage
        chosen={chosen}
        compact={viewport === "mobile"}
        entry={entry}
        filtered={viewport === "desktop" || sheet}
        picked={state.picked}
        steps={TOUR_STEPS}
      />
    </CanvasShell>
  );
}

export const canvasUseCaseScreen = defineScreen({
  ...canvasDesignMetadata,
  description:
    "The Example tour as one section on the canvas: one Desktop · Light frame for each step, in a row from left to right, each named by its number and title, which opens its screen, above its description. The branch changed both step screens, so the tour reads Changed, and the Changes section names each changed step, with a link to its screen. A use case offers no compare mode, because each step's screen keeps its own comparison. On a phone, the frame picker shows one step at a time.",
  ...artboardStates(
    {
      state: "tour",
      title: "Use case",
      desktop: <UseCase state={STATES.tour} viewport="desktop" />,
      mobile: <UseCase state={STATES.tour} viewport="mobile" />,
    },
    [
      {
        colorSchemes: canvasDesignMetadata.colorSchemes,
        description:
          "The Frames filter shows Mobile, with Desktop off, so each step shows its Mobile · Light frame and the section fits again. On a phone, the Browse sheet is open.",
        desktop: <UseCase state={STATES.mobile} viewport="desktop" />,
        mobile: <UseCase state={STATES.mobile} viewport="mobile" />,
        slug: "mobile",
        title: "Mobile frames",
      },
      {
        colorSchemes: canvasDesignMetadata.colorSchemes,
        description:
          "The Frames filter shows Dark, with Light off, so each step shows its Dark frame. Both step screens have a dark view, so no step keeps its Light view.",
        desktop: <UseCase state={STATES.dark} viewport="desktop" />,
        mobile: <UseCase state={STATES.dark} viewport="mobile" />,
        slug: "dark",
        title: "Dark frames",
      },
      {
        colorSchemes: canvasDesignMetadata.colorSchemes,
        description:
          "The Frames filter shows every viewport and scheme, so each step is a block of four frames, Desktop beside Mobile and Light above Dark, as its screen opens. The step's number, its title, which opens its screen, and its description stand once above the block, and each frame is named by its viewport and scheme. On a phone, the frame picker lists each view of each step and shows one alone.",
        desktop: <UseCase state={STATES.everyView} viewport="desktop" />,
        mobile: <UseCase state={STATES.everyView} viewport="mobile" />,
        slug: "every-view",
        title: "Every view",
      },
      {
        colorSchemes: canvasDesignMetadata.colorSchemes,
        description:
          "On a phone, the frame picker picks 2 · Details, so the canvas shows the second step's frame alone. A desktop keeps both steps in the section until the window narrows into the compact layout.",
        desktop: <UseCase state={STATES.secondStep} viewport="desktop" />,
        mobile: <UseCase state={STATES.secondStep} viewport="mobile" />,
        slug: "second-step",
        title: "Second step",
      },
      {
        colorSchemes: canvasDesignMetadata.colorSchemes,
        description:
          "The tour on a first page load while its details load: its own detail and the detail of each step screen. The canvas holds the tour's section from the catalogue index, with the zoom pill and the dock's Fit, and each late step frame holds Loading… alone. The compact entry bar picks the first step. Browse's head shows the title, the status, and the Details rows at once, and Loading description… where the description stands. On a phone, the Browse sheet is open.",
        desktop: (
          <PendingUseCase details={PENDING_TOUR.loading} viewport="desktop" />
        ),
        mobile: (
          <PendingUseCase details={PENDING_TOUR.loading} viewport="mobile" />
        ),
        slug: "loading",
        title: "Loading",
      },
      {
        colorSchemes: canvasDesignMetadata.colorSchemes,
        description:
          "The tour's details could not be loaded: the canvas says that the user flow could not be shown, and the head reads Description couldn’t be loaded. Each Try again loads the details again, which shows the tour loading.",
        desktop: (
          <PendingUseCase details={PENDING_TOUR.failed} viewport="desktop" />
        ),
        mobile: (
          <PendingUseCase details={PENDING_TOUR.failed} viewport="mobile" />
        ),
        slug: "failed",
        title: "Unavailable",
      },
    ],
  ),
  slug: "tour",
  title: "Use case",
});
