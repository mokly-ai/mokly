import type { ArtboardViewport } from "../../../parts/artboards.js";
import type { DepictedView } from "../../../parts/depicted_view.js";
import { DETAILS_VIEW, detailsFrames } from "../../parts/changes_sketches.js";
import {
  CANVAS_PAGES,
  type CanvasDestination,
} from "../../parts/destinations.js";
import type { CanvasFrameSpec, FrameScheme } from "../../parts/frames.js";
import { WELCOME_VIEW, welcomeFrames } from "../../parts/sketches.js";

/** The viewports and the schemes that a use case's Frames filter shows. */
export interface StepFrames {
  viewports: readonly ArtboardViewport[];
  schemes: readonly FrameScheme[];
}

/** Whether each step shows several frames, which its head then names. */
export function severalViews({ schemes, viewports }: StepFrames): boolean {
  return schemes.length * viewports.length > 1;
}

/** Whether the Frames filter shows a step's frame. */
export function showsFrame(
  { schemes, viewports }: StepFrames,
  { kind, scheme }: CanvasFrameSpec,
): boolean {
  return (
    schemes.includes(scheme) && viewports.some((viewport) => viewport === kind)
  );
}

/** One step of a use case, as its step frame shows it. */
export interface UseCaseStep {
  /**
   * The step's semantic name, which prefixes the instances of its frames, so
   * two steps that show one screen stay apart, and a reorder keeps each
   * step's identity.
   */
  name: string;
  /** The step's number, from one, in step order. */
  number: number;
  title: string;
  description: string;
  /** The Canvas artboard of the step's screen, which the step's link opens. */
  screen: CanvasDestination;
  /** Whether the branch changed the step's screen, or added it. */
  changed: boolean;
  /** The step screen's frames, one for each viewport and scheme. */
  frames: () => CanvasFrameSpec[];
  /** The step screen's depicted view, whose instances the highlight marks. */
  view: DepictedView;
}

/**
 * The steps of the Example tour on the canonical branch: Welcome, which the
 * branch changed, at its current version, then Details, which the branch
 * added, so the branch changed the screen of each step. Both screens render
 * in Light and in Dark, so no step falls back to its Light view. On the
 * tour's Browse artboards, the links inside the frames open the artboards
 * of the screens that they name, as each step's own link does.
 */
export const TOUR_STEPS: readonly UseCaseStep[] = [
  {
    name: "arrival",
    number: 1,
    title: "Welcome",
    description: "The tour starts on the landing screen.",
    screen: CANVAS_PAGES.overview,
    changed: true,
    frames: welcomeFrames,
    view: WELCOME_VIEW,
  },
  {
    name: "detail",
    number: 2,
    title: "Details",
    description: "The tour ends on the details screen.",
    screen: CANVAS_PAGES.added,
    changed: true,
    frames: detailsFrames,
    view: DETAILS_VIEW,
  },
];

/**
 * The zoom in percent that fits the tour's section: its two Desktop frames,
 * or its two Mobile frames, in one row with each frame's label and
 * description, or every view of both steps under the steps' heads. Each is the largest zoom that keeps the section at least 10px
 * inside the stage, as Welcome's fitted overview does.
 */
export const TOUR_FITS = {
  desktop: 29,
  mobile: 78,
  every: 21,
} as const satisfies Record<ArtboardViewport | "every", number>;
