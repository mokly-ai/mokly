/**
 * A use case's canvas: one section of its step frames, a block for each step
 * from left to right, which pans, zooms and fits as a screen's section does,
 * at and above the layout breakpoint and in the compact layout. The section
 * head names the use case with its title, its path and its change status, and
 * no kind tag. Each step frame is mounted by `canvas_use_case_frame.tsx`.
 * While a step shows several frames, each block stands under its step's head.
 *
 * The use case shows its own Frames choice, apart from a screen's frames and
 * from the selection's preview scheme, which `use_case_choice.ts` holds and
 * its Frames filter changes. The compact layout shows the picked step frame
 * alone, from `canvas_use_case_pick.ts`; the others stay mounted out of the
 * section.
 *
 * A host's element pick offers the elements of every step frame, which lists
 * the layers of its own page, so the pick's hover outline stands on the step
 * frame under the pointer. A use case has no Inspect, so its canvas
 * draws no other outline.
 */

import { useMemo, useState } from "react";

import { CanvasStepHead } from "@mokly/ui/canvas-frame";

import type { ShellCatalogueUseCase } from "../catalogue/scoped_types.js";

import { pickedAlone } from "./canvas_compact.js";
import { DESKTOP_FRAME_SIZE, MOBILE_FRAME_SIZE } from "./canvas_frame_size.js";
import { useCanvasLayout } from "./canvas_layout.js";
import { CanvasEntryStage } from "./canvas_stage.js";
import { stageFrameRef } from "./canvas_stage_geometry.js";
import { CanvasUseCaseFrame, stepLink } from "./canvas_use_case_frame.js";
import {
  useCaseBlocks,
  useCaseFrames,
  type UseCaseFramePlan,
} from "./canvas_use_case_frames.js";
import type { Catalogue } from "./catalogue.js";
import { useOptionalShellFrameRegistry } from "./frame_registry.js";
import {
  shownSchemes,
  shownViewports,
  type FramesChoice,
} from "./frames_filter.js";
import { targetHead } from "./head.js";
import { publicEntryStatus } from "./public_workspace.js";
import { useShellRoot } from "./root_context.js";
import { hoverOverlay } from "./selection_overlay.js";
import { useCanvasHover } from "./use_canvas_hover.js";
import { useFrameSessions } from "./use_selection_frames.js";

/** A pick's outline names an element, so it needs no component title. */
const NO_TITLES: ReadonlyMap<string, string> = new Map();

/**
 * The frames that the stage mounts: the shown ones, and the ones that it
 * showed before, which keep their page while the Frames filter hides them. A
 * view that the reader never showed loads nothing.
 */
function useOpenedFrames(
  plans: readonly UseCaseFramePlan[],
): readonly UseCaseFramePlan[] {
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const added = plans.filter(({ hidden, key }) => !hidden && !opened.has(key));
  if (added.length)
    setOpened(new Set([...opened, ...added.map(({ key }) => key)]));
  return plans.filter(({ hidden, key }) => !hidden || opened.has(key));
}

export function CanvasUseCaseStage({
  catalogue,
  choice,
  entry,
  fragment,
  picked,
}: {
  catalogue: Catalogue;
  /** The viewports and the schemes that every step shows. */
  choice: FramesChoice;
  entry: ShellCatalogueUseCase;
  fragment?: string | undefined;
  /** The key of the step frame that the compact layout shows alone. */
  picked?: string | undefined;
}) {
  const wide = useCanvasLayout();
  const head = targetHead(catalogue, { kind: "entry", entry });
  const screens = catalogue.publicModel.screens;
  const plans = useOpenedFrames(
    useMemo(
      () => useCaseFrames(screens, entry, choice),
      [choice, entry, screens],
    ),
  );
  const hover = useCanvasHover({
    // The canvas selects nothing, as in the Browse tab.
    mode: "browse",
    selected: undefined,
    sessions: useFrameSessions(useOptionalShellFrameRegistry(), plans),
    titles: NO_TITLES,
  });
  const hoverRef = useShellRoot()?.elements.hoverOutline;
  const one = !wide && picked !== undefined;
  const blocks = one ? undefined : useCaseBlocks(plans);
  const axes = [...shownViewports(choice), ...shownSchemes(choice, true)].join(
    ":",
  );
  return (
    <CanvasEntryStage
      fitKey={`${entry.path}:${axes}${one ? `:${picked}` : ""}`}
      frames={(one ? pickedAlone(plans, picked) : plans).map((plan) => {
        const size =
          plan.viewport === "desktop" ? DESKTOP_FRAME_SIZE : MOBILE_FRAME_SIZE;
        return {
          column: plan.column,
          current: true,
          frame: stageFrameRef(plan),
          title: plan.entry.title,
          height: size.height,
          hidden: plan.hidden,
          key: plan.key,
          node: (
            <CanvasUseCaseFrame
              fragment={plan.step.index === 0 ? fragment : undefined}
              hasDarkFragments={catalogue.hasDarkFragments}
              headed={blocks !== undefined}
              marks={hoverOverlay({ hover, plan, ref: hoverRef, size })}
              plan={plan}
              size={size}
            />
          ),
          row: plan.row,
          width: size.width,
        };
      })}
      groups={blocks?.map(({ column, entry: screen, span, step }) => ({
        column,
        head: (
          <CanvasStepHead
            description={step.description}
            link={stepLink(step, screen)}
            step={step.number}
            title={step.title}
          />
        ),
        key: `step-${step.index}`,
        span,
      }))}
      kind="use-case"
      path={head.path}
      status={publicEntryStatus(entry)}
      title={head.title}
      useCaseAxes={axes}
    />
  );
}
