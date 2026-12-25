/**
 * One screen or component frame on the canvas. This container mounts the
 * frame's document through its adapter, as the one-frame stage does, and
 * `@mokly/ui/canvas-frame` draws the bare frame with its label and size tag.
 * The frame shows the view of its own scheme, whatever the appearance. A
 * component frame measures its document's content once after each load, and
 * its workspace then gives it the size that the content needs. The frame's
 * document forwards its canvas input to the canvas that holds the frame.
 * While the frame's page takes no input, while the frame loads in any tab
 * or until its mount applies the Inspect state, the document takes no input
 * and the frame's box moves nothing alone. What lies over the frame, such as the canvas selection,
 * comes from the workspace, and a variant set's frame names itself in a
 * button that selects it. A frame whose page is not ready in time is late,
 * under `frame_late.ts`. At a switch between two screens, the old page stays
 * over the new one as a picture until the new page paints, under
 * `frame_picture.ts`.
 */

import { useContext, type ReactNode } from "react";

import { CanvasFrame } from "@mokly/ui/canvas-frame";
import { PreviewIframe } from "@mokly/ui/preview-frame";

import { useCanvasFrameInput } from "./canvas_frame_input.js";
import { useFrameAway } from "./canvas_frame_shown.js";
import {
  measuredFrameSize,
  type CanvasFrameSize,
} from "./canvas_frame_size.js";
import type { CanvasFramePlan } from "./canvas_frames.js";
import { useHeldFrameRetry } from "./frame_inspect_state.js";
import { useFrameLate } from "./frame_late.js";
import { FrameStageContext } from "./frame_layout_context.js";
import type { FrameReadyListener } from "./frame_mount_hook.js";
import { useFramePicture } from "./frame_picture.js";
import { useShellRoot } from "./root_context.js";
import { useViewFrame, viewSources } from "./stage_frame.js";
import { generatedView } from "./stage_sources.js";

/** The documents of a frame's view in both schemes, for its adapter. */
function frameSources(
  plan: CanvasFramePlan,
  fragment: string | undefined,
): readonly string[] {
  const previews = plan.preview ? [plan.preview] : [];
  const view = (scheme: "dark" | "light") =>
    plan.entry.views.find(
      (candidate) =>
        candidate.viewport === plan.viewport &&
        candidate.colorScheme === scheme,
    );
  return viewSources(
    plan.entry,
    view("light"),
    view("dark"),
    generatedView(previews, plan.variantPath, plan.viewport, "light"),
    generatedView(previews, plan.variantPath, plan.viewport, "dark"),
    fragment,
  );
}

/**
 * The listener that sizes a component frame: it measures each document once
 * its session is ready, and drops the size when the frame has loaded
 * another document by then.
 */
function sizeListener(
  key: string,
  onSize: (key: string, size: CanvasFrameSize) => void,
): FrameReadyListener {
  return (mounted, signal) => {
    void measuredFrameSize(mounted).then((size) => {
      if (!signal.aborted) onSize(key, size);
    });
  };
}

export function CanvasLiveFrame({
  fragment,
  hasDarkFragments,
  onSelect,
  onSize,
  overlay,
  plan,
  size,
}: {
  fragment?: string | undefined;
  hasDarkFragments: boolean;
  /** Receives each press of the frame's name, which then is a button. */
  onSelect?: (() => void) | undefined;
  /** Receives a component frame's nominal size after each load of its document. */
  onSize?: ((key: string, size: CanvasFrameSize) => void) | undefined;
  /** What lies over the frame, such as the canvas selection. */
  overlay?: ReactNode;
  plan: CanvasFramePlan;
  size: CanvasFrameSize;
}) {
  const stage = useContext(FrameStageContext);
  const input = useCanvasFrameInput(plan.key, plan.selected);
  const away = useFrameAway(plan);
  const { entry, scheme, viewport } = plan;
  const frame = useViewFrame({
    away,
    entry,
    forwardScroll: input.forwardScroll,
    fragment,
    onCanvasInput: input.listener,
    // A screen's frames keep the size of their viewport.
    onReady:
      plan.kind === "component" && onSize
        ? sizeListener(plan.key, onSize)
        : undefined,
    preview: plan.preview,
    sources: hasDarkFragments ? frameSources(plan, fragment) : [],
    stage,
    variantPath: plan.variantPath,
    view: plan.view,
    viewport,
  });
  const retry = useHeldFrameRetry(frame);
  const picture = useFramePicture({
    away: away !== undefined,
    generation: frame.generation,
    page: frame.page,
    sandbox: frame.sandbox,
    src: frame.initialSource,
    status: frame.status,
  });
  const late = useFrameLate(frame, away === undefined, picture !== undefined);
  // The shell root keeps the selected frame's label for the sheet pan.
  const selectedLabel = useShellRoot()?.elements.selectedFrameLabel;
  return (
    <CanvasFrame
      error={frame.status === "error"}
      outdated={frame.status === "outdated"}
      dimmed={input.dimmed}
      focusVisible={input.focusVisible}
      height={size.height}
      held={frame.held}
      kind={plan.kind}
      late={late}
      loading={frame.waiting}
      label={plan.label}
      labelRef={plan.selected ? selectedLabel : undefined}
      onSelect={onSelect}
      marks={overlay}
      retry={{ onClick: retry }}
      scheme={scheme}
      selected={plan.selected}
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
            "data-mokly-fragment-frame": "",
            "data-mokly-frame-state": frame.status,
            "data-workspace-frame": viewport,
            "data-workspace-color-scheme": scheme,
            "data-workspace-variant": plan.variantPath,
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
