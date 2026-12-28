# Mokly Design Component Library Inventory

## Components And Saved Examples

Each row defines parent `viewer/{group}/{slug}` and its variant entries under the
[variant contract](./mokly-variants.md). Each variant's slug is the table's
kebab-case name, so its path is the parent's path plus that name, and every
file name follows the [artifact contract](./mokly-artifact-paths.md). A
variant's props replace the parent's own props key by key, so the parent's own
`props` hold the keys that every variant sets, with the first listed variant's
values. The parent page shows its own example first, then each variant. A slot
holds caller content: the parent's own example renders without slot content,
and only its variants and the screens that compose it fill slots.

Group indexes are pure galleries, containing at most five component entries.
Samples are light-only except the appearance selector and the top bar that
composes it, whose own subject is the catalogue's appearance: those render in
both schemes like the Canvas screens, and the outer viewer shows both
renders under the [preview scheme
rules](./mokly-shell-preview-scheme.md#color-scheme). A dual-scheme sample
derives the props whose own subject is the scheme from its render context
rather than pinning them in its fixture, so the top bar's samples name the
scheme they rendered for; a fixture sets such a prop only to depict a different
setting, as the `auto-appearance` sample does.

| Group / slug                  | Variant names                                                                                                                                                                       |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| chrome / top-bar              | `default`, `auto-appearance`                                                                                                                                                        |
| chrome / catalogue-navigation | `all`, `changes`, `empty`, `drawer`, `loading`, `preparing`, `unavailable`, `variants`, `changed-variants`, `folder-screen`, `changed-member`, `search`, `tag-search`, `tag-picker` |
| chrome / appearance-selector  | `auto`, `light`, `dark`, `compact`                                                                                                                                                  |
| controls / tag-picker         | `all`, `selected`, `empty`                                                                                                                                                          |
| controls / tag-chip           | `default`, `selected`, `inactive`                                                                                                                                                   |
| controls / change-status      | `unmodified`, `added`, `changed`, `removed`                                                                                                                                         |
| controls / external-link      | `storybook`                                                                                                                                                                         |
| inspector / metadata-row      | `text`, `code`, `linked`, `tags`                                                                                                                                                    |
| inspector / prop-field        | `text`, `boolean`, `invalid-number`, `select`, `optional-unset`                                                                                                                     |
| inspector / layers-tree       | `default`, `frame`, `element`, `slot`, `hover`, `loading`, `components`, `waiting`, `unavailable`, `deep`, `sheet`                                                                  |
| preview / empty-state         | `home`, `missing-route`, `no-changes`                                                                                                                                               |

The [Canvas viewer parts](./mokly-design-component-library-canvas.md) page
lists the other components.

Each variant depicts the corresponding screen state with complete explicit
props, apart from the render-context fallback a dual-scheme sample uses above.
A sample never renders its complete owning artboard.

## Data, Slots And Controls

Lists are typed arrays of plain records; optional means omitted, distinct
from an empty value. Numbers are finite, counts/depth are nonnegative integers
and step numbers start at one. Logical destinations are current catalogue
paths from the [design-link contract](./mokly-design-links.md), never raw URLs
or guessed labels. The catalogue's resource and prop limits apply. Controls
below use text, boolean, number and primitive enum selections only.

1. **Top bar:** the brand's destination, the host that fills its slots, and an
   `auto/light/dark` interface appearance that falls back to the render
   context's scheme. It draws no menu, as the shell's bar does. Controls:
   host and appearance. The appearance setting is the
   catalogue's own and is the design catalogue's only appearance control. This
   component owns it, so every artboard with a top bar draws it; screens do not
   opt in. The value defaults to the scheme the file was rendered for and is
   overridden only to depict a different setting, as the `auto-appearance`
   sample does.
   The brand belongs to this component, and it composes the registered
   appearance selector. Mobile keeps compact branding.
2. **Catalogue navigation:** row records with stable key, label, kind
   `folder/screen/component/flow/page/document/variant`, depth, optional
   count/open/destination, changed mark, and moved flag; a variant row follows
   its parent's row and is never drawn, so that the parent's row carries the
   variant's changed mark and current state; selected destination,
   All/Changes state, changed count and presentation
   `responsive/drawer`, and optional Changes availability
   `ready/pending/preparing/unavailable`; and an optional search with its open
   and picker-open flags, its query, tag records and optional active tag, and
   the destinations of its toggle and picker. It composes the registered tag
   picker.
   Controls: All/Changes, availability and presentation. A `variant` row never
   counts as a folder child. The changed mark is a trailing dot, never an edge
   or rail. A moved row's label ends in `· Moved` and, like a Removed row, it
   takes no changed mark. The
   sections are `Specs` and `Components`, one tree filtered by kind. Pending and preparing
   both reserve the count slot with a spinner and replace selected Changes rows
   with their own message; only preparing adds a secondary detail line beneath
   its title. Unavailable keeps the tabs with a dash and one plain message for
   every failure. Counts and rows come from the same fixture scenario.
   Responsive uses the desktop sidebar and the mobile drawer; the drawer
   variant explicitly depicts the drawer.
3. **Tag picker:** tag records containing stable id, label and optional
   destination, plus optional active id, the open flag and an optional toggle
   destination. Controls: optional active tag, with the forms and onboarding
   tags as examples. It draws the search field's tag button and, while open,
   its panel, whose chips are the registered tag chip; a closed picker draws
   only its button. An empty tag list hides the picker; the outer inspector
   can still inspect the empty variant.
4. **Tag chip:** stable tag id, label, selected state and optional destination.
   Controls: label and selected state. Missing destinations stay non-links;
   repeated picker/metadata instances are keyed by tag identity, not label.
5. **Change status:** `unmodified/added/changed/removed` status. Control: status.
   It is a pictured badge; it does not set the actual outer component's change
   status, comparison eligibility or Changes membership.
6. **Metadata row:** label plus a `children` slot for text, code, links or tags.
   Control: label. An explicit `metadata/props` presentation chooses between a
   plain `div` row and a `dt`/`dd` pair inside a `dl`. Registered chips may be
   supplied by the screen through the slot; row framing must not take
   ownership of their values or of source/doc paths.
7. **Prop field:** label, stable input id, optional description/error and
   optional-field/supplied flags; a `control` slot contains the native input or
   selection control. Controls: label and optional description/error. Typed
   field values and disabled/read-only behavior stay with the caller's slot,
   while the field frames that control's surface, border and invalid state so
   a prop panel reads the same in every host.
   Label, input, and error associations hold, and repeated forms use unique
   ids. This is reusable field framing, not a forms or schema engine.
8. **Empty state:** no required prop: an optional title, body, code, action
   label, destination, and busy flag. The busy flag marks a loading state,
   sets `aria-busy`, and makes the body a status. On a page that the shell
   draws before it has a catalogue, it stands alone in the viewer root, in
   the root's appearance, as the shell's startup states do.
   Controls: title, body, loading and action label. It keeps the canonical
   recovery links and non-interactive cases and adds no library-specific
   navigation.
9. **Appearance selector:** the catalogue's `auto/light/dark` setting, a
   compact flag for narrow bars, and an optional mark that a change is
   confined to the other scheme. Controls: setting, compact and the mark. It
   is a native selection control named Appearance, holding one value. It is
   the catalogue's single appearance setting, and the [standalone appearance
   control](./mokly-viewer-appearance-standalone.md#choosing-a-value) says
   which previews follow it. It does not fabricate a native open list.
10. **External link:** label. Control: label. It renders the package link
    that leaves the catalogue in its form without an address, because a design
    link opens a design entry. It opens nothing and adds no keyboard stop.
11. **Layers tree:** the frames that the canvas shows, each with an id, a
    label, a kind `desktop/mobile/frame`, and an optional destination; the id
    of the current frame; an optional flag that this frame is selected; an
    optional flag that the compact canvas shows it alone; the optional frames
    of a phone's frame picker; the state of the current frame's tree; a
    separator flag; and an optional share of the panel's greatest
    height, from 20 to 80 percent. The state is waiting, unavailable, or a list with its status
    `elements/components/loading` and the rows. A row has a kind `component/element/slot`, a depth from 0 to 64, a
    name, an optional detail, an optional disclosure `open/closed`, an
    optional state `selected/hover`, and an optional destination. Control:
    separator. The head counts the frames and shows the lines that the
    [Head](./mokly-viewer-layers.md#head) and
    [Frames Without Element Details](./mokly-viewer-layers.md#frames-without-element-details)
    sections of the Layers page give. The current frame's row stands open over
    its rows, and the other frame rows are closed. A row draws its disclosure, the glyph of
    its kind, and its name, which the
    [Rows](./mokly-viewer-layers.md#rows) section of that page gives. The rows
    indent, scroll, and fill as the
    [Layers tree layout](./mokly-viewer-layers-layout.md#indent-and-width)
    says. A row links to the artboard that shows its frame, component, or
    element selected, or is a picture of itself. The separator is a picture of its
    grip under the tree. With a share, the tree takes that share of the
    panel's greatest height. Its samples render light only, in the Canvas palette of
    `@mokly/ui`, as the
    [Canvas viewer parts](./mokly-design-component-library-canvas.md) do.

Screens map their scenario data to these semantic fields. No component takes
an uncontrolled catch-all object, a per-screen CSS string, or a function prop.
Components expose only supported controls. Optional props can be unset. Slots
and list data stay inspectable with their real supplied values.

## Styles, Hosts And Screen Families

The [design components contract](./mokly-design-components.md) gives each
component's stylesheet location. A component's sheet holds a rule only when
every element that the rule styles belongs to that component. Decorative icons
and shared tokens can stay in shared styles. Cross-component `:has()`
behaviour stays in the documented shared layout and state sheets unless it is
genuinely isolated. A registration or fixture change is a metadata or
rendered-output change, never path-based implementation evidence.

Every library component declares its own exclusive local CSS delivery root in
`stylesheets`. The [component stylesheet contract](./mokly-component-stylesheets.md)
links only components actually rendered in a view, including nested components
and transient prop edits; an absent child adds no link. CSS changes use
[own-page rule matches](./mokly-css-attribution-rules.md), not declared owners.
Mixed and global sheets stay in configured rules. Standalone samples render in
a minimal host with design tokens, the screens' root classes, required
semantic parents (such as a `dl` for prop rows), bounded panel dimensions, and
enough overflow space for popovers and frames. The host supplies no hidden
scenario data and no other full-screen component.

| Design family | Required components                                                                                                                                                                                       |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Canvas viewer | Top bar, floating panel and phone dock, except on the startup states; frame and panel tabs with an entry; the zoom pill while the canvas holds a section that is not fixed; the other parts a state shows |
