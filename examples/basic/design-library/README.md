# Design Library Stylesheets

This folder holds one stylesheet for each component of the
[shared design components](../specs/design/library/README.md), as
`{group}/{slug}.css`. The shared, layout and global design rules stay in the
`design*.css` files beside this folder.

[`style_files.ts`](../specs/design/library/style_files.ts) names each
component's public stylesheet, `design-library/{group}/{slug}.css`, relative
to the configuration file, and
[`metadata.ts`](../specs/design/library/metadata.ts) declares it through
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

The `design/canvas/**` route links the Canvas viewer's shared sheets in this
order: `design.css`, `design-preview.css`, `design-shots.css` with the mini
screen sketches and the component documents that a frame holds, and
`design-canvas.css`, which holds the roles that the Canvas palette lacks and
the stage, and imports `design-canvas-presence.css`, the people's pointers'
places and the readers anchored to catalogue rows. Then come
`design-canvas-inspect.css`, Inspect's sections; `design-canvas-sections.css`,
the sections that a selection and an unfolded section fill, which imports the
package stylesheets of the instance tree, the supplied props, the usage list,
and the props form; and `design-canvas-changes.css`, the Changes tab's
Compared rail and comparison details and Side by side on the stage, which
imports the package stylesheet of the comparison evidence. The sheets that
each hold the states of one Canvas folder follow: `design-canvas-outcomes.css`,
`design-canvas-flows.css`, `design-canvas-loading.css`,
`design-canvas-search.css`, `design-canvas-components.css` and
`design-canvas-props.css`.
`design-documents.css` sets the Markdown of a
reading frame. After the `$componentStylesheets` marker,
`design-canvas-shell.css` imports the shipped shell layout and holds the
shell's layout and the package parts that it restyles, and
`design-canvas-compact.css` holds its compact form.

The Canvas part sheets under `canvas/`, `panels/`, `inspector/frames-filter.css`
and `inspector/box-model.css` read the `--cv-*` roles, and a frame's document
reads the preview tokens of its own scheme; a selection's handles and the
Swipe divider's line and grip take the surface of the document under them.
`canvas/selection.css` also imports the package sheet of the selection, which
draws another person's selection. `canvas/cursor.css` and
`chrome/row-readers.css` only import the package stylesheets of the pointer,
and of the readers and their avatars. These package parts take a person's
colour from the theme's people roles by the index of the colour.
`canvas/canvas-frame.css` imports the package stylesheets of the comparison
panes and stage, whose stacked layers a frame holds in a comparison. No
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
