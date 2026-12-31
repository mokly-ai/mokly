/** The custom properties that place a canvas frame at its nominal size. */

import type { CSSProperties } from "react";

/**
 * The frame's nominal size, which its box reads, and the box of its
 * document: the nominal size rounded up to whole pixels, so a document
 * whose measured size holds a fraction of a pixel fits without a scrollbar.
 * The frame's box clips that fraction.
 */
export function sizeStyle(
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
