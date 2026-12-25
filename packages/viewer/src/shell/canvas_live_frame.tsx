/**
 * One screen or component frame on the canvas. This container mounts the
 * frame's document through its adapter, as the one-frame stage does, and
 * `@mokly/ui/canvas-frame` draws the bare frame with its label and size tag.
 * The frame shows the view of its own scheme, whatever the appearance. A
 * component frame measures its document's content once after each load, when
 * the canvas shows it, and its workspace then gives it the size that the
 * content needs. The frame's
 * document forwards its canvas input to the canvas that holds the frame.
 * While the frame's page takes no input, while the frame loads in any tab
 * or until its mount applies the Inspect state, the document takes no input
 * and the frame's box moves nothing alone. What lies over the frame, such as the canvas selection,
 * comes from the workspace, and a variant set's frame names itself in a
 * button that selects it.
 */

import {
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import type { MountedFrame } from "@mokly/frame";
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
import { FrameStageContext } from "./frame_layout_context.js";
import type { FrameReadyListener } from "./frame_mount_hook.js";
import { useOptionalShellFrameRegistry } from "./frame_registry.js";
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
 * How long a frame stays out of sight while its size is not known, because an
 * adapter may never answer. A built-in adapter ends its request as late.
 */
const SIZE_LIMIT = 5_000;

/** A ready document that has no measurement yet. */
interface UnmeasuredDocument {
  /** Whether the canvas hid the frame when the document became ready. */
  hidden: boolean;
  mounted: MountedFrame;
  signal: AbortSignal;
}

/**
 * The measurement that sizes a component frame, if `onSize` hears of it. Each
 * document is measured once, when its session is ready and the canvas shows
 * the frame. A document in a hidden frame has no layout, so its measurement
 * waits, without a timer or an observer, until the frame shows. A size that
 * arrives after the frame loaded another document is dropped, and a document
 * that the frame replaced is not measured. A size that arrives after the
 * canvas hid the frame again is dropped too, because the document can have
 * lost its layout before it was read, so the next show measures it again.
 *
 * A frame that loaded while hidden stays out of sight until its size is known,
 * or until `SIZE_LIMIT` passes. It then shows at the size that it has, and a
 * later answer still sizes it. What the canvas draws over a frame, such as the
 * highlight, does not draw while the frame is out of sight, and a frame can
 * appear without a change of size, so its appearance refreshes the geometry.
 */
function useFrameMeasure(
  shown: boolean,
  onSize: ((size: CanvasFrameSize) => void) | undefined,
): {
  /** Hears of each document of the frame once its session is ready. */
  onReady: FrameReadyListener | undefined;
  /**
   * Whether the canvas shows a frame that loaded while it was hidden, and
   * whose size it still waits for, so the frame must not show another size.
   */
  unsized: boolean;
} {
  const [waiting, setWaiting] = useState<UnmeasuredDocument>();
  const [overdue, setOverdue] = useState<UnmeasuredDocument>();
  const registry = useOptionalShellFrameRegistry();
  const latestSize = useRef(onSize);
  latestSize.current = onSize;
  useLayoutEffect(() => {
    if (!shown || !waiting || waiting.signal.aborted) return;
    let ended = false;
    const limit = waiting.hidden
      ? setTimeout(() => setOverdue(waiting), SIZE_LIMIT)
      : undefined;
    void measuredFrameSize(waiting.mounted).then((size) => {
      if (ended) return;
      if (!waiting.signal.aborted) latestSize.current?.(size);
      setWaiting((current) => (current === waiting ? undefined : current));
    });
    return () => {
      ended = true;
      clearTimeout(limit);
    };
  }, [shown, waiting]);
  const unsized =
    shown &&
    waiting?.hidden === true &&
    waiting !== overdue &&
    !waiting.signal.aborted;
  useLayoutEffect(() => {
    if (!unsized) return;
    return () => registry?.refreshGeometry();
  }, [registry, unsized]);
  return {
    onReady: onSize
      ? (mounted, signal) => setWaiting({ hidden: !shown, mounted, signal })
      : undefined,
    unsized,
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
  // A screen's frames keep the size of their viewport.
  const measure = useFrameMeasure(
    away === undefined,
    plan.kind === "component" && onSize
      ? (size) => onSize(plan.key, size)
      : undefined,
  );
  const frame = useViewFrame({
    away,
    entry,
    forwardScroll: input.forwardScroll,
    fragment,
    onCanvasInput: input.listener,
    onReady: measure.onReady,
    preview: plan.preview,
    sources: hasDarkFragments ? frameSources(plan, fragment) : [],
    stage,
    variantPath: plan.variantPath,
    view: plan.view,
    viewport,
  });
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
      unsized={measure.unsized}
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
