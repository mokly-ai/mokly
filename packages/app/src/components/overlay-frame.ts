import type { CSSProperties } from "react";
import type { ViewStyle } from "react-native";

/** The most height that a compact sheet takes. */
const sheetHeight = "84vh";

/**
 * The registered panel frame's geometry, which every overlay the product opens
 * shares: a centered card at most `maxWidth` wide and 76vh tall on a pointer
 * surface, and a bottom sheet flush to the edge, 16px on its top corners only
 * and at most 84vh, on a compact one. The package's modal frame draws either.
 */
export function overlaySurface(compact: boolean, maxWidth: number): ViewStyle {
  return compact
    ? {
        width: "100%",
        maxHeight: sheetHeight as unknown as number,
        borderTopLeftRadius: 16,
        borderTopRightRadius: 16,
      }
    : {
        maxWidth,
        width: "100%",
        maxHeight: "76vh" as unknown as number,
        borderRadius: 10,
      };
}

/**
 * The frame's own header is not drawn: the overlay's bar carries its single
 * title and its own control, so the frame renders only the target its
 * `aria-labelledby` points at, hidden from view and from assistive technology.
 */
export const hiddenFrameHeader: ViewStyle = { display: "none" };

/**
 * A React Native view does not shrink by default, so the frame's body is told
 * it may: otherwise it grows to its content and the overlay's own scroll
 * region never engages inside the capped surface.
 */
export const overlayFrameBody: ViewStyle = {
  padding: 0,
  flexGrow: 1,
  flexShrink: 1,
  minHeight: 0,
};

/** The grab handle that the package's sheet draws above its content, in px. */
const sheetGrip = 14;

/**
 * The cap of the panel inside the frame. The package's sheet lets its content
 * grow past the height of the sheet and does not scroll it, so on a compact
 * surface the panel takes the height of the sheet as its own cap, less the
 * grip above it. The panel's bar then stays in place and its body scrolls. The
 * frame bounds a centered card itself. `height` is the sheet's fixed height,
 * when it has one.
 */
export function overlayPanelCap(
  compact: boolean,
  height = sheetHeight,
): CSSProperties | undefined {
  return compact
    ? { maxHeight: `calc(${height} - ${sheetGrip}px)` }
    : undefined;
}
