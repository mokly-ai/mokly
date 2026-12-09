# Shared Design Components

Status: The Canvas artboards still copy Browse's head, with its waiting and failed line, and the other parts of `@mokly/ui/inspect-panel`. The [design copies item](../../../../../plans/follow-ups/design-copies-of-package-parts.md) owns that fix. The failed states of the Canvas stage still copy the title, the sentence, Try again and the noun of each entry kind of the shipped `StageFailure` through `DetailsCard`. The [state mockup item](../../../../../plans/follow-ups/ui-state-mockup-coverage.md) owns that fix.

## Scope

These twenty-three components render both Mokly's design artboards and the
independent pages under **Components → Design → Shared components**. This is
the consumer's mockup library. Eleven render the `@mokly/ui` component that the
shipped shell uses: each view imports its component, and each component sheet
imports the package stylesheets of the component and of each package component
that it renders, each by its repository path under `packages/ui/src`, so each
side of a comparison renders its own package files. The eleven parts of the
Canvas viewer, which `@mokly/ui` does not provide yet, and the pointer, which
pictures the reader's input over a frame, implement their own markup.
[Canvas viewer parts](./canvas-parts.md) describes them, with the Layers
tree, a part of the Canvas viewer that renders the package tree. The Mokly
browser shell itself remains in the package source.

The artboards follow the same rule for every other part that a package component
provides, such as the Canvas scaffolds of `../canvas/parts/`, the panels and
lists of the right panel, and the highlight mask of
`../components/parts/highlight.tsx`.
Each such part renders the package component, its sheet imports the package
stylesheets by repository path, and no artboard keeps a copy of that markup or
CSS. A Canvas startup page draws its one state directly in the Canvas root,
which takes the place of the viewer root. Each artboard's root and each sample's
root carries the theme's root class `mbk` in the rendered appearance, so the
package components draw in the shipped palette and with the reset class; the
design catalogue's own palette in `design.css` stays for the artboards' own
parts.

`chrome/appearance-selector` is the standalone catalogue's Auto/Light/Dark
setting, which changes the chrome and the screens it shows together. `chrome/top-bar`
always composes it, so every artboard with a top bar draws it; a screen does not
opt in. The value defaults to the scheme the file was rendered for and is
overridden only to depict a different setting, as the top bar's
`auto-appearance` sample does. It is
the only scheme control the design catalogue draws. It is the shipped shell
control itself, rendered from the `@mokly/ui` appearance selector. The
compact flag draws its narrow face at every width; below the shell's
breakpoint the control draws that face on its own, as the shell does.

Those two samples — the appearance selector and the top bar that composes it —
are the only ones that render in both schemes, because their own subject is the
catalogue's appearance; `metadata.ts` exports that set as `DUAL_SCHEME_SAMPLES`.
A dual-scheme sample reads the props whose own subject is the scheme from its
render context instead of pinning them in a fixture, so the top bar's samples
name the scheme they rendered for and only `auto-appearance` sets the value
explicitly. Every other sample stays light. `metadata.ts` owns that list,
`LibraryHost` stamps the requested scheme on the sample root, and Browse's
Appearance control switches between the two generated files.

Catalogue navigation saves each Changes availability state: **Checking for
changes**, **Preparing comparison** and **Changes unavailable**, in both
viewports. All and Changes retain their positions while the count shows a spinner
or a dash; the selected Changes sidebar shows the matching message. Preparing is
the only message with a secondary line, because it is the only state that asks
the reader to wait. Toggle **Changes only** to inspect All in any state, or use
the **Changes availability** control in Props to move between them. The counter
reserves its width in every state.

Catalogue navigation also saves the two screen-variant states: **Variant
open** shows `Welcome` as the current row while one of its variants shows,
and **Changed variant** shows the Changes filter holding `Welcome`, whose own
render is unmodified, with the changed mark of its changed variant. The tree
lists no variants. The Variants list opens them and marks each changed
one. The fixtures keep each entry's variant rows in their authored order, so
that the row of the entry can carry their changed mark and their current
state, and the Canvas artboards reuse those identities. The changed mark is a
trailing dot and never an edge or rail. The
shipped `@mokly/ui` catalogue tree draws every row:
`chrome/catalogue-navigation-sections.ts` maps the fixture rows to its
section, folder and row records. Selected rows use the same appearance-aware
contrast token for their labels and changed marks. The navigation splits one
tree into **Specs** and **Components** by kind, so a folder holding both
appears in each. A folder row is a native disclosure that only browses; a
folder's README is its first row, a `document` row with the document icon. A
row without a destination is a picture of the row that opens nothing. A
`moved` row appends `· Moved` to its label and, like a Removed row, takes no
changed mark. Each entry row names its kind in `data-entry-kind`, as the
product's row does: a flow row is `use-case` and a folder row has no entry kind.

The top bar and the catalogue navigation are the shipped `@mokly/ui` components.
A static artboard runs no script, so their links open the artboards that show
each state, and each control without a destination is a picture of itself:
Collapse all, a filter and the separator. The top bar draws no menu, as the
shell's bar does. Their stylesheets follow the shell's breakpoint. A frame
around the top bar carries a compact flag that draws the narrow bar of a mobile
render at every width, and a frame around the navigation carries a drawer flag
that draws the open drawer of the drawer presentation and of every mobile
render.

The tag picker, the tag chip and the change status are the shipped `@mokly/ui`
components too. The search field ends with the tag picker: its button links to
the artboard that shows the picker opened or closed, a closed picker draws only
its button, and each chip of an open picker is the registered tag chip, so Top
bar → Tag picker → Tag chip records every chip. A chip with a destination links
to the artboard that shows its filter, and a chip without one is a picture of
itself.

The Frames filter draws the Highlight components switch in the state that the
shell shows for the depicted view. One record per depicted view, `DepictedView`
of `../parts/depicted_view.tsx`, holds that state and the regions that its
preview highlights in each viewport, and the Canvas stage gives it to the
highlight over each frame. The previews depict the Action and the Toolbar that
the real Welcome and Details screens render, and `../parts/mini_views.tsx` holds
their records. The switch is enabled where the shell can highlight the view. A
comparison, a removed screen, a preview that loads or failed, or a view without
registered components disables it, with the shell's own sentence for that
reason. A checked switch reveals the shipped mask and labels over the regions; a
label opens the artboard of its instance's selection, and a label without one is
a picture of the shell's label. A label stands 22px above its instance's first
box. Where that place would overlap a box of another highlighted instance of
the same frame, the label stands 3px below its instance instead.
`../components/parts/label_places.ts` places the labels, and it estimates a
label's width from its text, because a static artboard cannot measure it. The
frame that draws an instance's selection draws no label for that instance,
because the selection's name tag takes its place.

The metadata row and the prop field are the shipped `@mokly/ui` components too.
The prop field frames the native control of its slot, and draws an optional
field's Set check box, its control, and its Not set line. The package's rule for
a static field reads the check box, so the control and Not set swap in place.
The panels of the artboards render the shipped components as well: the
comparison evidence, the supplied props and the selected instance's props
panel, the Usage lists and their loading states, the controls' form with its
alerts, and the edit status over the preview. The panels' actions link to the
artboards that show the outcome. Their stylesheets follow the shell's breakpoint, and a mobile
render draws the narrow field column and status pill at every width.

The external link is the shipped `@mokly/ui` link that leaves the catalogue,
such as the Storybook link of a stories entry's Details: its words, its
external-link glyph, and its new-tab label. A design link opens a design entry,
so the sample and the Storybook artboards draw the link without an address: a
picture of itself that opens nothing and adds no keyboard stop.

The empty state is the shipped `@mokly/ui` component too. Its action links to
the artboard of its outcome. On a Canvas startup page, the empty state stands
alone in the Canvas root, which takes the place of the viewer root. A static
comparison on a Canvas frame draws each version's document on the shipped opaque
surface.

## Canvas viewer parts

[Canvas viewer parts](./canvas-parts.md) describes the parts of the Canvas
viewer, the tabs of the right panel and where each part sits, the Changes
tab, the palette scope of a Canvas root, and the Canvas scaffolds.

## Authoring

A part's description says what the part draws and names no tab of the right
panel, in its definition and on these pages. The
[tabs of the right panel](./canvas-parts.md#tabs-of-the-right-panel) say where
each part sits.

For each component, `{group}/{slug}.tsx` calls `defineComponent` with a
literal JSON prop schema, its own props, its slots, its saved variants and its
supported controls; `schemas.ts` holds the shared schema fragments. A variant
sets props and fills slots with React content. Its props replace the own
props key by key, so the own props hold only the keys that every variant
sets, with the first variant's values. The parent's own example renders
without slot content; only its variants and the composing screens fill slots.
`{slug}.view.tsx` implements its markup, or renders the `@mokly/ui` component
that provides it. Each `{slug}.mockup.ts` re-exports the
definition from its group directory, deriving
`design/library/{group}/{slug}`. Variant slugs append one segment. Folder
records title the shared library and any named groups.

Call the definition's `.Component` from screen adapters. Never import a `.view`
module into a screen or create a second standalone implementation. Leave whole
screens, stage/workspace layouts and fixture selection as ordinary composition.

Pass actual screen data at the boundary: labels, destinations, query, selection,
status and counts. Slots hold caller-owned JSX, including previews, Inspect
bodies and native inputs. Resolve scenario navigation in an adapter before
calling a component; missing destinations stay non-links. Top-bar Appearance
owns scheme selection. Inspect links and tag chips are ordinary anchors, so they
can live inside native `details` panels. `../parts/nav_data.ts` is the canonical
catalogue-navigation fixture for both the saved All example and the artboards,
so those views stay aligned; the Canvas artboards retarget its rows to Canvas
artboards in `../canvas/parts/nav_rows.ts`. `../parts/account_nav_data.ts` adds
its Account area, the Profile folder with its own screen as its first `index`
row, the moved Changes rows, and Profile's Changes rows, and
`../parts/variant_nav_data.ts` holds Welcome's Changes-filtered variant rows and
the removed variant's rows. `../parts/entry_paths.ts` owns the depicted paths
that path chips show. `../parts/component_nav_data.ts` owns component parent and
variant identities; the shared fixture and the Canvas artboards compose its rows
instead of copying titles or authored order.

Use explicit semantic `moklyInstance` names for repeated siblings. The
`DesignInstances` context supplies a stable prefix for simultaneous viewport
regions. Flow-step names must be independent of destinations or ordering.
Input ids, label associations and the control's description and invalid state
belong to the form caller; the prop-field component supplies the framing, the
help and error nodes, whose ids are the input id followed by `-help` and
`-error`, and the surface, border and invalid state of whatever native control
the caller puts in its slot, so a prop panel reads the same in every host.

Components may compose registered children. Top bar → Tag picker → Tag chip
records the full nested ownership chain. Components supplied in a caller's slot
retain that caller's ownership.

A design link to the artboard that renders it names the current page with
`aria-current="page"`. Catalogue rows, the selected highlight region, and an
action already in effect get the mark from `useCurrentPage` in
`../parts/design_navigation.tsx`, which compares a destination with the
nearest `DesignNavigation` artboard. Only the top bar's brand link on the home
screen opens its own artboard without the mark.

No screen draws its own frame caption. The Canvas frame names its viewport, as
the shell's frames do.

## Styles And Hosts

The [stylesheet rules](../../../design-library/README.md) say how a
component's sheet imports the `@mokly/ui` stylesheets and how each document
links the sheets in order.

`host.tsx` supplies standalone layout and semantic parents without fixture data.
Inline samples retain intrinsic width. Every variant has actual mobile and
desktop render contexts; every sample is light-only except the two named above.

## Verification

From the repository root:

```sh
npm run build
npx mokly build --config examples/basic/mokly.config.json --strict --out ../../.context/example
npm run typecheck
npm test -- tests/design_boundaries.test.ts tests/design_appearance.test.ts tests/design_catalogue.test.ts
cargo xtask check
```

`build --strict` renders every library sample and every design screen, and
fails on any error or warning. `tests/design_appearance.test.ts` checks that
the light and dark palettes theme the same roles and meet their contrast
pairs, that the Canvas palette scope maps its roles to pairs that meet theirs,
and that the palette declares every token that an imported `@mokly/ui`
stylesheet reads. `tests/design_boundaries.test.ts` checks that marked
boundaries and control edges stay visible, and that only palette sources name
colours. It audits a Canvas sheet's rules against the Canvas palette, which it
reads from the built `@mokly/ui` palette module through the palette scope, and
a `@mokly/ui` sheet's rules against both palettes.
`tests/design_catalogue.test.ts` serves the example and checks that every
sample keeps its page and saved variants, has a real screen consumer in each
viewport, and links only the styles of the components it renders, and that
each design screen records the shared components of its family. It also checks
that one artboard of each scaffold and highlight state draws the Highlight
components switch in the state that the shell shows.
`tests/browser/design_library_cases.ts` compares samples with the shipped
viewer at `/view/example/screens/welcome/`: the catalogue's section heads keep
the viewer's typography, and the top bar's logo keeps the viewer's colours. It
also checks that the mobile compare modes sample fits a 390px phone with a
wider fallback font.
Open the changed pages through `npm run dev` in both viewports. Check
saved variants and local edit, unset and reset in Serve, plus read-only
inspection in the static build. Keep the output directory as an ignored local
artifact; commit the authored source instead.

See the [adoption contract](../../../../../docs/protocol/mokly-design-components.md)
and [inventory](../../../../../docs/protocol/mokly-design-component-library.md).
