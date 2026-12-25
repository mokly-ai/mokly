/**
 * One frame on the canvas: a bare rectangle at its nominal size times the
 * canvas's zoom, with a hairline ring and a soft shadow, and no bezel, notch
 * or browser bar. It paints the opaque preview surface of its own scheme
 * and holds its document at the nominal size, scaled by the zoom, so the
 * document lays out at the same size at every zoom. A mono label stands
 * above its left edge, the glyph of its kind and its name, and the size tag
 * above its right edge; a frame too narrow for both keeps the label. A
 * reading frame reflows its document instead, so it has no size tag.
 *
 * A use case's step frame leads its label with the step's number, its name
 * is the link that opens the step's screen, and the step's description reads
 * muted below the label. A frame whose view was never captured keeps its
 * place, its size and its label, and holds a note in its place in place of
 * a document. In a comparison, a frame of Side by side leads its label with
 * the tag of its version, and what lies over the document, such as Swipe's
 * divider, keeps its size at every zoom. The frame's marks, such as the
 * canvas selection, stand over its document and outside its clip, so they can
 * reach beyond the frame's edges.
 *
 * A late frame, whose page is not ready a while after its load started,
 * shows a small `Loading…` note in its middle, in the style of the error
 * note. It dims the earlier page that it still shows under the veil of a
 * dimmed frame, also while it is active. With no earlier page, it shows the
 * note alone, with no veil, also while another frame is active.
 */

import { useId, type CSSProperties, type ReactNode, type Ref } from "react";

import type {
  FrameRetry,
  FrameScheme,
} from "../preview-frame/preview-frame.js";

import { FrameBox } from "./frame-box.js";
import {
  FrameLabel,
  type CanvasFrameLink,
  type CanvasFrameSide,
} from "./frame-label.js";

export type { CanvasFrameLink, CanvasFrameSide } from "./frame-label.js";

/**
 * What a frame shows: a screen's `desktop` or `mobile` view, a `component`'s
 * view, or the `document` of a page or a Markdown document.
 */
export type CanvasFrameKind = "component" | "desktop" | "document" | "mobile";

/**
 * How a late frame stands: `kept` over the earlier page that it still shows,
 * or `empty` before its first page.
 */
export type CanvasFrameLate = "empty" | "kept";

/**
 * A frame's size tag: its nominal width and height in whole CSS pixels,
 * rounded, such as `1280 × 800`, or `148 × 86` for a component's document of
 * 147.73 × 86.
 */
export function frameSizeTag(width: number, height: number): string {
  return `${Math.round(width)} × ${Math.round(height)}`;
}

/**
 * The frame's nominal size, which its box reads, and the box of its
 * document: the nominal size rounded up to whole pixels, so a document
 * whose measured size holds a fraction of a pixel fits without a scrollbar.
 * The frame's box clips that fraction.
 */
function sizeStyle(
  width: number | undefined,
  height: number | undefined,
): CSSProperties | undefined {
  if (width === undefined || height === undefined) return undefined;
  return {
    "--mbk-canvas-frame-document-height": Math.ceil(height),
    "--mbk-canvas-frame-document-width": Math.ceil(width),
    "--mbk-canvas-frame-height": height,
    "--mbk-canvas-frame-width": width,
  } as CSSProperties;
}

export function CanvasFrame({
  children,
  description,
  dimmed = false,
  error = false,
  focusVisible = false,
  height,
  held = false,
  kind,
  label,
  labelRef,
  late,
  lightOnly = false,
  loading = false,
  link,
  marks,
  onSelect,
  outdated = false,
  overlay,
  place,
  retry,
  scheme,
  selected = false,
  side,
  step,
  unsized = false,
  wheelPans = false,
  width,
}: {
  /** The frame's document, such as a `PreviewIframe`. Without it, the preview is unavailable. */
  children?: ReactNode;
  /**
   * A line below the label, such as a use-case step's description. It reads
   * muted, and a line too long for the frame ends in an ellipsis.
   */
  description?: string | undefined;
  /**
   * Whether the frame dims, such as while another frame of the canvas is
   * active: a veil of the canvas colour lies over its document. Its label,
   * its description, its overlay, and its marks stay clear. The dimming
   * changes no input.
   */
  dimmed?: boolean;
  /** Whether the frame's document failed to load. */
  error?: boolean;
  /**
   * Whether the frame's document shows keyboard focus, as the document
   * reports it, which draws the focus glow on the frame's box.
   */
  focusVisible?: boolean;
  /**
   * The nominal height in CSS pixels, which can hold a fraction of a pixel,
   * as a component's measured document does. A reading frame leaves it out
   * and takes the reading size that its section gives.
   */
  height?: number | undefined;
  /**
   * Whether the frame's page takes no input, such as while the host waits
   * for its document to apply a state. A press, a drag, or a swipe that
   * starts over the frame's box then moves nothing, and the wheel and a
   * pinch there move the canvas. The host keeps the document itself from
   * input, such as with the `inert` of `PreviewIframe`.
   */
  held?: boolean;
  kind: CanvasFrameKind;
  /** The frame's name, such as `Desktop · Light` or `payment-terms.md`. */
  label: string;
  /** Receives the frame's label, such as for a host that places it in view. */
  labelRef?: Ref<HTMLElement> | undefined;
  /**
   * Whether the frame is late, and whether it still shows an earlier page,
   * which then dims under the veil. The host decides when a frame is late.
   */
  late?: CanvasFrameLate | undefined;
  /**
   * Whether the frame keeps its light view while Dark is chosen, because its
   * view has no dark render. The label then adds `Light only`.
   */
  lightOnly?: boolean;
  /**
   * Whether the frame's document is on its way, such as while the host
   * waits before it loads the page. A frame without a document then shows
   * no unavailable note.
   */
  loading?: boolean;
  /**
   * The link that the frame's name is, with a chevron, such as the link of a
   * use-case step that opens the step's screen.
   */
  link?: CanvasFrameLink | undefined;
  /**
   * The frame's marks, unclipped over its document, such as the canvas
   * selection, which the frame's scale places.
   */
  marks?: ReactNode;
  /**
   * Receives each press of the frame's name, which makes the name a button,
   * such as on a variant set, where a press selects the frame.
   */
  onSelect?: (() => void) | undefined;
  /**
   * Whether an earlier version of Mokly built the frame's document, so the
   * frame cannot read it and trying again cannot help.
   */
  outdated?: boolean;
  /**
   * What lies over the frame's document inside its box, at the frame's size
   * rather than the document's, so it keeps its size at every zoom, such as
   * Swipe's divider.
   */
  overlay?: ReactNode;
  /**
   * What stands in the frame's place in place of its document, such as the
   * note of a view that was never captured. The place keeps the frame's size
   * and label, but draws no surface, ring, shadow or size tag, and what it
   * holds keeps its size at every zoom.
   */
  place?: ReactNode;
  /** Try again on the line of a document that failed to load. */
  retry?: FrameRetry | undefined;
  /** The scheme of the frame's document, whose preview surface it paints. */
  scheme: FrameScheme;
  /** Whether the frame holds the selection, which lights its label. */
  selected?: boolean;
  /**
   * The version that a frame of Side by side shows, whose tag, Before or
   * Current, leads the label.
   */
  side?: CanvasFrameSide | undefined;
  /** The number of a use case's step, which leads the label in a dark tag. */
  step?: number | undefined;
  /**
   * Whether the host does not know the frame's size yet, such as while it
   * measures a component's document that loaded out of sight. The frame keeps
   * its place and its document's layout, and nothing of it shows.
   */
  unsized?: boolean;
  /**
   * Whether the wheel over the frame pans the canvas, not the frame's
   * document, as for each frame but the active one. While the wheel or a
   * pinch moves the canvas, the document of such a frame then takes no
   * pointer input, until the pointer moves, so that the next swipe over it
   * moves the canvas to its end. A press on its box then moves nothing.
   */
  wheelPans?: boolean;
  /**
   * The nominal width in CSS pixels, which can hold a fraction of a pixel;
   * a reading frame leaves it out.
   */
  width?: number | undefined;
}) {
  const descriptionId = useId();
  const placed = place !== undefined && place !== null;
  return (
    <figure
      aria-describedby={description ? descriptionId : undefined}
      className="mbk-canvas-frame mbk-reset"
      data-canvas-frame={kind}
      data-canvas-place={placed ? "" : undefined}
      data-canvas-side={side}
      data-dimmed={dimmed ? "" : undefined}
      data-focus-visible={focusVisible ? "" : undefined}
      data-late={late}
      data-preview-color-scheme={scheme}
      data-selected={selected ? "" : undefined}
      data-unsized={unsized ? "" : undefined}
      data-wheel-pans={wheelPans ? "" : undefined}
      style={sizeStyle(width, height)}
    >
      <FrameLabel
        kind={kind}
        label={label}
        labelRef={labelRef}
        lightOnly={lightOnly}
        link={link}
        onSelect={onSelect}
        selected={selected}
        side={side}
        size={
          kind !== "document" &&
          !placed &&
          width !== undefined &&
          height !== undefined
            ? frameSizeTag(width, height)
            : undefined
        }
        step={step}
      />
      {description ? (
        <p
          className="mbk-canvas-frame-description mbk-reset"
          id={descriptionId}
        >
          {description}
        </p>
      ) : null}
      {placed ? (
        <div className="mbk-canvas-frame-place mbk-reset">{place}</div>
      ) : (
        <FrameBox
          error={error}
          held={held}
          late={late !== undefined}
          loading={loading}
          outdated={outdated}
          overlay={overlay}
          retry={retry}
        >
          {children}
        </FrameBox>
      )}
      {marks}
    </figure>
  );
}
