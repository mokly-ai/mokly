/**
 * The canvas zoom: a raised pill, a group named Zoom, that holds Zoom out,
 * the zoom level, Zoom in, and Fit. The zoom level shows the zoom as a whole
 * percentage and is the Zoom to 100% button, whose name names the current
 * zoom. The pill acts through its callbacks; the canvas that shows it holds
 * the zoom. Each button names its keys in `aria-keyshortcuts` and in its key
 * tooltip. In a static depiction that runs no script, each control is a
 * picture of itself.
 */

import { CanvasIcon, type CanvasIconName } from "../icons/icons.js";
import { useKeyTooltip, type KeyHints } from "../key-tooltip/key-tooltip.js";

/** The pill's controls that a host can give keys. */
export type ZoomPillControl = "actualSize" | "fit" | "zoomIn" | "zoomOut";

/** The zoom as the pill shows it: a whole percentage, such as `38%`. */
export function zoomPercent(zoom: number): string {
  return `${Math.round(zoom * 100)}%`;
}

/** Zoom out or Zoom in: a button, or a picture of itself. */
function ZoomStep({
  glyph,
  interactive,
  keyHints,
  keys,
  label,
  onPress,
}: {
  glyph: CanvasIconName;
  interactive: boolean;
  keyHints: KeyHints<ZoomPillControl> | undefined;
  keys: ZoomPillControl;
  label: string;
  onPress(): void;
}) {
  const hint = useKeyTooltip({
    keys: keyHints?.keys[keys],
    label,
    platform: keyHints?.platform,
  });
  if (!interactive)
    return (
      <span
        aria-label={label}
        className="mbk-zoom-step mbk-reset"
        role="img"
        title={label}
      >
        <CanvasIcon name={glyph} />
      </span>
    );
  return (
    <>
      <button
        {...hint.anchor}
        aria-keyshortcuts={hint.keyShortcuts}
        aria-label={label}
        className="mbk-zoom-step mbk-reset"
        onClick={onPress}
        type="button"
      >
        <CanvasIcon name={glyph} />
      </button>
      {hint.tooltip}
    </>
  );
}

/** Fit: a button with its word, or a picture of itself. */
function ZoomFit({
  interactive,
  keyHints,
  onFit,
}: {
  interactive: boolean;
  keyHints: KeyHints<ZoomPillControl> | undefined;
  onFit(): void;
}) {
  const hint = useKeyTooltip({
    keys: keyHints?.keys.fit,
    label: "Fit",
    named: true,
    platform: keyHints?.platform,
  });
  const content = (
    <>
      <CanvasIcon name="fit" size={15} />
      Fit
    </>
  );
  if (!interactive)
    return (
      <span
        aria-label="Fit"
        className="mbk-zoom-fit mbk-reset"
        role="img"
        title="Fit"
      >
        {content}
      </span>
    );
  return (
    <>
      <button
        {...hint.anchor}
        aria-keyshortcuts={hint.keyShortcuts}
        className="mbk-zoom-fit mbk-reset"
        onClick={onFit}
        type="button"
      >
        {content}
      </button>
      {hint.tooltip}
    </>
  );
}

/**
 * The zoom level: the Zoom to 100% button, which shows the zoom and names it,
 * or the zoom as text in a static depiction or without `onActualSize`.
 */
function ZoomLevel({
  interactive,
  keyHints,
  onActualSize,
  zoom,
}: {
  interactive: boolean;
  keyHints: KeyHints<ZoomPillControl> | undefined;
  onActualSize: (() => void) | undefined;
  zoom: number;
}) {
  const label = "Zoom to 100%";
  const hint = useKeyTooltip({
    keys: keyHints?.keys.actualSize,
    label,
    platform: keyHints?.platform,
  });
  const percent = zoomPercent(zoom);
  if (!interactive || onActualSize === undefined)
    return <span className="mbk-zoom-value mbk-reset">{percent}</span>;
  return (
    <>
      <button
        {...hint.anchor}
        aria-keyshortcuts={hint.keyShortcuts}
        aria-label={`${label}, now ${percent}`}
        className="mbk-zoom-value mbk-reset"
        onClick={onActualSize}
        type="button"
      >
        {percent}
      </button>
      {hint.tooltip}
    </>
  );
}

export function CanvasZoomPill({
  interactive = true,
  keyHints,
  onActualSize,
  onFit,
  onZoomIn,
  onZoomOut,
  zoom,
}: {
  /**
   * Whether the controls are buttons, as they are by default. A static
   * depiction that runs no script sets `false`, which draws each control as
   * a picture of itself, named by what it would do.
   */
  interactive?: boolean;
  /** The keys of the pill's buttons, which their tooltips name. */
  keyHints?: KeyHints<ZoomPillControl> | undefined;
  /**
   * Receives each press of the zoom level, which zooms to 100%. Without it
   * the zoom level is text.
   */
  onActualSize?: (() => void) | undefined;
  /** Receives each press of Fit. */
  onFit(): void;
  /** Receives each press of Zoom in. */
  onZoomIn(): void;
  /** Receives each press of Zoom out. */
  onZoomOut(): void;
  /** The canvas's zoom, where 1 is 100%. */
  zoom: number;
}) {
  return (
    <div aria-label="Zoom" className="mbk-zoom-pill mbk-reset" role="group">
      <ZoomStep
        glyph="zoom-out"
        interactive={interactive}
        keyHints={keyHints}
        keys="zoomOut"
        label="Zoom out"
        onPress={onZoomOut}
      />
      <ZoomLevel
        interactive={interactive}
        keyHints={keyHints}
        onActualSize={onActualSize}
        zoom={zoom}
      />
      <ZoomStep
        glyph="zoom-in"
        interactive={interactive}
        keyHints={keyHints}
        keys="zoomIn"
        label="Zoom in"
        onPress={onZoomIn}
      />
      <span aria-hidden="true" className="mbk-zoom-rule mbk-reset" />
      <ZoomFit interactive={interactive} keyHints={keyHints} onFit={onFit} />
    </div>
  );
}
