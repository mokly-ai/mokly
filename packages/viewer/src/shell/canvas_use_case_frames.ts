/**
 * The frames of a use case on the canvas: a block of columns for each step,
 * in step order from left to right. Each step shows its step screen's views
 * of the viewports and the schemes that the use case's own Frames choice
 * shows, in a screen's order: Desktop beside Mobile, and Light above Dark. A
 * step whose screen has no dark view of a viewport shows its Light view once,
 * also while Dark alone is chosen. The views that the choice leaves out are
 * frames too, marked hidden, so a frame can stay mounted while it is off.
 * While each step shows one frame, the frame is named by its step; otherwise
 * the step's head names the step, and each frame is named by its view.
 */

import type { CatalogueUseCase } from "@mokly/model";

import type {
  ShellCatalogueScreen,
  ShellCatalogueView,
} from "../catalogue/scoped_types.js";

import {
  viewportFrameLabel,
  type CanvasFramePlan,
  type CanvasScheme,
  type CanvasStepPlan,
} from "./canvas_frames.js";
import {
  shownSchemes,
  shownViewports,
  type FramesChoice,
} from "./frames_filter.js";
import { schemeValue } from "./scheme_fallback.js";

/** A step frame: a frame of one step, which shows a view of its screen. */
export type UseCaseFramePlan = CanvasFramePlan & {
  entry: ShellCatalogueScreen;
  step: CanvasStepPlan;
};

/** A step's block of columns, which stands under the step's head. */
export interface UseCaseStepBlock {
  column: number;
  entry: ShellCatalogueScreen;
  span: number;
  step: CanvasStepPlan;
}

const WIDE_CHOICE: FramesChoice = {
  dark: false,
  desktop: true,
  light: true,
  mobile: false,
};
const COMPACT_CHOICE: FramesChoice = {
  ...WIDE_CHOICE,
  desktop: false,
  mobile: true,
};

/**
 * The choice that a use case opens on: Desktop and Light at and above the
 * layout breakpoint, and Mobile and Light in the compact layout.
 */
export function openingUseCaseChoice(wide: boolean): FramesChoice {
  return wide ? WIDE_CHOICE : COMPACT_CHOICE;
}

/** What a step shows of one viewport: a view in each scheme that it has. */
function stepViews(
  screen: ShellCatalogueScreen,
  viewport: "desktop" | "mobile",
  schemes: readonly CanvasScheme[],
): { scheme: CanvasScheme; view: ShellCatalogueView | undefined }[] {
  const view = (scheme: CanvasScheme) =>
    screen.views.find(
      (candidate) =>
        candidate.viewport === viewport && candidate.colorScheme === scheme,
    );
  const shown = schemes.map((scheme) => {
    const own = schemeValue(scheme, view("light"), view("dark"));
    return { scheme: own?.colorScheme ?? scheme, view: own };
  });
  // Two schemes that show one view, or no view, show one frame.
  return shown.filter(
    (item, index) =>
      shown.findIndex((other) => other.view === item.view) === index,
  );
}

const VIEWPORTS = ["desktop", "mobile"] as const;
const SCHEMES = ["light", "dark"] as const;

/**
 * Every view of a step and one viewport, always in the same order, because a
 * mounted frame that moves among its siblings loads its page again. The
 * `shown` ones are those that the step shows in the chosen schemes.
 */
function plannedViews(
  screen: ShellCatalogueScreen,
  viewport: "desktop" | "mobile",
  schemes: readonly CanvasScheme[],
) {
  const shown = stepViews(screen, viewport, schemes);
  const others = stepViews(screen, viewport, SCHEMES).filter(
    ({ scheme, view }) =>
      view && !shown.some((other) => other.scheme === scheme),
  );
  return [
    ...shown.map((item, row) => ({ ...item, row, shown: true })),
    ...others.map((item) => ({ ...item, row: 0, shown: false })),
  ].sort(
    (one, other) => SCHEMES.indexOf(one.scheme) - SCHEMES.indexOf(other.scheme),
  );
}

/** The step that a frame shows, named by its own title or its screen's. */
function stepPlan(
  screen: ShellCatalogueScreen,
  step: CatalogueUseCase["steps"][number],
  index: number,
): Omit<CanvasStepPlan, "lightOnly"> {
  const description =
    screen.details.status === "ready"
      ? screen.details.value.description || undefined
      : undefined;
  return {
    description: step.description ?? description,
    index,
    number: index + 1,
    title: step.title ?? screen.title,
  };
}

/**
 * A use case's step frames, in step order, with the ones that the choice
 * leaves out marked hidden. Each step of a current use case names a current
 * screen; a step whose screen is not in the catalogue has no frame.
 */
export function useCaseFrames(
  screens: readonly ShellCatalogueScreen[],
  useCase: Pick<CatalogueUseCase, "steps">,
  choice: FramesChoice,
): UseCaseFramePlan[] {
  const viewports = shownViewports(choice);
  const schemes = shownSchemes(choice, true);
  const several = viewports.length > 1 || schemes.length > 1;
  return useCase.steps
    .flatMap((step, index) => {
      const entry = screens.find(
        (candidate) => candidate.path === step.screenPath,
      );
      return entry ? [{ entry, step: stepPlan(entry, step, index) }] : [];
    })
    .flatMap(({ entry, step }, block) =>
      VIEWPORTS.flatMap((viewport) =>
        plannedViews(entry, viewport, schemes).map((planned) => {
          const { row, scheme, view } = planned;
          const place = viewports.indexOf(viewport);
          return {
            column: block * viewports.length + Math.max(0, place),
            entry,
            ...(planned.shown && place >= 0 ? {} : { hidden: true }),
            key: `step-${step.index}-${viewport}-${scheme}`,
            kind: viewport,
            label: [
              `${step.number} · ${step.title}`,
              ...(several ? [viewportFrameLabel(viewport, scheme)] : []),
            ].join(" · "),
            row,
            scheme,
            selected: false,
            step: {
              ...step,
              lightOnly: !choice.light && scheme === "light",
            },
            view,
            viewport,
          };
        }),
      ),
    );
}

/**
 * The blocks of the steps' frames, or none while each step shows one frame,
 * which then names its step itself.
 */
export function useCaseBlocks(
  frames: readonly UseCaseFramePlan[],
): UseCaseStepBlock[] | undefined {
  const shown = frames.filter(({ hidden }) => !hidden);
  const blocks: UseCaseStepBlock[] = [];
  for (const { column, entry, step } of shown) {
    const last = blocks.at(-1);
    if (last?.step.index === step.index)
      last.span = Math.max(last.span, column - last.column + 1);
    else blocks.push({ column, entry, span: 1, step });
  }
  return blocks.length < shown.length ? blocks : undefined;
}
