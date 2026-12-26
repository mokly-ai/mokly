/**
 * One step frame of a use case on the canvas. This container mounts the step
 * screen's view through its adapter, as a screen's frame does, under the
 * step's own frame identity, so instance events and markers name the step.
 * `@mokly/ui/canvas-frame` draws the frame with the step's number, the link
 * that opens the step's screen, and the step's description, and the marks
 * that the canvas lays over the frame, such as the hover outline of a host's
 * element pick. Its document's canvas input moves the canvas, as a screen's
 * frame's does. A step frame whose page is not ready in time is late, under
 * `frame_late.ts`.
 */

import { useContext, type ReactNode } from "react";

import { CanvasFrame } from "@mokly/ui/canvas-frame";
import { PreviewIframe } from "@mokly/ui/preview-frame";

import type { ShellCatalogueScreen } from "../catalogue/scoped_types.js";
import { viewHref } from "../navigation/routes.js";

import { useCanvasFrameInput } from "./canvas_frame_input.js";
import { useFrameAway } from "./canvas_frame_shown.js";
import type { CanvasFrameSize } from "./canvas_frame_size.js";
import type { CanvasStepPlan } from "./canvas_frames.js";
import type { UseCaseFramePlan } from "./canvas_use_case_frames.js";
import { useHeldFrameRetry } from "./frame_inspect_state.js";
import { useFrameLate } from "./frame_late.js";
import { FrameStageContext } from "./frame_layout_context.js";
import { useViewFrame, viewSources } from "./stage_frame.js";

/**
 * The accessible name of a step's link: the step's title, which the link
 * shows, and the screen that the link opens.
 */
function stepLinkLabel(
  step: Pick<CanvasStepPlan, "title">,
  screen: Pick<ShellCatalogueScreen, "title">,
): string {
  return `${step.title}, ${screen.title} screen`;
}

export function CanvasUseCaseFrame({
  fragment,
  hasDarkFragments,
  marks,
  plan,
  size,
}: {
  /** The route's fragment, which only the first step's frame opens at. */
  fragment?: string | undefined;
  hasDarkFragments: boolean;
  /** What lies over the frame, such as the hover outline of a pick. */
  marks?: ReactNode;
  plan: UseCaseFramePlan;
  size: CanvasFrameSize;
}) {
  const stage = useContext(FrameStageContext);
  const input = useCanvasFrameInput(plan.key);
  const away = useFrameAway(plan);
  const { entry, scheme, step, viewport } = plan;
  const view = (colorScheme: "dark" | "light") =>
    entry.views.find(
      (candidate) =>
        candidate.viewport === viewport &&
        candidate.colorScheme === colorScheme,
    );
  const frame = useViewFrame({
    away,
    entry,
    forwardScroll: input.forwardScroll,
    fragment,
    onCanvasInput: input.listener,
    preview: undefined,
    sources: hasDarkFragments
      ? viewSources(
          entry,
          view("light"),
          view("dark"),
          undefined,
          undefined,
          fragment,
          step.index,
        )
      : [],
    stage,
    stepIndex: step.index,
    view: plan.view,
    viewport,
  });
  const retry = useHeldFrameRetry(frame);
  const late = useFrameLate(frame, away === undefined);
  return (
    <CanvasFrame
      description={step.description}
      error={frame.status === "error"}
      outdated={frame.status === "outdated"}
      dimmed={input.dimmed}
      focusVisible={input.focusVisible}
      held={frame.held}
      height={size.height}
      kind={plan.kind}
      late={late}
      loading={frame.waiting}
      label={step.title}
      lightOnly={step.lightOnly}
      link={{ href: viewHref(entry.path), label: stepLinkLabel(step, entry) }}
      marks={marks}
      retry={{ onClick: retry }}
      scheme={scheme}
      step={step.number}
      width={size.width}
      wheelPans={input.forwardScroll}
    >
      {frame.source ? (
        <PreviewIframe
          busy={frame.status === "loading"}
          data={{
            "data-mokly-fragment-frame": step.index === 0 ? "" : undefined,
            "data-mokly-frame-state": frame.status,
          }}
          inert={frame.held}
          key={frame.generation}
          ref={frame.frameRef}
          sandbox={frame.sandbox}
          src={frame.initialSource}
          title={`${entry.title} — ${viewport} — ${scheme}`}
        />
      ) : null}
    </CanvasFrame>
  );
}
