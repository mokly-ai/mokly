/**
 * One step frame of a use case on the canvas. This container mounts the step
 * screen's view through its adapter, as a screen's frame does, under the
 * step's own frame identity, so instance events and markers name the step.
 * `@mokly/ui/canvas-frame` draws the frame with the step's number, the link
 * that opens the step's screen, and the step's description, and the marks
 * that the canvas lays over the frame, such as the hover outline of a host's
 * element pick. A frame under its step's head is named by its view instead,
 * because the head holds the step's number, link and description. Its
 * document's canvas input moves the canvas, as a screen's frame's does. A
 * step frame whose page is not ready in time is late, under `frame_late.ts`.
 * A step that shows a live view runs live while the Browse tab shows, and
 * the old page stays as a picture while a new element of the step loads, as
 * on a screen's frame.
 */

import { useContext, type ReactNode } from "react";

import { CanvasFrame, type CanvasFrameLink } from "@mokly/ui/canvas-frame";
import { PreviewIframe } from "@mokly/ui/preview-frame";

import type { ShellCatalogueScreen } from "../catalogue/scoped_types.js";
import { viewHref } from "../navigation/routes.js";

import { useCanvasFrameInput } from "./canvas_frame_input.js";
import { useFrameAway } from "./canvas_frame_shown.js";
import type { CanvasFrameSize } from "./canvas_frame_size.js";
import { viewportFrameLabel, type CanvasStepPlan } from "./canvas_frames.js";
import type { UseCaseFramePlan } from "./canvas_use_case_frames.js";
import { useHeldFrameRetry } from "./frame_inspect_state.js";
import { useFrameLate } from "./frame_late.js";
import { FrameStageContext } from "./frame_layout_context.js";
import { useShownPanelTab } from "./right_panel.js";
import { useViewFrame } from "./stage_frame.js";
import { viewSources } from "./stage_sources.js";

/**
 * A step's link, which opens its screen. Its accessible name holds the
 * step's title, which the link shows, and the screen that the link opens.
 */
export function stepLink(
  step: Pick<CanvasStepPlan, "title">,
  screen: Pick<ShellCatalogueScreen, "path" | "title">,
): CanvasFrameLink {
  return {
    href: viewHref(screen.path),
    label: `${step.title}, ${screen.title} screen`,
  };
}

export function CanvasUseCaseFrame({
  fragment,
  hasDarkFragments,
  headed = false,
  marks,
  plan,
  size,
}: {
  /** The route's fragment, which only the first step's frame opens at. */
  fragment?: string | undefined;
  hasDarkFragments: boolean;
  /** Whether the frame stands under its step's head, which names the step. */
  headed?: boolean;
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
    // A use case has no Inspect, so only a host's tab takes the Browse tab.
    liveScreens: useShownPanelTab(false) === "browse",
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
  const picture = frame.picture;
  const late = useFrameLate(frame, away === undefined, picture !== undefined);
  const name = headed
    ? {
        label: viewportFrameLabel(viewport, scheme),
        under: `Step ${step.number} ${step.title}`,
      }
    : {
        description: step.description,
        label: step.title,
        link: stepLink(step, entry),
        step: step.number,
      };
  return (
    <CanvasFrame
      {...name}
      error={frame.status === "error"}
      outdated={frame.status === "outdated"}
      dimmed={input.dimmed}
      focusVisible={input.focusVisible}
      held={frame.held}
      height={size.height}
      kind={plan.kind}
      late={late}
      loading={frame.waiting}
      lightOnly={step.lightOnly}
      marks={marks}
      retry={{ onClick: retry }}
      scheme={scheme}
      width={size.width}
      wheelPans={input.forwardScroll}
    >
      {picture ? (
        <PreviewIframe
          key={picture.generation}
          picture
          sandbox={picture.sandbox}
          src={picture.src}
        />
      ) : null}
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
