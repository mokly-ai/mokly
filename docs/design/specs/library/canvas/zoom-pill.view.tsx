import type { ReactNode } from "react";

import { mockLink } from "@mokly/mokly";

import { useCurrentPage } from "../../parts/design_navigation.js";
import type { DesignDestination } from "../../parts/destinations.js";
import { KeyHint } from "../controls/key_hint.js";
import { keyRow } from "../controls/key_table.js";

import { CanvasGlyph } from "./glyphs.js";
import type { ZoomPillProps } from "./zoom-pill.js";

/** The commands of the pill's controls, as the key table names them. */
type ZoomCommand = NonNullable<ZoomPillProps["hint"]>;

/** The key of each control, as `aria-keyshortcuts` names it. */
const SHORTCUTS = {
  "zoom-out": "-",
  "zoom-in": "=",
  "actual-size": "Shift+0",
  fit: "Shift+1",
} as const satisfies Record<ZoomCommand, string>;

/**
 * One zoom control: a link to the artboard that shows its outcome, current
 * where that artboard is the rendered one, or else a picture of itself. A
 * control without text names itself with its label. Each names its key, and
 * the hovered one holds its tooltip.
 */
function ZoomControl({
  children,
  className,
  command,
  hint,
  label,
  named,
  to,
}: {
  children: ReactNode;
  className: string;
  command: ZoomCommand;
  hint: ZoomCommand | undefined;
  label: string;
  /** Whether the visible text already names the control. */
  named?: boolean;
  to: DesignDestination | undefined;
}) {
  const current = useCurrentPage();
  const name = named ? {} : { "aria-label": label };
  const tip =
    hint === command ? <KeyHint row={keyRow(command)} side="above" /> : null;
  if (to === undefined)
    return (
      <span className={className} {...(named ? {} : { role: "img" })} {...name}>
        {children}
        {tip}
      </span>
    );
  return (
    <a
      aria-current={current(to)}
      aria-keyshortcuts={SHORTCUTS[command]}
      className={className}
      href={mockLink(to)}
      {...name}
    >
      {children}
      {tip}
    </a>
  );
}

/**
 * The canvas zoom at the bottom of the stage: zoom out, the zoom level, zoom
 * in, and Fit. The zoom level zooms to 100%, and its name keeps the level
 * that it shows. A static artboard runs no script, so each control links to
 * the artboard that shows its outcome, and a control without one is a
 * picture of itself. The Fit presentation is the dock's Fit on a phone,
 * where the reader pinches to zoom.
 */
export function ZoomPillView({
  actualSizeDestination,
  fitDestination,
  hint,
  presentation,
  zoom,
  zoomInDestination,
  zoomOutDestination,
}: ZoomPillProps) {
  if (presentation === "fit")
    return (
      <ZoomControl
        className="cv-zoom-fit cv-zoom-fit--icon"
        command="fit"
        hint={hint}
        label="Fit"
        to={fitDestination}
      >
        <CanvasGlyph name="fit" size={19} />
      </ZoomControl>
    );
  return (
    <div aria-label="Zoom" className="cv-zoom" role="group">
      <ZoomControl
        className="cv-zoom-step"
        command="zoom-out"
        hint={hint}
        label="Zoom out"
        to={zoomOutDestination}
      >
        <CanvasGlyph name="minus" />
      </ZoomControl>
      <ZoomControl
        className="cv-zoom-value"
        command="actual-size"
        hint={hint}
        label={`Zoom to 100%, now ${zoom}%`}
        to={actualSizeDestination}
      >
        {zoom}%
      </ZoomControl>
      <ZoomControl
        className="cv-zoom-step"
        command="zoom-in"
        hint={hint}
        label="Zoom in"
        to={zoomInDestination}
      >
        <CanvasGlyph name="plus" />
      </ZoomControl>
      <span aria-hidden="true" className="cv-zoom-rule" />
      <ZoomControl
        className="cv-zoom-fit"
        command="fit"
        hint={hint}
        label="Fit"
        named
        to={fitDestination}
      >
        <CanvasGlyph name="fit" size={15} />
        Fit
      </ZoomControl>
    </div>
  );
}
