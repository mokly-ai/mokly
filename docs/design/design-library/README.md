# Design Library Stylesheets

This folder holds one stylesheet for each component of the
[shared design components](../specs/library/README.md), as
`{group}/{slug}.css`. The shared, layout and global design rules stay in the
`design*.css` files beside this folder.

[`style_files.ts`](../specs/library/style_files.ts) names each
component's public stylesheet, `design-library/{group}/{slug}.css`, relative
to the design part, and
[`metadata.ts`](../specs/library/metadata.ts) declares it through
`stylesheets`. For a component that `@mokly/ui` provides, that sheet only
imports the package's source
stylesheets by their repository paths, plus mockup-only rules such as the
compact and drawer flags. CSS Changes uses own-page matches
kept after nested-component filtering, not file ownership or source paths.
Shared helpers and saved fixtures are metadata or rendered-output inputs, not
independent comparison evidence.

Rendered components link their declared files in first-render order.
The configuration orders shared base styles first, the `$componentStylesheets`
marker next, then context/layout overrides. Keep this explicit order: a layout
sheet that restyles a package part follows that part's component sheet, so it
wins at equal specificity.
The Rust core writes each document head. It links the declared files at the
marker of the first matching rule, or after that rule's shared entries when
the rule has no marker. A closed picker draws no chip, so it does not link chip
CSS merely because another variant uses chips.

Keep component selectors in its declared stylesheet. Tokens, resets, mixed
selectors and cross-component layout/state rules stay in the shared design CSS.
The shared design CSS also imports the package stylesheets of the parts that
the artboard scaffolds render. `design.css`, which every design route links,
imports the theme and the reset class first and then Geist from
`design-fonts/`. `design-preview.css` holds the preview tokens that a depicted
document reads and imports the highlight's labels and mask, and
`design-shots.css` holds the mini screen sketches that a frame holds: the
Canvas route and the library route link both. On the library route,
`design-library.css` imports the shell layout after the component sheets, as
the package's `styles.css` orders it, so a sample's root draws the surface of
its theme.

The `app/viewer/**` route links the Canvas viewer's shared sheets in this
order: `design.css`, `design-preview.css`, `design-shots.css` with the mini
screen sketches and the component documents that a frame holds, and
`design-canvas.css`, which holds the roles that the Canvas palette lacks and
the stage. It imports `design-canvas-active.css`, which keeps every frame of
the compact form clear, because every frame is active there, and every frame
clear while the Frames filter hides the active frame, which the stage marks
on its slot. It also imports `design-canvas-presence.css`, which places
people's pointers and anchors their avatars to catalogue rows, and
`design-canvas-switch.css`, the switch of the Frames filter. The key sheet
draws the package's own switch. The library route links `design-canvas.css` too, so a sample
draws the same switch.

`design-canvas-inspect.css` styles the right panel's sections.
`design-canvas-sections.css` splits Inspect between the Layers tree and the
details. It also lays out the selection. The compact
form uses its copy of Inspect with a cleared selection after a pick of
another frame. The sheet imports the package stylesheets of the supplied
props, the usage list, and the props form. It also imports
`design-canvas-elements.css`, which styles the selected element's source line
and the loading and unavailable states of the frame's element details. A
panel that a state draws open at a section, and the selected row of the
Layers tree, open in view through `scroll-initial-target`, which this sheet
and the package stylesheet of the Layers tree set. Chromium supports the property, and
Safari, Firefox, and the browsers of iPhone and iPad do not. There, such a
panel opens at its top.

`design-canvas-changes.css` comes next. It styles Side by side on the stage.
The sheets of the parts of the `changes/` group style the change stepper, the
Changes section, its compare modes and its comparison details, and import the
package stylesheets of those parts. The sheets for individual
Canvas folders follow in order. They are `design-canvas-outcomes.css`,
`design-canvas-flows.css`, `design-canvas-loading.css`,
`design-canvas-search.css`, `design-canvas-components.css`, and
`design-canvas-props.css`. The Element selection, Browse, and Layers folders
need no sheet of their own, because their states draw only the selection,
the pointer, and the panel's sections.
`design-documents.css` sets the Markdown of a
reading frame. After the `$componentStylesheets` marker,
`design-canvas-shell.css` imports the shipped shell layout and
`design-canvas-keys.css`, which places the zoom pill beside the Keyboard
shortcuts button and the key sheet over its scrim, and holds the
shell's layout, the package parts that it restyles, and the highlight of a
view that the shell highlights where no switch is drawn, and
`design-canvas-compact.css` holds its compact form. `design-canvas-pan.css`
comes last: in a mobile render, while the panel sheet is open on the Browse
tab or on Inspect, it moves the selected frame up until the selection's
marks stand above the sheet at its first height. For marks that do not fit
between the entry bar and the sheet, it moves the frame until the top of the
selection's name tag, or of a selected frame's label, meets the bottom of the
entry bar.

The Canvas part sheets under `canvas/`, `panels/`, `keys/`,
`inspector/frames-filter.css` and `inspector/box-model.css` read the `--cv-*`
roles, and a frame's document
reads the preview tokens of its own scheme; a selection's handles and the
Swipe divider's line and grip take the surface of the document under them,
and the pointer's hand takes the Canvas surface with an ink outline.
`canvas/selection.css` also imports the package sheet of the selection, which
draws another person's selection. `canvas/cursor.css` and
`chrome/row-readers.css` only import the package stylesheets of the pointer,
and of the readers and their avatars. These package parts take a person's
colour from the theme's people roles by the index of the colour.
`canvas/canvas-frame.css` imports the package stylesheets of the comparison
panes and stage, whose stacked layers a frame holds in a comparison.
`inspector/layers-tree.css` imports the package stylesheet of the Layers
tree. Its own rules lay out the tree's part of the mockups' split of Inspect
and the labels of the compact frame picker in the tree's head. No
Canvas sheet names a colour: a role that the Canvas palette lacks mixes
Canvas roles with `color-mix()`. A focused control of a part draws the
shell's focus glow, not an outline: the package's `--mbk-focus-glow`, or the
same mix of `--cv-signal-deep` where no package element passes that property
down, and a 2px `Highlight` outline in forced colours.

The package stylesheet of the comparison evidence draws each file's card and
spaces the evidence's own paragraphs and lists. `design-canvas-changes.css`
adds only the type of the evidence's own heading, sentences, outcome lines,
code chip and links, and the frame of its section, so each card keeps the
package's spacing and type.

Keep shared host resets at zero specificity so component styles render
identically in standalone samples and in-screen compositions.
Declared sheets reload automatically in Serve, including after an edit.
