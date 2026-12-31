/**
 * The view of one canvas: the stage that its box measures, the section's
 * zoom and position, and the commands of its handle. A section opens fitted,
 * or in the view that the host keeps for it, and refits while Fit placed it,
 * when the stage changes size or the section's lengths change; after the
 * reader or the host moves it, the view stays until the next Fit. The view
 * records who placed it, so a host's move does not carry to the next
 * section as the reader's.
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  type RefObject,
} from "react";

import { fixedLayout, fixedView } from "../canvas-section/fixed-layout.js";
import {
  readingSize,
  sectionExtent,
  type CanvasCell,
  type CanvasPadding,
  type CanvasSectionKind,
  type CanvasSize,
} from "../canvas-section/section-layout.js";

import {
  applyCanvasCommand,
  type CanvasFitFilter,
  type CanvasViewChange,
  type CanvasViewCommand,
  type CanvasViewHandle,
  type CanvasViewState,
} from "./canvas-view-command.js";
import { pageZooms, viewCommands } from "./canvas-view-handle.js";
import {
  fitView,
  sameExtent,
  type CanvasExtent,
  type CanvasRect,
  type CanvasView,
  type FitAlign,
} from "./canvas-view.js";
import { isMeasuredStage, useMeasuredStage } from "./use-measured-stage.js";

/**
 * A view that the reader left on a section, and that section's tracks, which
 * a host keeps so that the next section of the same layout opens in it.
 */
export interface CanvasKeptView {
  extent: CanvasExtent;
  view: CanvasView;
}

/** The view before the stage is measured; the first measurement fits it. */
export const UNMEASURED: CanvasView = { placedBy: "fit", x: 0, y: 0, zoom: 1 };

/**
 * The view that a section opens in: the kept view when the reader moved it
 * on a section of the same tracks, so its frames stay in their place, and
 * the placed view otherwise. A kept view that Fit placed fits the new section
 * again.
 */
function openedView(
  kept: CanvasKeptView | undefined,
  extent: CanvasExtent,
  place: () => CanvasView,
): CanvasView {
  // A copy is a new view, so the host hears of it with the new section.
  return kept &&
    kept.view.placedBy === "reader" &&
    sameExtent(kept.extent, extent)
    ? { ...kept.view }
    : place();
}

/**
 * The view of a canvas whose stage `box` covers, for the shown section. A
 * section that opens, by its first measurement or a new `fitKey`, takes the
 * view that `kept` gives when its tracks are the same, and fits otherwise.
 * Nothing moves a `fixed` view, also as it turns fixed. A fixed document takes
 * the layout of `fixed-layout.ts`, which has no zoom, and Fit places any other
 * fixed section.
 */
export function useCanvasView<Frame extends CanvasCell>(
  box: RefObject<HTMLDivElement | null>,
  section:
    | {
        compact?: boolean | undefined;
        frames: readonly Frame[];
        groups?: readonly { column: number }[] | undefined;
        kind: CanvasSectionKind;
        pairs?: boolean | undefined;
      }
    | undefined,
  fitKey: string,
  kept: (() => CanvasKeptView | undefined) | undefined,
  fitFilter: CanvasFitFilter | undefined,
  fixed = false,
): {
  change(next: CanvasViewChange): void;
  extent: CanvasExtent | undefined;
  handle: CanvasViewHandle<Frame>;
  /** The padding of a fixed document's section. */
  padding: CanvasPadding | undefined;
  reading: CanvasSize;
  readerRevision: number;
  stage: CanvasRect | undefined;
  view: CanvasView;
} {
  const stage = useMeasuredStage(box);
  const compact = section?.compact ?? false;
  const reads = fixed && section?.kind === "document";
  const layout = useMemo(
    () => (reads && stage ? fixedLayout(stage, compact) : undefined),
    [compact, reads, stage],
  );
  const reading = useMemo(
    () =>
      layout?.reading ?? readingSize(stage ?? { height: 0, width: 0 }, compact),
    [compact, layout, stage],
  );
  const computed = section
    ? sectionExtent(
        section.kind,
        section.frames,
        reading,
        compact,
        section.pairs ?? false,
        layout?.padding,
        section.groups?.map(({ column }) => column),
      )
    : undefined;
  // The extent keeps its identity while its value stays the same, so a
  // host's render that changes no length refits nothing.
  const extentKey = computed ? JSON.stringify(computed) : "";
  const extent = useMemo(() => computed, [extentKey]);
  const [state, dispatch] = useReducer(
    (
      current: CanvasViewState<Frame>,
      command: CanvasViewCommand<Frame>,
    ): CanvasViewState<Frame> =>
      section && extent && isMeasuredStage(stage)
        ? applyCanvasCommand(current, command, {
            extent,
            stage,
            frames: section.frames,
          })
        : current,
    { view: UNMEASURED, readerRevision: 0, hostRevision: 0, pendingHosts: [] },
  );
  const committedHost = useRef(0);
  useLayoutEffect(() => {
    committedHost.current = state.hostRevision;
  }, [state.hostRevision]);
  useEffect(() => {
    if (state.pendingHosts.length > 0)
      dispatch({ source: "host", settle: state.hostRevision });
  }, [state.hostRevision, state.pendingHosts]);

  // The compact layout stands its section at the stage's top.
  const align: FitAlign = compact ? "start" : "centre";
  const alignment = useRef(align);
  alignment.current = align;

  const keep = useRef(kept);
  keep.current = fixed ? undefined : kept;
  const held = useRef(fixed);
  held.current = fixed;
  const fitted = useRef<
    | {
        align: FitAlign;
        extent: CanvasExtent;
        fitKey: string;
        filter: CanvasFitFilter | undefined;
        fixed: boolean;
        stage: CanvasRect;
      }
    | undefined
  >(undefined);
  useLayoutEffect(() => {
    if (!extent || !isMeasuredStage(stage)) return;
    const previous = fitted.current;
    const opens = previous?.fitKey !== fitKey || (fixed && !previous.fixed);
    fitted.current = { align, extent, fitKey, filter: fitFilter, fixed, stage };
    if (
      !opens &&
      previous.extent === extent &&
      previous.stage === stage &&
      previous.align === align
    )
      return;
    const readerFit =
      opens &&
      previous?.stage === stage &&
      previous.align === align &&
      fitFilter &&
      previous.filter?.section === fitFilter.section &&
      previous.filter.filter !== fitFilter.filter;
    const place = (extent: CanvasExtent, stage: CanvasRect) =>
      layout ? fixedView(layout, stage, align) : fitView(extent, stage, align);
    // The host's kept view is read once, as the section opens.
    const left = opens ? keep.current?.() : undefined;
    dispatch({
      source: readerFit ? "reader" : "layout",
      opens,
      move: (current, extent, stage) =>
        opens
          ? openedView(left, extent, () => place(extent, stage))
          : current.placedBy === "fit"
            ? place(extent, stage)
            : current,
    });
  }, [align, extent, fitFilter, fitKey, fixed, layout, stage]);

  const change = useCallback(
    (move: CanvasViewChange, source: "layout" | "reader" = "reader") => {
      if (!held.current) dispatch({ source, move });
    },
    [],
  );
  const handle = useMemo<CanvasViewHandle<Frame>>(
    () => ({
      ...viewCommands(change, () => alignment.current),
      ...pageZooms(change, box),
      applyHostView: (move, reportedReaderRevision) => {
        if (held.current) return;
        dispatch({
          source: "host",
          afterCommit: committedHost.current,
          request: { move, reportedReaderRevision },
        });
      },
    }),
    [box, change],
  );
  return {
    change,
    extent,
    handle,
    padding: layout?.padding,
    reading,
    readerRevision: state.readerRevision,
    stage,
    view: state.view,
  };
}
