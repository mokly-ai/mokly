---
title: "Details"
description: "The evidence behind a screen, beside the screen."
section: "catalogue"
order: 4
---

## Open the right panel

While an entry is selected, the right panel floats at the right edge of the
canvas. On a narrow screen, the dock opens it as a sheet. Its tabs are Browse,
Inspect and Changes, each when the entry has it. The Browse tab describes the
entry, and every entry has it. Inspect describes what you select on a frame.
A page, a Markdown document, a flow and a removed screen's previous version
have no Inspect tab. The Changes tab compares shown views with your base, as
[Changes](/docs/catalogue/changes/) describes. It appears when Changes lists
the entry or a shown view can compare. In a component's variant set, that
view can be in any shown row.

A full page load opens the Browse tab. A Used by link opens Inspect, with its
component selected, and a link that asks for a comparison opens Changes. The
tab you choose stays as you move to another entry that has it. Otherwise the
Browse tab opens.

## What the Browse tab holds

The Browse tab lists these parts from the top, each when the entry has it:

- The entry's title, its kind, its change status and its description, then
  its details: its path and source file, the address that a screen declares,
  the previous path when Changes paired a moved entry, its schemes, the views
  that changed, its tags as chips you can search from, its related documents
  and the flows that use it. Each folder of its path is a breadcrumb.
- The comparison details of an entry without a Changes tab, as Stylesheet
  evidence below explains.
- Variants: the entry and its saved variants. Choose one to open it.
- Frames: the toggles of the frames that the canvas shows, and the Highlight
  components switch.

A Markdown document's Browse tab holds its head alone.

## What Inspect holds

Inspect lists these parts from the top:

- Layers: the components, elements and slots of one frame's page, nested as
  they nest on the page. It lists the frame that holds your selection, else
  the first frame on the canvas. Its head names that frame and counts the
  component instances and the components of its view. Drag the separator
  below Layers to share the height between Layers and the parts below it;
  your split stays when you come back. On a narrow screen, Layers fills the
  top of the Inspect sheet.
- Selection: the component, the element or the frame that you selected. While
  the details of a frame's elements load, it reads `Loading element details…`.
- Props and Usage, folded until you open them. Usage lists where a component
  is used and the screens that its change affects.

Catalogue-wide usage is explicitly unavailable until the background check has
finished; it is never shown as zero consumers.

## Select on a frame

While Inspect is the selected tab, click a frame to select the innermost
component under the pointer. The canvas outlines it with handles and tags for
its component and its size. Selection then lists the props and slots that it
received, its size and box model, and its component's source file, and its
component chip opens the component's page. A press on the component's row in
Layers selects it in the same way.

Click again inside the selected component to select the element under the
pointer, such as a heading or a link. While an element is selected, a click
inside the component that holds it selects another of its elements. A click on
a component nested inside that component selects the nested component, and a
click on the component's own text outside its elements keeps the selection. A
click outside every component selects the element under the pointer at once.
The canvas outlines a selected element as it outlines a component, and its tag
gives the element's tag name and first class, such as `a.firna-view`.
Selection shows the element's tag, `id` and classes, its size and box model,
and its place in the source. Its chip names the component that holds the
element, such as `Action · primary`, and a click on the chip selects that
component. For an element outside every component, the chip names the entry.

While the pointer rests on a frame, a thin outline and a tag show what a click
there selects: a component or an element. Where a click would select nothing,
such as on a component's own text, no outline shows. A narrow screen shows no
outline. Elements become selectable when the frame's element details are
ready, and component clicks work while they load. A frame without element
details reads `Element details aren’t available for this frame.` under a
selected component's head, and its clicks select components only. While
Highlight components is on, a click selects components only too. On a narrow
screen, the pill above the dock names the selected element, the component that
holds it and its padding, such as `a.firna-view in Action padding 10`.

Press Escape to step up one level: from an element to its parent element, from
a component's top element to that component, and from a nested component to
the component that holds it. On an outermost component, a selected frame or an
element at the top of the page, Escape clears the selection. Press Enter to
step down to the first child of the selection, and Shift+2 to zoom to the
selection. [Keyboard shortcuts](/docs/catalogue/keyboard-shortcuts/) lists
every key. Click the empty canvas to clear the selection at once. In Inspect, a click on a link or a
control in the page selects too: the link does not follow, and the control
does not change. A ⌘ or Ctrl click or a middle click on a link to another entry
selects nothing and opens the link in a new browser tab. A click selects
nothing while the Browse tab or Changes is the selected tab. Your selection
stays while you look at another tab, and Inspect shows it again when you
return.

## Select in Layers

Layers opens with the rows down to the outermost components open. A component
row names its component and its instance, such as `Action · primary`, and an
element row names the element's tag and first class, as its tag on the canvas
does. A slot row names the slot and the entry or component that fills it.

Press a component row or an element row to select its component or element.
The frame's page scrolls to it, and Selection shows it. A press on a slot row
opens or closes it. Every selection, on the canvas or in Layers, opens its
path and its own row in Layers and scrolls that row into view. While the
pointer rests on a component row or an element row, the canvas outlines its
component or element. Layers takes one Tab stop: Up and Down move between the
rows, Right opens a row, Left closes it or moves to its parent, and Enter
acts as a press. Until a frame's element details are ready, and on a frame
without them, Layers lists component rows only.

While Highlight components is on, selecting a nested component in Inspect
focuses the highlight on that component and the other components inside the
same component, and dims the rest. Opening or closing a row in Layers selects
nothing, so it leaves the highlight as it is.

## Stylesheet evidence

The comparison details hold the evidence behind a change. They follow the
compare modes in the Changes tab, and an entry without a Changes tab keeps
them in the Browse tab, after its head. There they start with the branch point
that Changes compares with, when the catalogue knows its name. The sentence
stays while the next entry's details load. A catalogue embedded in another
product has no name, so its evidence leaves that sentence out and keeps the
rest.

When a stylesheet you link has changed, the comparison details name the
changed styles that apply to this screen outside the components changed by
those styles, or say the change can apply anywhere on it.
A stylesheet whose changed styles reach nothing on the screen is listed as
examined and excluded instead, and never produces a Changes row. Selector text
stays inside that secondary list, and a screen kept only by a stylesheet edit
reads "Styles this screen uses changed" in a loaded comparison.

The comparison details show this evidence in Current, before you choose
another compare mode, for screens and component pages alike. Another mode
keeps those details and adds the evidence it retained. Each stylesheet is
listed once, with its own sentences and selector lists beneath it. For
outside matches, the text says “These changed styles also apply outside the
changed components on this screen:”. If no component changed through those
rules, it says “Changed styles that apply to this screen:”. A rule inside an
unchanged component invocation can appear in that list. Uncertain changes
have a separate explanation beside it.

A component-only style change can leave a screen under Affected screens with
no Changes row of its own. That screen keeps the changed styles it uses, links
each changed component, and ends its comparison details with “Changed
components that this screen uses affect its preview.” A component in that
position ends with “Changed components that this variant uses affect its
preview.” A saved variant links the changed components that its own views
use, and its parent links only those that the parent's own views use. On the
component's own page the comparison details say “Changed styles that apply to
this component:”. A component page with only a wrapper change has its own
Changes row, says “Changed styles that apply to this variant:”, and that rule
gives it no Affected screens. The comparison details name the stylesheet
actually loaded, including a generated stylesheet when CSS comes from
JavaScript. Private source files do not supply comparison evidence.

A document page has no compare mode, but its comparison details carry the same
evidence once Changes is ready, with “page” in each sentence, for example
“Changed styles that apply to this page:”. Its status sits beside its title. An
unchanged document that links an examined stylesheet ends with “No changes to
this page.”

## Component props

A component opens as its variant set, and Props in Inspect edits one saved
variant: the variant of the selected frame, or of the frame that holds the
selected element. Choose a variant under Variants in the Browse tab, or click
a frame's label, to select its frame; while nothing is selected, Props asks
you to choose a variant. While serving locally you can edit text, boolean,
number and preset controls and see the result immediately; Reset restores the
variant's declared props. A published catalogue keeps the variants and the
inspection with the controls read only.

Serve and exported shells can also show changed saved inputs as Before and
Current props. Embedded viewers show current props only: their public catalogue
has no branch-point usage data from which to show input changes, moved or not.
