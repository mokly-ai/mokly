/**
 * The canvas of the routed entry. This container gives
 * `@mokly/ui/canvas-stage` the entry's section and the path chip's copy,
 * binds the canvas's keys, registers the canvas for the dock's Fit while it
 * shows, keeps its view for the next entry, and measures the frames again
 * after each pan and zoom, which fire no scroll or resize event. The zoom
 * wheel and the trackpad pinch over the shell's chrome zoom the canvas, not
 * the page.
 * The canvas clips each frame and its highlights, and the stage, the canvas
 * between the floating panels and above the zoom pill, clips its markers. A
 * frame that forwards the canvas input of its own document reaches the
 * canvas through `CanvasControlContext`, and the active
 * frame, the one frame whose document takes the plain wheel, through
 * `CanvasActiveFrameContext`. In the compact layout the section takes its
 * compact form.
 */

import {
  createContext,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import type { RefObject } from "react";

import type {
  CanvasSectionFrame,
  CanvasSectionKind,
} from "@mokly/ui/canvas-section";
import {
  CanvasStage,
  canvasKeyCommand,
  type CanvasExtent,
  type CanvasStageHandle,
  type CanvasView,
} from "@mokly/ui/canvas-stage";
import { ChangeStatus, type ChangeStatusValue } from "@mokly/ui/change-status";

import {
  CanvasActiveFrameContext,
  useCanvasActiveFrame,
} from "./canvas_active_frame.js";
import { bindChromeZoom } from "./canvas_chrome_zoom.js";
import { withFrameShown } from "./canvas_frame_shown.js";
import { useCanvasLayout } from "./canvas_layout.js";
import { useCanvasComparison } from "./comparison_canvas_context.js";
import { FrameStageContext } from "./frame_layout_context.js";
import {
  useOptionalShellFrameRegistry,
  type ShellFrameRegistry,
} from "./frame_registry.js";
import { useShellRoot, useShownCanvas } from "./root_context.js";
import { useStatusEnd } from "./status_end.js";
import { useShellStore } from "./store_context.js";

/**
 * The canvas that holds the routed entry's section, for a frame that forwards
 * the canvas input of its own document to it: the canvas, and the handle
 * with Fit and the zoom steps.
 */
export interface CanvasControl {
  canvas: RefObject<HTMLDivElement | null>;
  handle: RefObject<CanvasStageHandle | null>;
}

/** The canvas of the section that holds a frame, if any. */
export const CanvasControlContext = createContext<CanvasControl | undefined>(
  undefined,
);

/** Whether the canvas shows, which a comparison's state in its place hides. */
function shown(canvas: HTMLElement): boolean {
  return typeof canvas.checkVisibility === "function"
    ? canvas.checkVisibility()
    : canvas.offsetParent !== null;
}

/**
 * Bind the canvas's keys: on the whole document of a standalone shell, and
 * only on an embedded root, so the host page keeps its own keys. The keys
 * act while the canvas shows.
 */
function useCanvasKeys(
  canvas: RefObject<HTMLDivElement | null>,
  handle: RefObject<CanvasStageHandle | null>,
  embedded: boolean,
): void {
  const root = useShellRoot()?.elements.root;
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const target: EventTarget | null | undefined = embedded
      ? root?.current
      : element.ownerDocument;
    if (!target) return;
    const keydown = (event: Event) => {
      const key = event as KeyboardEvent;
      const command = canvasKeyCommand(key);
      if (!command || !shown(element)) return;
      key.preventDefault();
      handle.current?.run(command);
    };
    target.addEventListener("keydown", keydown);
    return () => target.removeEventListener("keydown", keydown);
  }, [canvas, embedded, handle, root]);
}

/**
 * Zoom the canvas about the stage's centre for the zoom input over the
 * shell's chrome, such as the panels and the top bar, which `bindChromeZoom`
 * reads. The listener binds on the whole document of a standalone shell,
 * and only on an embedded root, so the host page keeps its own input.
 */
function useChromeZoom(
  canvas: RefObject<HTMLDivElement | null>,
  handle: RefObject<CanvasStageHandle | null>,
  embedded: boolean,
): void {
  const root = useShellRoot()?.elements.root;
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const target: EventTarget | null | undefined = embedded
      ? root?.current
      : element.ownerDocument;
    if (!target) return;
    return bindChromeZoom(target, {
      canvas: element,
      shown: () => shown(element),
      zoomBy: (factor) => handle.current?.zoomBy(factor),
    });
  }, [canvas, embedded, handle, root]);
}

/**
 * Measure the frames again after a pan or a zoom, once for each animation
 * frame, so highlights, labels and markers follow the frames.
 */
function useGeometryRefresh(
  registry: ShellFrameRegistry | undefined,
): () => void {
  const pending = useRef<number | undefined>(undefined);
  useEffect(
    () => () => {
      if (pending.current !== undefined) cancelAnimationFrame(pending.current);
    },
    [],
  );
  return useCallback(() => {
    if (!registry || pending.current !== undefined) return;
    if (typeof requestAnimationFrame !== "function") return;
    pending.current = requestAnimationFrame(() => {
      pending.current = undefined;
      registry.refreshGeometry();
    });
  }, [registry]);
}

/**
 * The routed entry's section on the canvas. While a compare draws on the
 * frames, the compare gives the section its frames and its name, and while a
 * state of the comparison covers the canvas, the canvas does not register
 * for the dock's Fit.
 */
export function CanvasEntryStage({
  fitKey: liveKey,
  frames: live,
  kind,
  onEmptyClick,
  onEscape,
  path,
  quietLabel,
  status,
  title,
}: {
  /** Names the shown section; a new name fits the canvas again. */
  fitKey: string;
  frames: readonly CanvasSectionFrame[];
  kind: CanvasSectionKind;
  /** Hears of a click on the empty canvas, such as to clear a selection. */
  onEmptyClick?: (() => void) | undefined;
  /**
   * Hears each Escape of the canvas, such as to step a selection up, and
   * returns whether that Escape keeps the active frame.
   */
  onEscape?: (() => boolean) | undefined;
  path: string;
  /** The head's quiet label, such as a removed entry's `Showing previous version`. */
  quietLabel?: string | undefined;
  status?: ChangeStatusValue | undefined;
  title: string;
}) {
  const store = useShellStore();
  const comparison = useCanvasComparison();
  const fitKey = comparison ? comparison.fitKey(liveKey) : liveKey;
  const frames = withFrameShown(comparison ? comparison.frames(live) : live);
  const covered = comparison?.covered ?? false;
  const canvas = useRef<HTMLDivElement>(null);
  // The frames' stage: the canvas between the floating panels and above
  // the zoom pill, to which the markers clip.
  const stage = useRef<HTMLDivElement>(null);
  const handle = useRef<CanvasStageHandle>(null);
  const control = useMemo(() => ({ canvas, handle }), []);
  const embedded = store.context.embedded ?? false;
  useCanvasKeys(canvas, handle, embedded);
  useChromeZoom(canvas, handle, embedded);
  const refresh = useGeometryRefresh(useOptionalShellFrameRegistry());
  const shownCanvas = useShownCanvas();
  const last = shownCanvas?.last;
  const viewChange = useCallback(
    (view: CanvasView, extent: CanvasExtent) => {
      if (last) last.current = { extent, path, view };
      refresh();
    },
    [last, path, refresh],
  );
  // Another entry keeps the view that the reader left, such as after a
  // link in a frame opens it; the same entry's frames fit as they change.
  const keptView = useCallback(() => {
    const left = last?.current;
    return left?.path === path ? undefined : left;
  }, [last, path]);
  // Another entry on the same section, such as another variant of a set,
  // takes over the view. A section that opens with it has read the view
  // already, because the canvas's effects run first.
  const shownPath = useRef(path);
  useLayoutEffect(() => {
    if (shownPath.current === path) return;
    shownPath.current = path;
    if (last?.current) last.current = { ...last.current, path };
  }, [last, path]);
  const show = shownCanvas?.show;
  useEffect(() => {
    const shown = handle.current;
    return shown && show && !covered ? show(shown) : undefined;
  }, [covered, show]);
  const compact = !useCanvasLayout();
  // The compact form has no head: the entry bar holds the host's content.
  const statusEnd = useStatusEnd();
  const active = useCanvasActiveFrame(compact, path, onEscape);
  const end = active.end;
  const emptyClick = useCallback(() => {
    end();
    onEmptyClick?.();
  }, [end, onEmptyClick]);
  return (
    <FrameStageContext value={stage}>
      <CanvasControlContext value={control}>
        <CanvasActiveFrameContext value={active.context}>
          <CanvasStage
            canvasRef={canvas}
            fitKey={fitKey}
            keptView={keptView}
            onEmptyClick={emptyClick}
            onViewChange={viewChange}
            ref={handle}
            routed
            stageRef={stage}
            section={{
              compact,
              frames,
              kind,
              onCopyPath: (value) => store.copy(value, `Copied path ${value}`),
              path,
              quietLabel,
              ...statusEnd,
              status: status ? <ChangeStatus status={status} /> : undefined,
              title,
            }}
          />
        </CanvasActiveFrameContext>
      </CanvasControlContext>
    </FrameStageContext>
  );
}
