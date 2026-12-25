/**
 * One screen or component frame on the canvas. This container mounts the
 * frame's document through its adapter, as the one-frame stage does, and
 * `@mokly/ui/canvas-frame` draws the bare frame with its label and size tag.
 * The frame shows the view of its own scheme, whatever the appearance. A
 * component frame measures its document's content once after each load, or
 * once the canvas shows the frame, and its workspace then gives it the size
 * that the content needs. The frame's
 * document forwards its canvas input to the canvas that holds the frame.
 * While the frame's page takes no input, while the frame loads in any tab
 * or until its mount applies the Inspect state, the document takes no input
 * and the frame's box moves nothing alone. What lies over the frame, such as the canvas selection,
 * comes from the workspace, and a variant set's frame names itself in a
 * button that selects it.
 */

import {
  useContext,
  useEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";

import { CanvasFrame } from "@mokly/ui/canvas-frame";
import { PreviewIframe } from "@mokly/ui/preview-frame";

import { useCanvasFrameInput } from "./canvas_frame_input.js";
import { useFrameAway } from "./canvas_frame_shown.js";
import {
  componentFrameSize,
  measuredFrameSize,
  type CanvasFrameSize,
} from "./canvas_frame_size.js";
import type { CanvasFramePlan } from "./canvas_frames.js";
import { useHeldFrameRetry } from "./frame_inspect_state.js";
import { FrameStageContext } from "./frame_layout_context.js";
import type { FrameReadyListener } from "./frame_mount_hook.js";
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
 * another document by then. A frame that the canvas leaves out has no layout
 * to measure, so its document waits until the frame shows.
 */
function useSizeListener(
  key: string,
  away: boolean,
  measured: RefObject<boolean>,
  onSize: ((key: string, size: CanvasFrameSize) => void) | undefined,
): FrameReadyListener | undefined {
  const waiting = useRef<() => void>(undefined);
  const latest = useRef({ away, onSize });
  latest.current = { away, onSize };
  useEffect(() => {
    if (away) return undefined;
    // A frame of another origin gets its layout with the next rendering
    // updates, not with this commit.
    let update = requestAnimationFrame(() => {
      update = requestAnimationFrame(() => {
        waiting.current?.();
        waiting.current = undefined;
      });
    });
    return () => cancelAnimationFrame(update);
  }, [away]);
  if (!onSize) return undefined;
  return (mounted, signal) => {
    const measure = () => {
      if (signal.aborted) return;
      void measuredFrameSize(mounted).then((size) => {
        if (signal.aborted) return;
        if (latest.current.away) waiting.current = measure;
        else {
          measured.current = true;
          latest.current.onSize?.(key, size);
        }
      });
    };
    waiting.current = latest.current.away ? measure : undefined;
    if (!latest.current.away) measure();
  };
}

/**
 * Report the size of a component frame whose first load fails, which nothing
 * measures: it keeps the size that it holds, so what waits for the frame's
 * size goes on. A measured frame keeps its measured size.
 */
function useFailedSize(
  key: string,
  failed: boolean,
  measured: RefObject<boolean>,
  onSize: ((key: string, size: CanvasFrameSize) => void) | undefined,
): void {
  const report = useRef(onSize);
  report.current = onSize;
  useEffect(() => {
    if (failed && !measured.current)
      report.current?.(key, componentFrameSize());
  }, [failed, key, measured]);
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
  // A screen's frames keep the size of their viewport.
  const report = plan.kind === "component" ? onSize : undefined;
  const measured = useRef(false);
  const onReady = useSizeListener(
    plan.key,
    away !== undefined,
    measured,
    report,
  );
  const frame = useViewFrame({
    away,
    entry,
    forwardScroll: input.forwardScroll,
    fragment,
    onCanvasInput: input.listener,
    onReady,
    preview: plan.preview,
    sources: hasDarkFragments ? frameSources(plan, fragment) : [],
    stage,
    variantPath: plan.variantPath,
    view: plan.view,
    viewport,
  });
  const failed = frame.status === "error" || frame.status === "outdated";
  useFailedSize(plan.key, failed, measured, report);
  const retry = useHeldFrameRetry(frame);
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
