import { CanvasGlyph } from "./glyphs.js";
import type { PointerProps } from "./pointer.js";

/**
 * The reader's pointer at the centre of the box that its caller places: the
 * hand of a mouse, its fingertip on the point, or the ring of a tap. It
 * pictures the reader's input, not a part of the viewer, so assistive
 * technology skips it, and its marks keep their size at every zoom.
 */
export function PointerView({ kind }: PointerProps) {
  return (
    <span aria-hidden="true" className="cv-pointer" data-cv-pointer={kind}>
      {kind === "mouse" ? <CanvasGlyph name="pointer" size={22} /> : null}
    </span>
  );
}
