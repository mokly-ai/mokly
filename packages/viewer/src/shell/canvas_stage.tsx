/**
 * The canvas of the routed entry. This container gives
 * `@mokly/ui/canvas-stage` the entry's section and the path chip's copy,
 * binds the canvas's keys (the zoom keys, Zoom to selection and Space's
 * hand), gives the zoom pill its key hints and the Keyboard shortcuts button
 * beside it, registers the canvas for the dock's Fit while it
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
 * compact form. In an embedded viewer, the other readers' pointers stand
 * over the stage. While a shown frame is late, the canvas holds one status
 * for screen readers, from `frame_late.ts`.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import type { RefObject } from "react";

import type {
  CanvasSectionGroup,
  CanvasSectionKind,
} from "@mokly/ui/canvas-section";
import {
  CanvasStage,
  type CanvasExtent,
  type CanvasStageHandle,
  type CanvasView,
} from "@mokly/ui/canvas-stage";
import { ChangeStatus, type ChangeStatusValue } from "@mokly/ui/change-status";

import {
  CanvasActiveFrameContext,
  useCanvasActiveFrame,
} from "./canvas_active_frame.js";
import { useChromeZoom } from "./canvas_chrome_zoom.js";
import {
  DocumentScrollContext,
  type DocumentScroll,
} from "./canvas_document_scroll.js";
import { withFrameShown } from "./canvas_frame_shown.js";
import { useCanvasLayout } from "./canvas_layout.js";
import type { StageFrame } from "./canvas_stage_geometry.js";
import { useCanvasStageKeys } from "./canvas_stage_keys.js";
import { useCanvasComparison } from "./comparison_canvas_context.js";
import { useEntryOwner, useOwnedState } from "./entry_owner.js";
import { LateFramesContext, useStageLateFrames } from "./frame_late.js";
import { FrameStageContext } from "./frame_layout_context.js";
import {
  useOptionalShellFrameRegistry,
  type ShellFrameRegistry,
} from "./frame_registry.js";
import { RemoteCursorLayer } from "./remote_cursor_layer.js";
import { useShownCanvas } from "./root_context.js";
import { useOpenKeySheet, useShellKeyHints } from "./shell_key_sheet.js";
import { StageCursorFeed } from "./stage_cursor_feed.js";
import { useStageFrameGeometry } from "./stage_frame_geometry.js";
import { StagePresenceContext } from "./stage_presence.js";
import { useStatusEnd } from "./status_end.js";
import { useShellStore } from "./store_context.js";
import { useStagePresence } from "./use_stage_presence.js";

/** The commands of the zoom pill's buttons and the Keyboard shortcuts button. */
const ZOOM_KEYS = {
  actualSize: "actual-size",
  fit: "fit",
  keys: "keySheet",
  zoomIn: "zoom-in",
  zoomOut: "zoom-out",
} as const;

/**
 * The canvas that holds the routed entry's section, for a frame that forwards
 * the canvas input of its own document to it: the canvas, and the handle
 * with Fit and the zoom steps.
 */
export interface CanvasControl {
  canvas: RefObject<HTMLDivElement | null>;
  handle: RefObject<CanvasStageHandle | null>;
  fixed?: boolean;
}

/** The canvas of the section that holds a frame, if any. */
export const CanvasControlContext = createContext<CanvasControl | undefined>(
  undefined,
);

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
  fixed = false,
  frames: live,
  groups,
  kind,
  onEmptyClick,
  onEscape,
  path,
  quietLabel,
  status,
  title,
  useCaseAxes,
}: {
  /** Names the shown section; a new name fits the canvas again. */
  fitKey: string;
  /**
   * Hold the section in place, as for a Markdown document: nothing pans or
   * zooms, its one frame always scrolls, and the wheel around the frame
   * scrolls the frame's document.
   */
  fixed?: boolean | undefined;
  frames: readonly StageFrame[];
  /** The groups of the section's columns, such as a use case's steps. */
  groups?: readonly CanvasSectionGroup[] | undefined;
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
  /** The use case's private Frames filter, independent of public selection. */
  useCaseAxes?: string;
}) {
  const store = useShellStore();
  const comparison = useCanvasComparison();
  const fitKey = comparison ? comparison.fitKey(liveKey) : liveKey;
  const frames = withFrameShown(comparison ? comparison.frames(live) : live);
  const covered = comparison?.covered ?? false;
  const pairs = comparison?.pairs ?? false;
  const canvas = useRef<HTMLDivElement>(null);
  // The frames' stage: the canvas between the floating panels and above
  // the zoom pill, to which the markers clip.
  const stage = useRef<HTMLDivElement>(null);
  const handle = useRef<CanvasStageHandle<StageFrame>>(null);
  const documentScroll = useRef<DocumentScroll>(null);
  const control = useMemo(() => ({ canvas, fixed, handle }), [fixed]);
  const embedded = store.context.embedded ?? false;
  useChromeZoom(canvas, handle, embedded);
  useCanvasStageKeys(canvas, handle, fixed);
  const registry = useOptionalShellFrameRegistry();
  const refresh = useGeometryRefresh(registry);
  const compact = !useCanvasLayout();
  const [cursors] = useOwnedState(useEntryOwner(), () => new StageCursorFeed());
  // Only a host that hears the stage's presence draws the remote cursors.
  const presence = useContext(StagePresenceContext) !== undefined;
  const filterScope = JSON.stringify([path, store.state.selection.snapshotId]);
  const filterKey = JSON.stringify([
    store.state.frames,
    useCaseAxes,
    store.state.viewportFilterRevision,
  ]);
  const fitFilter = useMemo(
    () => ({ section: filterScope, filter: filterKey }),
    [filterScope, filterKey],
  );
  const frameGeometry = useStageFrameGeometry(frames);
  const reportView = useStagePresence(
    canvas,
    stage,
    handle,
    registry,
    frameGeometry,
    store.interactive && !covered,
    cursors,
  );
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
    return shown && show && !covered && !fixed ? show(shown) : undefined;
  }, [covered, fixed, show]);
  const statusEnd = useStatusEnd();
  const keyHints = useShellKeyHints(ZOOM_KEYS);
  const openKeys = useOpenKeySheet();
  const active = useCanvasActiveFrame(compact || fixed, path, onEscape);
  const end = active.end;
  const late = useStageLateFrames();
  const emptyClick = useCallback(() => {
    end();
    onEmptyClick?.();
  }, [end, onEmptyClick]);
  return (
    <FrameStageContext value={stage}>
      <LateFramesContext value={late.frames}>
        <CanvasControlContext value={control}>
          <CanvasActiveFrameContext value={active.context}>
            <DocumentScrollContext value={documentScroll}>
              <CanvasStage
                canvasRef={canvas}
                fitFilter={fitFilter}
                fitKey={fitKey}
                fixed={fixed}
                keptView={keptView}
                keyHints={keyHints}
                loading={late.loading}
                onEmptyClick={emptyClick}
                onKeys={openKeys}
                onScroll={(deltaY) => documentScroll.current?.(deltaY)}
                onViewChange={viewChange}
                onViewCommit={reportView}
                overlay={
                  presence ? <RemoteCursorLayer feed={cursors} /> : undefined
                }
                ref={handle}
                routed
                stageRef={stage}
                section={{
                  compact,
                  frames,
                  groups,
                  kind,
                  onCopyPath: (value) =>
                    store.copy(value, `Copied path ${value}`),
                  pairs,
                  path,
                  quietLabel,
                  ...statusEnd,
                  status: status ? <ChangeStatus status={status} /> : undefined,
                  title,
                }}
              />
            </DocumentScrollContext>
          </CanvasActiveFrameContext>
        </CanvasControlContext>
      </LateFramesContext>
    </FrameStageContext>
  );
}
