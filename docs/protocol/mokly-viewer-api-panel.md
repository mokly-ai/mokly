# Viewer Panel Methods

These methods are part of the [embeddable viewer API](./mokly-viewer-api.md).

## Show The Panel

`showPanel()` shows the right panel on its current tab. Without a call, the
panel's sheet stays closed until the reader opens it.

- In the compact layout, while an entry shows, the call opens the panel's
  sheet. When the catalogue's sheet is open, the panel's sheet takes its
  place, because one sheet opens at a time.
- The sheet opens at its compact height, or at the current host tab's
  `sheetHeight`. A panel sheet that is open already keeps its height.
- In the full layout the panel shows already, and with no entry there is no
  panel, so the call does nothing.

`hidePanel()` closes the panel's sheet, such as before a pick, and changes no
other sheet, no tab and no panel of the full layout.

Decision: required methods, not props, so the viewer keeps the sheet's state.
