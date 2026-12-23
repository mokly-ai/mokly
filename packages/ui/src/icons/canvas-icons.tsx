// The glyphs of the canvas, on the 16-unit grid of the Canvas design: the
// kinds of frame that a frame's label starts with, the zoom pill's controls,
// the controls of the compact layout: the dock, a sheet's close control,
// the frame picker's chevron, the keyboard of the key sheet's button, the
// catalogue foot's branch, and the grip of Swipe's divider, the parts of the
// right panel: the Frames filter's toggles and switch, the chip of a selected
// frame, and the arrow of a link that leaves the catalogue, the glyphs of
// what a selection names: an element's tag and the entry's screen, the slot
// glyph of a Layers row, the glyphs of the Detail and Props tabs, the undo of
// an edited prop, and the parts of presence: Go to, Follow, and the retry of a
// reconnect. They stroke at 1.5 units in `currentColor`, as the Canvas design
// library draws them, and the icons entry exports them.

import type { ReactNode } from "react";

/** The canvas glyphs: a frame's kind, and the canvas's controls. */
export type CanvasIconName =
  | "branch"
  | "browse"
  | "changes"
  | "chevron"
  | "close"
  | "component"
  | "dark"
  | "desktop"
  | "document"
  | "element"
  | "external"
  | "fit"
  | "follow"
  | "frame"
  | "go-to"
  | "grip"
  | "highlight"
  | "info"
  | "inspect"
  | "keyboard"
  | "layers"
  | "light"
  | "mobile"
  | "retry"
  | "screen"
  | "sliders"
  | "slot"
  | "undo"
  | "zoom-in"
  | "zoom-out";

/** The strokes of each glyph on its 16-unit grid. */
const STROKES: Record<CanvasIconName, () => ReactNode> = {
  branch: () => (
    <>
      <circle cx={4.5} cy={3.6} r={1.6} />
      <circle cx={4.5} cy={12.4} r={1.6} />
      <circle cx={11.5} cy={5.4} r={1.6} />
      <path d="M4.5 5.2v5.6M11.5 7c0 2.6-2.4 3.3-5.6 4" />
    </>
  ),
  // An open eye: the canvas shows the page as a reader uses it.
  browse: () => (
    <>
      <path d="M1.8 8c1.5-2.9 3.7-4.4 6.2-4.4s4.7 1.5 6.2 4.4c-1.5 2.9-3.7 4.4-6.2 4.4S3.3 10.9 1.8 8z" />
      <circle cx={8} cy={8} r={2.1} />
    </>
  ),
  changes: () => (
    <>
      <rect height={11.6} rx={2.6} width={11.6} x={2.2} y={2.2} />
      <path d="M8 2.2v11.6" />
      <path
        d="M8 2.2h3.2a2.6 2.6 0 0 1 2.6 2.6v6.4a2.6 2.6 0 0 1-2.6 2.6H8z"
        fill="currentColor"
        fillOpacity={0.28}
        stroke="none"
      />
    </>
  ),
  chevron: () => <path d="m4.5 6.3 3.5 3.5 3.5-3.5" />,
  close: () => <path d="m4 4 8 8M12 4l-8 8" />,
  component: () => (
    <path d="M8 1.6 10.1 3.7 8 5.8 5.9 3.7zM8 10.2l2.1 2.1L8 14.4l-2.1-2.1zM3.7 5.9 5.8 8l-2.1 2.1L1.6 8zM12.3 5.9 14.4 8l-2.1 2.1L10.2 8z" />
  ),
  dark: () => (
    <path d="M13.2 9.7A5.6 5.6 0 0 1 6.3 2.8a5.6 5.6 0 1 0 6.9 6.9z" />
  ),
  desktop: () => (
    <>
      <rect height={8.6} rx={1.5} width={12.4} x={1.8} y={2.4} />
      <path d="M5.6 13.8h4.8M8 11v2.8" />
    </>
  ),
  document: () => (
    <>
      <path d="M4 1.9h5l3.1 3.1v8c0 .6-.5 1.1-1.1 1.1H4c-.6 0-1.1-.5-1.1-1.1V3c0-.6.5-1.1 1.1-1.1z" />
      <path d="M9 1.9V5h3.1" />
    </>
  ),
  // Angle brackets with a slash: a page element, named by its tag.
  element: () => (
    <path d="M5.2 4.6 1.8 8l3.4 3.4M10.8 4.6 14.2 8l-3.4 3.4M9.2 3 6.8 13" />
  ),
  external: () => (
    <>
      <path d="M9.5 2.5h4v4M13.5 2.5 7.8 8.2" />
      <path d="M12 9.5v3a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 2 12.5v-7A1.5 1.5 0 0 1 3.5 4h3" />
    </>
  ),
  fit: () => (
    <>
      <path d="M2.4 5.6V3.4c0-.6.4-1 1-1h2.2M10.4 2.4h2.2c.6 0 1 .4 1 1v2.2M13.6 10.4v2.2c0 .6-.4 1-1 1h-2.2M5.6 13.6H3.4c-.6 0-1-.4-1-1v-2.2" />
      <rect height={5.2} rx={1} width={5.2} x={5.4} y={5.4} />
    </>
  ),
  follow: () => (
    <>
      <path d="M1.6 8s2.4-4.6 6.4-4.6 6.4 4.6 6.4 4.6-2.4 4.6-6.4 4.6S1.6 8 1.6 8z" />
      <circle cx={8} cy={8} r={1.9} />
    </>
  ),
  frame: () => <path d="M5 1.8v12.4M11 1.8v12.4M1.8 5h12.4M1.8 11h12.4" />,
  "go-to": () => (
    <>
      <circle cx={8} cy={8} r={4.6} />
      <circle cx={8} cy={8} r={1.5} />
      <path d="M8 1.4v2M8 12.6v2M1.4 8h2M12.6 8h2" />
    </>
  ),
  grip: () => <path d="M6.2 4.6 2.8 8l3.4 3.4M9.8 4.6 13.2 8l-3.4 3.4" />,
  highlight: () => (
    <>
      <path d="M5.3 2H2v3.3M10.7 2H14v3.3M2 10.7V14h3.3M14 10.7V14h-3.3" />
      <rect height={6.6} rx={0.8} width={6.6} x={4.7} y={4.7} />
    </>
  ),
  // A letter i in a ring: what the selection is.
  info: () => (
    <>
      <circle cx={8} cy={8} r={5.8} />
      <path d="M8 7.4v3.2M8 5.2v.1" />
    </>
  ),
  inspect: () => <path d="M3.2 2.4 13 7.3l-4.3 1.3-1.9 4.3z" />,
  // A keyboard: the control that opens the key sheet.
  keyboard: () => (
    <>
      <rect height={8.8} rx={1.8} width={12.8} x={1.6} y={3.6} />
      <path d="M4.4 6.4h.01M6.8 6.4h.01M9.2 6.4h.01M11.6 6.4h.01M4.4 8.6h.01M6.8 8.6h.01M9.2 8.6h.01M11.6 8.6h.01M5.8 10.4h4.4" />
    </>
  ),
  layers: () => (
    <>
      <path d="M8 2 14 5.2 8 8.4 2 5.2z" />
      <path d="m2 8.2 6 3.2 6-3.2M2 11 8 14.2 14 11" />
    </>
  ),
  light: () => (
    <>
      <circle cx={8} cy={8} r={2.8} />
      <path d="M8 1.6v1.5M8 12.9v1.5M1.6 8h1.5M12.9 8h1.5M3.5 3.5l1 1M11.5 11.5l1 1M3.5 12.5l1-1M11.5 4.5l1-1" />
    </>
  ),
  mobile: () => (
    <>
      <rect height={12.8} rx={1.8} width={7.4} x={4.3} y={1.6} />
      <path d="M7 12.3h2" />
    </>
  ),
  retry: () => (
    <path d="M13.4 8a5.4 5.4 0 1 1-1.6-3.8l1.6 1.5M13.4 2.6v3.1h-3.1" />
  ),
  // A window with a title bar: the entry that owns an element outside every
  // component.
  screen: () => (
    <>
      <rect height={10.8} rx={1.6} width={12.4} x={1.8} y={2.6} />
      <path d="M1.8 5.8h12.4" />
    </>
  ),
  // Two sliders: the values that a page or a component takes.
  sliders: () => (
    <>
      <path d="M2.2 4.8h5.6M11.6 4.8h2.2M2.2 11.2h2.2M8.2 11.2h5.6" />
      <circle cx={9.7} cy={4.8} r={1.8} />
      <circle cx={6.3} cy={11.2} r={1.8} />
    </>
  ),
  // A dashed box: content that another region passes into a slot.
  slot: () => (
    <rect
      height={9.2}
      rx={2}
      strokeDasharray="2.2 1.9"
      width={11.2}
      x={2.4}
      y={3.4}
    />
  ),
  // An arrow that turns back: a changed value returns to its saved value.
  undo: () => <path d="M5.5 3 2.5 6l3 3M2.8 6h6.4a3.8 3.8 0 0 1 0 7.6H6" />,
  "zoom-in": () => <path d="M8 3.5v9M3.5 8h9" />,
  "zoom-out": () => <path d="M3.5 8h9" />,
};

/** One canvas glyph, decorative, in the current colour. */
export function CanvasIcon({
  name,
  size = 16,
}: {
  name: CanvasIconName;
  size?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      className="mbk-reset"
      fill="none"
      height={size}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={1.5}
      viewBox="0 0 16 16"
      width={size}
    >
      {STROKES[name]()}
    </svg>
  );
}
