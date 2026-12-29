/**
 * The canvas: a full-bleed dot grid that holds the selected entry's section,
 * with the zoom pill at the bottom centre of its stage. It keeps the view,
 * the zoom and the position of the section, itself: an entry opens fitted,
 * or in the view that the host keeps for a section of the same layout, and
 * the reader pans and zooms with the pointer, the wheel, a pinch and the
 * pill. A `fixed` canvas holds its section where Fit places it and passes
 * the wheel to its host, which scrolls the document. A host reaches Fit,
 * the zoom steps, the zoom to a box and the hand through the handle that
 * `ref` receives, such as from its keys, and hears of each change of the
 * view. While the host holds the hand, a drag pans the canvas also over a
 * frame. A host that runs no script, such as a static mockup, cannot measure the
 * stage, so it gives the view that the canvas draws, and its zoom pill's
 * controls are pictures of themselves. While a shown frame is late, the
 * canvas holds one status for assistive technology, out of sight.
 */

import {
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";

import {
  CanvasSection,
  type CanvasSectionFrame,
} from "../canvas-section/canvas-section.js";
import { CanvasZoomPill } from "../canvas-zoom-pill/canvas-zoom-pill.js";
import { KeysButton } from "../keys-button/keys-button.js";
import { useMergedRef } from "../merged-ref/merged-ref.js";

import { bindFixedCanvas } from "./canvas-fixed-input.js";
import { bindCanvasGestures, type CanvasGestures } from "./canvas-gestures.js";
import type { CanvasStageProps } from "./canvas-stage-props.js";
import type { CanvasStageHandle } from "./canvas-view-command.js";
import { drawnPosition, panView, wheelZoom, zoomAbout } from "./canvas-view.js";
import { onShieldedFrame, useWheelShield } from "./canvas-wheel-shield.js";
import { onControl, useCanvasEmptyClick } from "./use-canvas-empty-click.js";
import { useCanvasHand } from "./use-canvas-hand.js";
import { UNMEASURED, useCanvasView } from "./use-canvas-view.js";

export {
  bindGestureScale,
  type GestureScaleHandlers,
} from "./canvas-gesture-pinch.js";
export { wheelPixels } from "./canvas-gestures.js";
export {
  fitView,
  wheelZoom,
  zoomAbout,
  ZOOM_MAX,
  ZOOM_MIN,
  type CanvasExtent,
  type CanvasMover,
  type CanvasRect,
  type CanvasView,
  type FitAlign,
} from "./canvas-view.js";
export type { CanvasStageSection } from "./canvas-stage-props.js";
export type {
  CanvasCommand,
  CanvasFitFilter,
  CanvasHostViewChange,
  CanvasStageHandle,
  CanvasViewCommit,
} from "./canvas-view-command.js";
export type { CanvasKeptView } from "./use-canvas-view.js";

/** The pitch of the dot grid, which moves with the section when it pans. */
const GRID_PITCH = 24;

/**
 * The smallest zoom at which the canvas shows the fixed-size tags on its
 * frames, such as a highlight's labels and the selection's name and size
 * tags. Below it, a tag would cover more of a frame than it names, so the
 * tags hide; the marks that they name stay.
 */
export const CANVAS_TAG_ZOOM = 0.6;

/**
 * Whether the fixed-size tags on a frame show at a frame's scale, which
 * counts in whole percent as the zoom pill shows it, so a pill that reads
 * 60% shows the tags.
 */
export function canvasTagsShown(scale: number): boolean {
  return Math.round(scale * 100) >= Math.round(CANVAS_TAG_ZOOM * 100);
}

/**
 * Whether a press lands on the box of a frame whose page takes no input,
 * which `CanvasFrame` marks while it is `held`.
 */
function onHeldFrame(target: EventTarget | null): boolean {
  return (
    target !== null &&
    "closest" in target &&
    (target as Element).closest("[data-canvas-held]") !== null
  );
}

export function CanvasStage<
  Frame extends CanvasSectionFrame = CanvasSectionFrame,
>({
  canvasRef,
  fitFilter,
  fitKey = "",
  fixed = false,
  interactive = true,
  keptView,
  keyHints,
  loading = false,
  onEmptyClick,
  onKeys,
  onScroll,
  onViewChange,
  onViewCommit,
  overlay,
  ref,
  routed = false,
  section,
  stageRef,
  view: given,
}: CanvasStageProps<Frame>) {
  const canvas = useRef<HTMLDivElement>(null);
  const stageBox = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLDivElement>(null);
  const handLayer = useRef<HTMLDivElement>(null);
  const gestures = useRef<CanvasGestures>(undefined);
  const [panning, setPanning] = useState(false);
  const {
    change,
    extent,
    handle,
    padding,
    reading,
    readerRevision,
    stage,
    view,
  } = useCanvasView(stageBox, section, fitKey, keptView, fitFilter, fixed);
  const shown = given ?? view;
  const holds = section !== undefined;
  const hand = useCanvasHand(canvas, holds && !fixed, gestures);
  const stageHandle = useMemo<CanvasStageHandle<Frame>>(
    () => ({ ...handle, holdHand: hand.hold, releaseHand: hand.release }),
    [hand.hold, hand.release, handle],
  );
  const shield = useWheelShield(canvas, stageHandle);
  useImperativeHandle(ref, () => shield.handle, [shield.handle]);

  const viewChange = useRef(onViewChange);
  viewChange.current = onViewChange;
  useEffect(() => {
    if (extent && view !== UNMEASURED) viewChange.current?.(view, extent);
  }, [extent, view]);
  const viewCommit = useRef(onViewCommit);
  viewCommit.current = onViewCommit;
  useEffect(() => {
    if (extent && stage && view !== UNMEASURED)
      viewCommit.current?.({ view, extent, stage, readerRevision });
  }, [extent, readerRevision, stage, view]);

  useCanvasEmptyClick(canvas, onEmptyClick);

  const scroll = useRef(onScroll);
  scroll.current = onScroll;
  useEffect(() => {
    const element = canvas.current;
    if (!element || !holds) return;
    if (fixed)
      return bindFixedCanvas(element, (deltaY) => scroll.current?.(deltaY));
    const bound = bindCanvasGestures(element, () => ({
      holds: (target) => onHeldFrame(target) || onShieldedFrame(target),
      ignores: (target) =>
        onControl(target) ||
        (target instanceof Node && pill.current?.contains(target) === true),
      onHand: (target) =>
        target instanceof Node && handLayer.current?.contains(target) === true,
      pan: (dx, dy) => change((current) => panView(current, dx, dy, "reader")),
      panning: setPanning,
      wheeled: shield.raise,
      zoomBy: (factor, point) =>
        change((current, extent) =>
          zoomAbout(current, extent, current.zoom * factor, point),
        ),
      zoomWheel: (deltaY, point) =>
        change((current, extent) =>
          zoomAbout(current, extent, wheelZoom(current.zoom, deltaY), point),
        ),
    }));
    gestures.current = bound;
    return () => {
      gestures.current = undefined;
      bound.unbind();
    };
  }, [change, fixed, holds]);

  // A pan or a zoom changes no prop of the section, so it does not render
  // the section's frames again.
  const sectionElement = useMemo(
    () =>
      section ? (
        <CanvasSection {...section} padding={padding} reading={reading} />
      ) : null,
    [padding, reading, section],
  );
  const canvasElement = useMergedRef(canvas, canvasRef);
  const stageElement = useMergedRef(stageBox, stageRef);
  const drawn = drawnPosition(shown);
  const keysButton =
    interactive && onKeys !== undefined ? (
      <KeysButton keyHints={keyHints} onPress={onKeys} presentation="pill" />
    ) : null;
  return (
    <div
      className="mbk-canvas mbk-reset"
      data-canvas-compact={section?.compact ? "" : undefined}
      data-canvas-fixed={fixed ? "" : undefined}
      data-canvas-panning={panning ? "" : undefined}
      data-canvas-tags={canvasTagsShown(shown.zoom) ? undefined : "hidden"}
      data-mokly-stage={routed ? "" : undefined}
      ref={canvasElement}
      style={{
        backgroundPosition: `${drawn.x % GRID_PITCH}px ${drawn.y % GRID_PITCH}px`,
      }}
    >
      <div
        aria-hidden="true"
        className="mbk-canvas-stage mbk-reset"
        ref={stageElement}
      />
      {holds ? (
        <>
          <div
            className="mbk-canvas-world mbk-reset"
            style={
              {
                "--mbk-canvas-zoom": shown.zoom,
                transform: `translate(${drawn.x}px, ${drawn.y}px)`,
              } as CSSProperties
            }
          >
            {sectionElement}
          </div>
          <p className="mbk-canvas-status mbk-reset" role="status">
            {loading ? "Loading preview…" : null}
          </p>
          {overlay === undefined ? null : (
            <div className="mbk-canvas-overlay mbk-reset">{overlay}</div>
          )}
          {hand.held ? (
            <div
              aria-hidden="true"
              className="mbk-canvas-hand mbk-reset"
              ref={handLayer}
            />
          ) : null}
          {!fixed || keysButton ? (
            <div
              className={
                fixed
                  ? "mbk-canvas-keys mbk-reset"
                  : "mbk-canvas-pill mbk-reset"
              }
              ref={pill}
            >
              {fixed ? null : (
                <CanvasZoomPill
                  interactive={interactive}
                  keyHints={keyHints}
                  onActualSize={() => handle.run("actual-size")}
                  onFit={handle.fit}
                  onZoomIn={handle.zoomIn}
                  onZoomOut={handle.zoomOut}
                  zoom={shown.zoom}
                />
              )}
              {keysButton}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
