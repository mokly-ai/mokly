---
title: "Browse"
description: "The catalogue is one place to open every screen and page your repository describes."
section: "catalogue"
order: 1
---

## The shell

`mokly serve` opens the catalogue on a canvas: the selected entry stands in
the middle as one section of frames on a dot grid, the catalogue floats at the
left, and the right panel floats at the right while an entry is selected. The
catalogue is resizable, and Specs and Components are separate collapsible
sections with icons for folders and for each kind of entry. Specs holds
screens, pages, Markdown documents and flows; Components holds your registered
components. A folder that contains both kinds appears in both sections, each
showing only its own children.

Navigation and local controls are available as soon as the server starts. Each
preview is rendered when you open it, and the complete build and the
comparison with your Git base finish in the background without interrupting
what you are reading.

## Find your way

Every entry has the address `/view/<path>/`, so the tree is the directory
tree of your specs. A folder row only expands or collapses; it never changes
what you are looking at. An entry row opens the entry. When a folder has a
page of its own, from a Markdown `README.md` or `index.md` or a module's index
entry, that page is the folder's first row, and the folder's address
`/view/<folder>/` opens it. A page, document or flow is labelled Overview when
its title is the folder's title. A screen or component keeps its own title.
When a screen or component is its folder's own page and the folder's only
member, its row takes the folder's place, unless a folder record names the
folder.

The head of the entry's section names it and carries its path as a chip you
can copy, so the name to use in a link is always in front of you. In the
Browse tab, each folder in the entry's path is a breadcrumb. A breadcrumb
folder opens the folder's page when it has one; otherwise it opens the folder
in the tree, bringing up the catalogue sheet on a narrow screen. A link inside
a screen opens its destination's canonical page, carries its fragment and
reveals it in the tree.

## Variants

The tree shows one row for a screen or registered component, also when it
declares variants. Open the entry, then choose a variant in the Browse tab's
Variants list. The list names the entry first and then its saved variants,
with a dot beside each one that changed. A screen variant opens as its own
page, and a component variant opens the component's variant set at the
variant's own address, with its Light frame selected.
While a variant is open, its parent's row is the selected row.
[Search](/docs/catalogue/search-and-filters/) can find a variant and keeps its
parent in view.

## Look at a screen

A screen opens as its frames: Desktop beside Mobile, and the Light row above
the Dark row. A screen without a dark view has its Light row alone. Each frame
lays out its view at a real device size, 1280 × 800 for desktop and 390 × 844
for mobile, and scales it with the zoom. The document scrolls inside its
frame. A label above the frame names it, such as Desktop · Light, and a tag
gives its size.

Each frame shows its own scheme, whatever the interface looks like. The top
bar's Appearance selector chooses Auto, Light or Dark for the interface. An
embedded viewer takes its appearance from its host, and keeps a Dark preview
control for a Markdown document when the catalogue has dark views.

In the Browse tab, Frames turns the Mobile, Desktop, Light and Dark frames on
and off, and the canvas refits around the frames that stay. A screen without a
dark view reads Light only on its Dark toggle, and a toggle that hides a
changed view carries a dot. The Highlight components switch beside the toggles
marks the registered components on every shown frame. Your choice stays as
you move between screens, and a full page load shows every frame again.

## Pan and zoom

An entry opens fitted: the largest zoom, up to 100%, at which every shown
frame fits. Drag the canvas around the frames, or scroll it with the wheel or
two fingers, to pan; on a touch screen, one finger pans. The wheel over a
frame pans the canvas too, until you click in that frame or move into it with
Tab. In the Browse tab, the click also reaches the page. The frame then
scrolls its own document until you click the empty canvas, press Escape, or
click in another frame. While it scrolls, the page of every other frame dims,
so you can see which frame takes the wheel. The dimming changes nothing about what a
click does. In Inspect, the frame that holds the selection scrolls
its document. There, an Escape that steps the selection up one level keeps the
frame scrolling, and an Escape that clears the selection stops it. In every
tab, an Escape that turns off Highlight components keeps the frame scrolling.
On a narrow screen, the one frame always scrolls its document, and nothing
dims.
Hold ⌘ or Ctrl while you scroll, or pinch, to zoom about the pointer, over a
frame too. Over a panel or the top bar, ⌘ or Ctrl with the wheel and a
trackpad pinch zoom the canvas about its centre, not the page.

The zoom pill at the bottom of the canvas holds Zoom out, the zoom level, Zoom
in and Fit. Click the zoom level to show 100%. Outside a text field, `+` and
`-` step the zoom, Shift+0 shows 100%, Shift+1 fits again, and Shift+2 zooms
to the selection. Hold Space and drag to pan, also over a frame. The Keyboard
shortcuts button at the right of the pill lists every key, as
[Keyboard shortcuts](/docs/catalogue/keyboard-shortcuts/) explains. For an
entry in Changes, Change N of M stands left of the pill and [steps through the
changes](/docs/catalogue/changes/#step-through-the-changes). After you
pan or zoom, the canvas stays where you put
it until you fit it again or change the frames. Another entry with the same
frames, such as the screen that a link in a frame opens, keeps the zoom and the
position. An entry with other frames, or another component, opens fitted.

A Markdown document stays in its place, so it has no pan, no zoom and no zoom
pill. Scroll anywhere between the side panels to read it, without a click
first. If your page host serves the catalogue from another origin and an
earlier Mokly built it, scroll over the document itself.

## Components, flows and documents

A component opens as its variant set: a row for its own example, then one row
for each saved variant, each with its Light frame beside its Dark frame. Each
frame takes the size of the component's own document, and Frames has the
Light and Dark toggles alone.

A flow opens as one row of its steps, in step order. Under Frames, turn
Mobile, Desktop, Light and Dark on or off for every step. Each step shows every
view that you turn on, Desktop beside Mobile and Light above Dark. A flow opens
on Desktop and Light, or on Mobile and Light on a narrow screen, and keeps its
own choice apart from the screens. The title above each step opens that step's
screen.

A page or a Markdown document opens as one reading frame. A Markdown document
follows the interface appearance. A link that names a scheme, such as
`?scheme=light`, shows that scheme instead, and later pages keep it until you
change the appearance. A document without a dark rendering keeps its light
document, labelled Light only. A page keeps its one light document.

## On a narrow screen

Below 900px wide, the canvas shows one frame at a time. The bar at the top
names the entry, and its Frame picker chooses the frame. A screen opens on its
Mobile frame in the appearance's scheme, such as Mobile · Dark in a Dark
appearance, or in the scheme that a link named, and a pinch zooms. The dock at the bottom
holds Catalogue, the right panel's current tab, Browse or Inspect, and Fit. A
Markdown document has no pinch zoom and no Fit. The dock's Browse
button shows an open eye. Catalogue and the tab each open their panel as a
sheet from the bottom of the screen, and the sheet's grabber expands it. The
panel's tabs at the top of its sheet switch the tab. In Inspect, while you
have an element selected, a pill above the dock names it and opens the panel.

## Browse and Inspect

The right panel holds the Browse tab and Inspect, in that order.
Every entry has the Browse tab. A page, a Markdown document, a flow and a
removed screen's previous version have no Inspect tab. The Browse tab describes
the entry, and Inspect describes the element you select on a frame, as
[Details](/docs/catalogue/details/) explains. When the entry has something to
compare with your base, the Browse tab also has a Changes section, as
[Changes](/docs/catalogue/changes/) explains.

The selected tab also sets what a click on a frame does. In the Browse tab,
you use the page: a click acts on it, and a link follows. While you compare in
a mode other than Current, a click selects nothing and follows no link. In
Inspect, a click selects, and the page's links and controls do nothing. In
every tab, a ⌘ or Ctrl click or a middle click on a link
to another entry opens it in a new browser tab.

With Highlight components on in the Browse tab, the highlight only draws, so
the page keeps its links. Click a highlight label to select its component and
open Inspect. A flow has no Inspect tab, so its labels only draw, and a click
on one acts on the page.

## While you work

A watched server reloads the catalogue when your sources change and restores
your search, your filter, the folders you opened, the frames you chose and
your scroll position. Back and Forward return to the position you left.
Moving a file in a root moves its entry in the tree and in the breadcrumbs
after the reload.
