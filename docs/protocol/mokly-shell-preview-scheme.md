# Shell Preview Scheme

This page holds the colour scheme rules of the shell's canvas frames and
reading frames. [Shell canvas frames and compact layout](./mokly-shell-device-chrome.md)
holds the frames themselves.

## Color Scheme

The interface appearance colours the chrome: the canvas, the panels, the
section, and each frame's label, size tag and ring. A canvas frame's document
shows the view of the frame's own scheme, whatever the interface appearance, so
a screen shows its light and dark views at once. In a standalone catalogue, a
document's reading frame shows the preview scheme, and a page's reading frame
shows its one document. An embedded root keeps the preview scheme apart from
its interface appearance, as
[mokly-viewer-appearance.md](./mokly-viewer-appearance.md) describes.

- **Control** — a standalone catalogue carries one Appearance selector in the
  top bar at every width; see
  [mokly-viewer-appearance.md](./mokly-viewer-appearance.md). An embedded root
  takes its appearance from the host's `theme`, and keeps a Dark preview
  control for a view that shows one scheme, only when the catalogue has dark
  fragments. On the canvas, the
  [Frames filter](./mokly-shell-canvas-stage.md#frames-filter) turns the Light
  and Dark frames on and off. Design artboards depict the same top-bar
  Appearance control.
- **Frame surface** — a canvas frame paints the opaque preview surface of its
  own scheme behind its document, from the
  [preview tokens](./mokly-viewer-palette.md#preview-tokens). Its ring and
  shadow follow the interface appearance, so its edge stays visible on the
  canvas in both appearances.
- **Light-only views** — on the canvas, a screen with no dark view has its
  Light frames alone, and the Frames filter's Dark toggle reads `Light only`.
  A use-case step whose screen has no dark view keeps its Light view while
  Dark alone is chosen, and the frame's label adds `Light only`. A Markdown document with no
  dark document keeps its light document in its reading frame under Dark. The
  reading frame's label then adds `Light only` after the file name, such as
  `payment-terms.md · Light only`.
- **Comparisons** — a comparison on a canvas frame compares the views of that
  frame's viewport and scheme.

## Related Docs

- [Shell canvas frames and compact layout](./mokly-shell-device-chrome.md)
- [Viewer appearance](./mokly-viewer-appearance.md)
- [Viewer semantic palette](./mokly-viewer-palette.md)
