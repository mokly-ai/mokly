# CSS Evidence In The Shell

Status: A move between two whole-document pages that list the same file can keep the reader's card state. The [page card state item](../../plans/follow-ups/evidence-cards-keep-state-across-pages.md) makes each page start its cards by the rule below. The shell shows evidence for entries without Changes in Inspect. [Milestone 18 of the element inspection plan](../../plans/element-inspection.md#milestone-18-browse-and-inspect-in-the-shell) moves that evidence to Browse.

## Shell Presentation

The inspector groups kept selectors by stylesheet and rule outcome, including
separate outside-component page evidence, and lists
excluded resources in a secondary details section. The
[component inspector design](./mokly-component-inspector-design.md#changes-and-evidence)
places this evidence. Headline copy is product language, for example "This
stylesheet changed, but none of the changed styles apply to this screen";
selector text appears only in the details list. Excluded resources never
produce Changes rows.

The comparison details of screens, component variants and whole-document
pages show the shared heading and the branch-point sentence of the
[presentation contract](./mokly-css-evidence-presentation.md#details-copy),
also while the selected entry's detail loads.

The approved design is the Comparison evidence folder of the Canvas family,
recorded in the
[loading, search and evidence inventory](./mokly-shell-canvas-inventory-states.md):
`design/canvas/evidence/styles` with its `excluded`, `unresolved` and
`unnamed` variants, `design/canvas/evidence/unchanged` with its `action`
variant, `design/canvas/evidence/page` with its `inspect` variant, and
`design/canvas/evidence/ignored`. The affected screen of the component
explorer, `design/canvas/components/affected`, recorded in the
[component design inventory](./mokly-component-design-inventory.md),
completes it. These designs draw the comparison details and the evidence of
the Browse tab that these presentation rules fix:

- The files list, under its lead sentence, names each retained file once, as
  one item. That item holds the file's outcome sentences, each followed by its
  selector list, so no list mixes two stylesheets. Each item is a card. The
  card's header names the file: its name over its folder. A changed resource
  without outcomes, such as a font or an image, is a static card with its name
  over its folder, and nothing to open. Excluded stylesheets keep their
  separate "Examined and excluded" list after the files list. Each excluded
  stylesheet is a static card too.
- A file with outcomes is a card that opens and closes. Its whole header is
  the toggle. Its body holds each outcome sentence, then that sentence's
  selector list, with one selector on each line. The header counts the
  selectors across the file's outcomes, and a selector that two outcomes list
  counts once. Assistive technology reads the count as words, such as
  "1 changed style" or "3 changed styles". A file without selectors shows no
  count.
- When the files list holds one stylesheet with outcomes, its card starts
  open. When it holds several, every card starts closed, so the evidence of
  each file stays hidden until the reader opens its card. Decision: the list
  shows closed cards with counts for several stylesheets and an open card for
  a lone stylesheet, not every file's evidence at all times. With several
  stylesheets, the closed cards keep each file to one short header, and each
  count shows how much evidence its card holds.
- A folder wraps only after a `/`. A selector wraps only before `.`, `:`,
  `[`, `>`, `~` or `+`, or after `(` or a space. Text between two of these
  break points that alone is wider than the line wraps where it must.
- A screen whose page selectors come from rules that also changed a component
  reads "These changed styles also apply outside the changed components on
  this screen:" under that stylesheet, and its comparison details link those
  changed components. Their own pages keep the matched-component sentence. A
  consumer whose matches all lie inside them stays under Affected screens,
  without a row of its own.
- A `matched` or `unresolved` reason reads as one outcome in the
  [view heading](./mokly-css-evidence-presentation.md#shell-derivation),
  "Styles this screen uses changed". That heading is rendered only inside a
  loaded comparison; the plain current preview has no view heading. The two
  statuses differ only in the secondary details: `matched` lists the changed
  styles that apply to the screen, while `unresolved` says the change can
  apply anywhere on the screen. With serialized selectors the unresolved
  sentence ends with a colon and a list; without them it ends with a full
  stop and no list. When a stylesheet also has proven outside-component
  matches, retain their separate paragraph and selector list under that same
  stylesheet. Unresolved evidence never hides that proof.
- An excluded resource leads with the outcome, "This stylesheet changed, but
  none of the changed styles apply to this screen", and lists the stylesheet
  under an "Examined and excluded" heading. An excluded-only screen is not in
  Changes, offers no comparison, and shows no view heading; its evidence ends
  with the terminal status line "No changes to this screen." A component
  variant's terminal line reads "No changes to this variant." The wording
  follows the entry kind.
- The linked Excluded and Matched styles,
  `design/canvas/evidence/styles/excluded` and `design/canvas/evidence/styles`,
  show the same changed Welcome in All and in Changes. They show the same
  comparison details: the retained file with its matched selectors, then the
  excluded file. They add no explanatory sentence that the viewer does not
  show. `design/canvas/evidence/unchanged` depicts the excluded-only state for
  Details in the same branch: the Details row of the catalogue in the Excluded
  styles opens it, and its evidence stays in the Browse tab after the head.
- The evidence container and the approved designs both render eight pixels
  above each paragraph or list outside the cards, and fourteen pixels between
  such a list and the paragraph that follows it. The cards of a list stand ten
  pixels apart. Inside each card, the spacing follows the approved designs.
  The designs render that spacing in the Changes and Browse tabs, whatever
  other stylesheets the design page loads.
- A screen or component that only changed components affect stays
  Unmodified with no Changes row, and its compare modes stay available. Its
  comparison details keep the full matched styles of each file, link each
  changed component, and end with the shared-component sentence in place of
  the terminal line: “Changed components that this screen uses affect its
  preview.” for a screen, as `design/canvas/components/affected` depicts, and
  “Changed components that this variant uses affect its preview.” for a
  component. In a loaded comparison, each of its affected views reads the
  view heading "Components this screen uses changed", or "Components this
  variant uses changed" for a component.
- A whole-document page in Changes shows its current document, with no
  compare modes and no view heading. It shows the same comparison details and
  files list, led by "Changes to these files may affect this page:", with the
  page sentences of the presentation contract under each file. A page may use
  component elements, but it has no usage records, so its comparison details
  link no changed component.
  Its status sits beside its title, as a screen's does. Long evidence scrolls
  inside the [inspector](./mokly-component-inspector-design.md#right-panel),
  so it stays reachable and the document stays visible. On narrow screens
  every title row wraps its chips below the title before the title itself
  wraps.
- Selector text, status names, and analysis vocabulary never appear in a
  heading or in the catalogue tree; they appear only inside the secondary
  details list, and only where the detail has review value.

### Shell Derivation

The [CSS evidence presentation contract](./mokly-css-evidence-presentation.md)
owns live/static evidence projection, merge rules, view-heading derivation,
exact screen/component copy, selector grouping, and comparison details that do
not change with the view.
