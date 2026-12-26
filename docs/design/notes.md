# Design Catalogue Notes

Navigation follows the
[design mockup links contract](../protocol/mokly-design-links.md).
The design artboards remain static documents, with native links between their
canonical states in both viewport variants.

The `Design` navigation group holds the approved mockups for Mokly's own
catalogue shell and Changes controls: the Canvas viewer family under
`specs/canvas/`. This page and the entry descriptions hold implementation
notes outside the rendered screens.

- The depicted catalogue content is the example's Welcome, Details, and
  Example tour entries, so no product data appears in any shell design.
- The `Farewell` screen shown in the removed-entry mockups is sample
  comparison data that deliberately has no standalone entry: it depicts a
  screen that was removed on a branch.
- Supported controls are `MockLink` anchors: the brand and the catalogue home,
  catalogue rows, content and flow references, the panel tabs, the compare
  modes, the zoom controls, the selections, the sheets' close controls, and
  the tag states. Links navigate to design paths, independently of the example
  paths shown in the secondary metadata. The two actual example buttons use
  `MockLink asChild` with their original Firna styles.
- Viewport, copy, refresh, resize, and collapse-all remain depictions without
  keyboard stops. Unsupported subject/scheme/comparison combinations have no
  link; they cannot silently open a different comparison scenario. Existing
  native comparison-details disclosures still open locally.
- A saved variant of a design screen, such as a tag search state of
  `app/viewer/search/tags`, has its own file-derived screen path and stays
  grouped with its parent screen, which stands for it in navigation.
- The catalogue depicts Welcome owning two variants, `Empty workspace` and
  `Save failed`. No artboard shows `Empty workspace`, so its rows are pictures.
  `app/viewer/outcomes/removed-variant` depicts the branch that removed
  `Save failed`. The variants come from the static navigation fixtures in
  `specs/parts/nav_data.ts` and `variant_nav_data.ts`, which the shared
  catalogue-navigation samples reuse, so the saved samples and the artboards
  stay aligned. The example Welcome screen authors the `Empty workspace` state
  as `example/screens/welcome/empty`; `Save failed` remains a design-only
  scenario.
- A variant's Details rows show the metadata it inherits from its parent, as
  a variant inherits the parent's address and tags. It
  supplies its own title, description, render, and any reciprocal flow
  membership; omitted `useCasePaths` defaults to an empty list. The removed
  variant has its own recorded details, like every removed screen. Color
  scheme and viewport stay view axes and never become variants.
- The `forms` and `onboarding` tags are synthetic fixture labels that carry no
  product meaning: the Welcome entry declares both, and the Details entry and
  the Action declare `forms` in their authored metadata, which is why the
  `tag:forms` catalogue keeps Welcome, Details and the Action.
- The Tags row's chips and the search field's tag button link to the
  corresponding filtered or open-picker artboards. An inactive chip enters its
  tag and closes the picker; the active chip clears the query. Opening or
  closing the picker preserves the depicted query. Forms retains Welcome,
  Details and the Action; onboarding retains only Welcome. Other subjects and
  comparison states show tag controls without links until an equivalent
  destination is authored.
- The tag control remains visible in every open search field. The unfiltered,
  forms, and onboarding picker states show the same catalogue-wide tag list,
  with selection, query, and filtered rows kept consistent. Search typing is
  still a depiction inside these screens; the outer shell provides real search.
- The catalogue's search toggle links to `app/viewer/search/field` where the
  artboard shows the example catalogue in All, and the open search's toggle and
  Close search link to `app/viewer/search/field/closed`. On a phone, each search
  state opens the catalogue sheet, which holds the field, its query and an open
  picker, and the closed state keeps the sheet open.
- One Appearance selector sits in the top bar on both wide and narrow
  artboards.
- The Changes section of the Browse tab holds the five compare modes: Current,
  Side by side, Overlay, Difference, and Swipe. Viewport and scheme selections stay in the Frames
  filter and the top bar. Every entry starts in Current, and diff snapshots
  load only after a click. The compare modes are shell controls in both
  development and published catalogues, independent of the design pictures
  rendered inside frames.
- Overlay and Difference stack both versions in each frame, as the
  [comparison pane contract](../protocol/mokly-comparison-panes.md)
  presents them, while paired inner regions follow the
  [scrolling contract](../protocol/mokly-comparison-scrolling.md). Each
  version has its own opaque screen background, and the frame itself never
  blends. Swipe splits each frame at one divider, and Side by side shows the
  compared frame's two versions next to each other. The Welcome sketch inside
  any depicted comparison carries its link as inert text, because links inside
  a comparison do nothing.
- In a diff mode, the compare modes draw the Scroll together switch, on, and
  Refresh after the row of modes. The switch is a native checkbox that toggles
  in place and opens no artboard.
- The Keyboard shortcuts folder draws the key sheet over the overview, and
  the key hints of the zoom pill, the Keyboard shortcuts button and the
  right panel's tabs. The overview's Keyboard shortcuts button opens the key
  sheet, and the sheet's Close returns to the overview. The sheet's
  Single-key shortcuts switch is a native checkbox that toggles in place:
  off, it dims each single-character key. A hint artboard draws the
  pointer on one control and that control's tooltip; a phone shows no
  tooltip, so its artboard draws the overview alone. A Canvas artboard draws
  the keys of an Apple platform, as its top bar's `⌘K` does; the key sheet's
  and key cap's samples also show the keys of the other platforms.
- The approved tokens, consumer-tunable accent properties, and responsive
  breakpoints are recorded in `docs/protocol/mokly-shell-design.md`.
