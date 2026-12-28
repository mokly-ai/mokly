/**
 * A panel that floats over the canvas: the catalogue at the canvas's left
 * edge, or the right panel at its right edge, 8px from the canvas's top,
 * bottom and outer edge, with a 12px radius, a hairline and a soft shadow.
 * Below the layout breakpoint the panel is a bottom sheet instead, which
 * shows only while it is open. The sheet spans the area that it covers and
 * opens at its compact height. Its grabber, the accessible size toggle,
 * switches it to its expanded height and back, also with a drag, and its
 * close control closes it. The grabber and the close control stand outside
 * the panel's body. An optional head, such as the right panel's tabs, stands
 * above the body and stays in place while the body scrolls. The sheet is not
 * modal, and a closed sheet stays mounted, so its content keeps its state.
 * In a static depiction that runs no script, the grabber and the close
 * control are pictures of themselves. The right panel with `resize` takes
 * the reader's width through a separator on its left edge, which the sheet
 * does not draw. The right panel fits its content, up to its full height,
 * and animates each change of that height, where the catalogue always takes
 * its full height.
 */

import {
  useId,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type Ref,
} from "react";

import { CanvasIcon } from "../icons/canvas-icons.js";
import { useMergedRef } from "../merged-ref/merged-ref.js";

import { usePanelFit } from "./panel-fit.js";
import { PanelResize, type ResizeActions } from "./panel-resize.js";
import { PanelRoomContext } from "./panel-room.js";
import { SheetGrab, SheetGrabPicture } from "./sheet-grab.js";

export { compactSheetTop, compactSheetTopIn } from "./sheet-heights.js";

/** The state of the sheet that the panel is below the layout breakpoint. */
export interface FloatingPanelSheet {
  /** Whether the open sheet takes its expanded height. */
  expanded: boolean;
  /** Receives each press of the close control. */
  onClose(): void;
  /** Receives the height that the grabber asks for. */
  onExpandedChange(expanded: boolean): void;
  /** Whether the sheet is open. */
  open: boolean;
}

/** The edge of the canvas at which a panel floats. */
export type FloatingPanelSide = "left" | "right";

/**
 * The width of a resizable panel and the callbacks of its separator. The
 * host bounds each width that the separator asks for, and states the shown
 * width on the shell root as `--mbk-resized-panel-width`, which the panel
 * and the canvas's end inset read.
 */
export interface FloatingPanelResize extends ResizeActions {
  /** The widest panel, in pixels. */
  maximum: number;
  /** The narrowest panel, in pixels. */
  minimum: number;
  /** The width that a double click restores, in pixels. */
  startingWidth: number;
  /** The panel's width, in pixels. */
  width: number;
}

/** The close control of the sheet, or a picture of it. */
function SheetClose({
  interactive,
  noun,
  onClose,
}: {
  interactive: boolean;
  noun: string;
  onClose(): void;
}) {
  const label = `Close ${noun}`;
  const glyph = <CanvasIcon name="close" size={18} />;
  if (!interactive)
    return (
      <span
        aria-label={label}
        className="mbk-float-close mbk-reset"
        data-sheet-close=""
        role="img"
        title={label}
      >
        {glyph}
      </span>
    );
  return (
    <button
      aria-label={label}
      className="mbk-float-close mbk-reset"
      data-sheet-close=""
      onClick={onClose}
      title={label}
      type="button"
    >
      {glyph}
    </button>
  );
}

export function FloatingPanel({
  children,
  head,
  id,
  interactive = true,
  label,
  noun,
  ref,
  resize,
  scroll = false,
  sheet,
  side,
}: {
  /** The panel's content. */
  children?: ReactNode;
  /**
   * A strip above the body, such as the right panel's tabs, which stays in
   * place while the body scrolls.
   */
  head?: ReactNode;
  /**
   * The panel's id, unique in the document, which the resize separator
   * names. Without it a resizable panel takes a generated id, and another
   * panel has none.
   */
  id?: string | undefined;
  /**
   * Whether the sheet's grabber and close control are buttons, as they are
   * by default. A static depiction that runs no script sets `false`, which
   * draws each as a picture of itself, named by what it would do.
   */
  interactive?: boolean;
  /**
   * The panel's accessible name, which makes it a region. A panel whose
   * content names itself, such as the catalogue's navigation, leaves it out.
   */
  label?: string | undefined;
  /**
   * What the panel holds, in lower case, such as `catalogue` or `panel`. It
   * names the sheet's controls: `Close catalogue`, `Expand catalogue`, and
   * `Make catalogue compact`.
   */
  noun: string;
  /** Receives the panel. */
  ref?: Ref<HTMLElement> | undefined;
  /**
   * The width and the separator's callbacks of the right panel, which the
   * reader resizes. A panel at the left edge, such as the catalogue, draws
   * its separator in its content and ignores it. Without it the panel keeps
   * its stylesheet's width and draws no separator.
   */
  resize?: FloatingPanelResize | undefined;
  /**
   * Whether the panel's body scrolls its content. Without it, the content
   * fills the body and scrolls its own parts, as the catalogue does.
   */
  scroll?: boolean;
  sheet: FloatingPanelSheet;
  side: FloatingPanelSide;
}) {
  const [dragHeight, setDragHeight] = useState<number>();
  const own = useRef<HTMLElement>(null);
  const panelRef = useMergedRef(own, ref);
  const room = usePanelFit(own, side === "right");
  const resizable = resize !== undefined && side === "right";
  // Only a panel that its separator names needs an id: the host's, or a
  // generated one. A panel without either keeps no id, so a host that
  // scopes the ids of its root finds none that it did not give.
  const generatedId = useId();
  const panelId = id ?? (resizable ? generatedId : undefined);
  const style: CSSProperties | undefined =
    dragHeight === undefined ? undefined : { height: `${dragHeight}px` };
  return (
    <section
      aria-label={label}
      className="mbk-float mbk-reset"
      data-floating-panel={side}
      data-resize-ready={resizable ? "" : undefined}
      data-sheet-dragging={dragHeight === undefined ? undefined : ""}
      data-sheet-expanded={sheet.expanded ? "" : undefined}
      data-sheet-open={sheet.open ? "" : undefined}
      id={panelId}
      ref={panelRef}
      style={style}
    >
      {interactive ? (
        <SheetGrab
          expanded={sheet.expanded}
          noun={noun}
          onDrag={setDragHeight}
          onExpandedChange={sheet.onExpandedChange}
        />
      ) : (
        <SheetGrabPicture expanded={sheet.expanded} noun={noun} />
      )}
      <SheetClose
        interactive={interactive}
        noun={noun}
        onClose={sheet.onClose}
      />
      {head === undefined ? null : (
        <div className="mbk-float-head mbk-reset">{head}</div>
      )}
      <div
        className="mbk-float-body mbk-reset"
        data-floating-scroll={scroll ? "" : undefined}
      >
        <PanelRoomContext.Provider value={room}>
          {children}
        </PanelRoomContext.Provider>
      </div>
      {resizable ? (
        <PanelResize
          actions={resize}
          controls={panelId ?? generatedId}
          edge="left"
          label={`Resize ${noun}`}
          maximum={resize.maximum}
          minimum={resize.minimum}
          operable={interactive}
          part="panel"
          startingWidth={resize.startingWidth}
          width={resize.width}
        />
      ) : null}
    </section>
  );
}
