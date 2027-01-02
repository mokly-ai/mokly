# @mokly/ui

`@mokly/ui` holds every element and every stylesheet of the Mokly Browse
shell: its components, its theme, and its layout. It also holds the named
palettes of the Mokly design language as typed data. `@mokly/viewer` composes
the components into the shell that Serve, the static build, and React hosts
render, and the [design mockups](../../docs/design/README.md) render the same
components. Depend on this package only when you render one of its components
or read a palette yourself; a host that embeds a catalogue uses
`@mokly/viewer`, which depends on this package at the exact shared version.

## Responsibilities

- Every element of the shell: the markup, the styles, and the local
  interaction of each component, with props in and callbacks out. The viewer
  renders no element of its own.
- Every style rule of the shell: the theme, the reset class `mbk-reset`, one
  CSS file beside each component, the shell layout, and the rules of the
  embedded root.
  Every rule stays outside every cascade layer, and `styles.css` holds them
  all.
- The highlight mask that marks component instances over a preview, drawn from
  the boxes that the viewer's frame adapters return.
- The named palettes: the colours of the light and dark schemes and the font
  stacks of each palette, as data that applies nothing. The theme stylesheet
  and the palette part of the `mokly-html` Markdown style are generated from
  the Canvas palette, so no component reads the module itself.
- Nothing else. A component reads no store, no context, no catalogue read
  model type, no network, and no history. It renders the `<iframe>` element of
  a preview but never reads the frame's document. React and React DOM are the
  only peers.

## What This Package Does

Each component is a subpath export, such as `@mokly/ui/appearance-selector`,
and `@mokly/ui/styles.css` is the only stylesheet subpath. `@mokly/ui/palette`
and `@mokly/ui/held-reveal` are the subpaths that are not a component. The
package has no root entry.
`styles.css` holds the rules of every component; a component's own stylesheet
leaves out the components it renders, such as the change mark of the
appearance selector. The viewer bundles `styles.css` into its own `shell.css`
and `styles.css`, so a delivery or a host loads one stylesheet as before. A
shell container that needs the store stays in `@mokly/viewer` and renders
package components.

The theme declares the shell's tokens, such as `--chrome-surface`, and the
Light and Dark palette on the viewer root class `mbk` and on the standalone
stub's document class `mbk-document`, never through a `:root`, `html`, or
`body` selector. It is generated from the Canvas palette: it declares every
Canvas role as a `--cv-*` property, such as `--cv-signal`, and each shell
token takes its value from a Canvas role, a mix of two, or a fixed value. A
root states its appearance in `data-mokly-theme`; Auto follows the reader's
system. Each component puts the reset class `mbk-reset`
on every element that it renders, apart from the host slots, whose content
stays the host's. The class gives the element border-box sizing and the
reader's reduced motion, resets links and text blocks, and gives a focusable
element the focus glow. Safari exposes a list without markers as a group, so
each list that a component draws without markers is a `PlainList`, which states
the list role. A list inside a navigation landmark does not need it, because
Safari keeps it a list. `@mokly/ui/plain-list` exports it for the lists of a
host, such as the cloud app, whose styles load after the package's.
No rule reaches the host page or host slot content. A
host that renders a component outside a viewer root puts it inside an element
with the viewer root class, or declares the tokens itself, as `design.css` of
the design mockups does.

`@mokly/ui/palette` exports `palettes`, each named palette by its name, with
its types. A palette gives the `PaletteColors` of its `light` and `dark`
schemes, and its `fonts`: the `sans` and `mono` stacks. Each colour is an
opaque `#rrggbb` value: the surfaces `background`, `surface`,
`surfaceRaised`, and `surfaceMuted`, the grid's `dot`, the inks `text`,
`textSecondary`, and `textMuted`, the lines `border` and `borderStrong`, the
signal roles `signal`, `onSignal`, `signalSoft`, and `signalDeep`, the button
pair `signalFill` and `onSignalFill`, and in `people` the `fill` and `ink` of
each of the eight people colours. `PEOPLE_COLORS` names them in the order of
the `PersonColorIndex` by which a host names a person's colour, from 0 to 7.
The inks and `signalDeep` read at 4.5:1 on every surface,
as do the labels on `signal` and on each person colour; `borderStrong` and the
button label reach 3:1. A test holds each pair. `canvas`, the look of a design
file, is the only palette. It names Geist and Geist Mono but ships no font
file, so a page that draws in it loads the faces itself: the viewer delivers
them for the shell, and `design-fonts/geist.css` of the design mockups loads
them for the designs. The module applies nothing: a consumer declares the
values in its own terms, such as the custom properties of a stylesheet, as the
generated theme does.

```ts
import { palettes } from "@mokly/ui/palette";

const { background, text, signalFill } = palettes.canvas.light;
```

## Quick Start

```tsx
import { AppearanceSelector } from "@mokly/ui/appearance-selector";
import "@mokly/ui/styles.css";

export function Toolbar() {
  return (
    <AppearanceSelector
      value="auto"
      changed={false}
      changedId="toolbar-appearance-changed"
      changedText="Other theme changed"
      onChange={(theme) => console.log(theme)}
    />
  );
}
```

`changed` shows the change mark, and `changedId` names its wording, which the
select's `aria-describedby` points at while the control is marked. By default
the select is uncontrolled, so `value` is only its first choice. A host that
keeps the appearance in its state sets `controlled`, and the select then
shows `value` at every render.

`ChangesSection` draws the Changes section of the right panel's Browse tab,
with its parts in a fixed order under its heading: the host's `changesStart`
slot; the `CompareModes`, one row of icons whose tooltips give the names and
the keys, then Scroll together and Refresh; and the comparison details. The host
puts the details of a screen, a component or a page in `ComparisonDetails`, a
native disclosure that starts closed and counts the changed `files`, such as `1
file`, and it gives a use case's changed steps without that fold. An absent part
draws nothing, and the host draws the section only for an entry that has
something to compare or to say. The slot's container is the `changesStart`
container of `HostSlot`, which carries no reset class, because its content stays
the host's: the section draws no
container for an absent slot, hides a container that the host's component
leaves empty, and gives the container to `slotRef`. The host holds the mode and
the switch, and binds the mode keys.

`ChangeStepper` draws the change stepper on the canvas, a raised group named
Changes that reads `Change N of M` with Previous change and Next change, which
are disabled at the ends of the list. The host renders it in the main region,
over the canvas. It stands left of the zoom pill, above that pill where the
canvas between the floating panels is too narrow, and above the dock below the
layout breakpoint. It takes no keys, and a tooltip names each step.

A static mockup draws each part of the Changes section and the change stepper
without a script: a step, a mode or a chip with an address is a link, and a
step without one is a picture of itself. On `CompareModes`,
`interactive={false}` draws a mode without an address and Refresh as pictures
of themselves and a chip without an address as inert text, and Scroll together
stays a native switch.

`TopBar` and `CatalogueNavigation` draw controls that act through a script. A
static mockup gives `TopBar` a `brandHref`, which draws the brand as a link,
and sets `interactive={false}`, which draws a brand without an address as a
picture of itself. The bar draws no menu, also in a static mockup, because the
dock opens the catalogue's sheet; its `drawerOpen`, `navigationId`, and
`onDrawer` props stay for earlier hosts and change nothing. It gives
`CatalogueNavigation` a `filterHref`, which draws each filter that has an
address as a link, and sets `operable={false}`, which draws the other filters
as text, and Collapse all and the separator as pictures of themselves. The
`toggleHref` and `closeHref` of its `search` draw the search's toggle and Close
search as links, and without an address each is a picture of itself. The link
or the text of the shown filter is marked as the current page. A tree row
without an address is a picture of the row.

A static mockup gives `TagChip` an `href`, which draws the chip as a link, and
sets `interactive={false}`, which draws a chip without an address as a
picture of itself. It gives `TagPicker` a `toggleHref` and each tag an `href`,
which draw the button and the chips as links, and sets `operable={false}`,
which draws the button and each chip without an address as pictures. Behind a
link or a picture nothing can open a closed picker, so the picker leaves its
closed panel out. `renderChip` draws each chip through the host's own
component, so that the design catalogue records each chip.

`CatalogueNavigation` renders the column around `CatalogueTree`, which draws
plain records that the host builds: sections, folders, and entry rows, each
with its keys, label, depth, address, and open, hidden, and changed states. An
entry row's `readers` draw at its end, before its changed mark, through
`RowReaders`: the first two avatars and the count of the rest, which assistive
technology skips. Each disclosure choice reaches `onDisclosure` with its key
and its new open state, and the resize separator reports widths through
`onWidth` and `onWidthCommit`. A double click restores `startingWidth`, 252px
by default, or asks a host that passes `onWidthReset` to forget the chosen
width. While the Changes filter shows, the foot names the comparison `base`.
`TopBar` takes the end control as a slot. An embedded root also gives it
`host`, the `TopBarHost` containers of its three top-bar slots: the bar places
the start slot after the brand, the centre slot in its middle column, and the
end slot after the end control, and a bar with host slots draws the mark alone.

The `search` record of `CatalogueNavigation` draws the search's toggle at the
end of the head, and the row of its field below the head while `open` is set.
The toggle opens the row and moves focus to its field. The toggle, Close
search and Escape close the row and return focus to the toggle. The host holds
the open state and the query: it receives each request through `onOpenChange`
and each typed text through `onSearch`, and it clears the query of a search
that closes. A row that the host opens takes no focus, and `inputRef` gives
the host the field, so that its search keys can focus it. `tagPicker` is the
slot before Close search. Escape acts from each control of
the row. While `tagPickerOpen` is set, the row leaves Escape to the host, which
closes the picker first. The `shortcut` of the record names the key in the
toggle's tooltip: `⌘K` for `command`, or `Ctrl K` for `control`. The toggle
and the field then name the search keys, `⌘K`, Ctrl+K, and `/`, to assistive
technology through `aria-keyshortcuts`, and the host binds them. A host that
gives the keys to something else, such as a command palette, passes no
`shortcut`, and the search names no key.

An open search also shows its `shortcut` as a key hint before the tag picker.
The hint hides below the layout breakpoint and when the host takes Search.
With `singleKeys` false, the toggle and the field leave out `/` from
`aria-keyshortcuts`. `onEscape` lets a host take Escape before the row closes.

`TagPicker` draws the tag button of the search field and the picker that it
opens. The host holds the open state and the focused chip. It receives the
open state, each step of the focus, and each chosen tag through callbacks,
and the picker keeps the roving focus of its chips, Escape, and the focus
return to its button. In a floating catalogue, `shell-layout.css` hangs the
picker from the field with CSS anchor positioning, so the picker ends inside
the column and its chip row scrolls in a short window. `TagChip` is the toggle
chip of one tag, which an entry's details also draw. `IconButton` draws the 34px icon control, such as
a toggle. `ChangeStatus` shows an entry's change status beside its title.

`MetadataRow` draws one labelled value, as a row of the metadata column or,
in its `props` presentation, as a `dt` and `dd` pair, and `MetadataCode`,
`MetadataLink`, `MetadataChips`, and `EntryChip` draw the values of a row.
`ExternalLink` draws a link that leaves the catalogue, such as the Storybook
link of a stories entry's Details, in the accent of a metadata value's link:
its words, then the external-link glyph of `CanvasIcon`, then the label
`(opens in a new tab)`, which only assistive technology reads. It opens its
`address` in a new tab with `rel="noreferrer"`, so the reader keeps the
catalogue and their prop edits. The address is a `WebAddress`, which only
`webAddress` makes: from an absolute `http:` or `https:` URL with a host and
without user info. For any other string, such as a `mailto:` address from a
published index, `webAddress` gives `undefined`, and the caller draws no
link.
`PropField` draws one field of Inspect's Props with the native control of its
kind; its help and its error take the ids `{id}-help` and `{id}-error`. A field
with `edited` offers Undo, and `ReadOnlyRows` lists the props that no control
edits in rows of the same form.
`ControlsPanel` and `SavedPropsPanel` draw the edit form and the saved props,
and `EditStatus` draws the status of a render
of edited props over the preview. `PropsPanel` and `UsageList` draw the
supplied props and the Used by lists from plain records, and
`ComparisonEvidence` draws the comparison facts of an entry's Changes section
in the designs' order, starting with the outcome line of each compared frame in
a list named Compared frames. It draws no heading, because the fold around it
names it. It draws each changed file and each examined and excluded stylesheet
as a card, as the [CSS evidence in the
shell](../../docs/protocol/mokly-css-evidence-shell.md#shell-presentation)
fixes. The card of a file with outcomes is a native disclosure, so it opens
without a script. Its open state follows the contract's rule when it first
renders, and again when the list changes between one stylesheet with outcomes
and several. Between those times, a reader's choice holds while the evidence
stays mounted. The host supplies each text that it derives from the catalogue,
and the controls' wording, which the design catalogue shares.
`TextButton` is the text button of these panels.

`PanelTabs` draws the strip of the right panel's tabs as a tab list: Browse,
Inspect, and the tabs that a host of the panel adds, each by an id
of the host's, in the order of `tabs`. The ids are `PanelTab` by default. A
host that adds tabs passes its own union, such as `PanelTab | "notes"`, to
`PanelTabItem`, and `selected` and `tabs` give the strip that union, which
`onSelect`, `tabId`, and `panelId` then receive. The host holds the selected
tab and receives each choice through `onSelect`. The arrow keys, Home, and End move
between the tabs and select them. Each key starts from the focused tab, also while
the host keeps another one selected, an arrow moves to the tab on its side in
either text direction, and the strip scrolls to the tab that the key focuses.
`tabId` and `panelId` give the ids that join each tab to its body. `selectedRef` receives the selected tab's button,
so the host can move focus there. A strip of five tabs or more takes less
space round each label, and a smaller label in a narrowed panel and in a
sheet on a screen narrower than 390px, so that five tabs fit. Tabs that pass the strip's
width scroll sideways with no scroll bar, under a 24px fade at each edge past which tabs
stand, and the strip scrolls the least distance that shows the selected tab
whole, clear of the fade, when the selected tab changes and when the strip
shows or changes its width. It does the same after a change of its tabs that
moves or cuts a selected tab that showed whole, while a reader's scroll that
hides that tab holds until the next selection. For a selected tab wider than
the room between the fades, the strip does not scroll while its label shows
clear, and else it centres the label. Each `PanelTabBody` fills the panel's
body and scrolls apart from the other tabs, so the `FloatingPanel` that holds
the tabs takes no `scroll`. A hidden body stays mounted, so its folded
sections, its fields, and its scroll place keep their state. A body that
mounts hidden starts at its top when it first shows. `PanelHostTabBody` is the body of one
of a host's tabs: it holds the host's content in a `hostTab` container of
`HostSlot`, which carries no reset class, gives that container to `slotRef`,
and fills the panel's body with it, so the host's content can fill the panel
and scroll its own parts. Content taller than the panel scrolls the container.
`InspectPanel` holds the sections of the Browse tab or of Inspect in their
order. Its text breaks a word that is wider than its column at any character,
and a path chip keeps its own rule. `InspectSection` draws one section with
its head and an optional count, and `InspectFold` a folded section, a native disclosure, with its
count. `InspectHead` draws an entry's title, its `Component` tag, its status,
and its description above the rows that the host gives. While the host says
that the entry's detail is `pending`, one line stands where the description
goes: `Loading description…` as a status that `focusRef` receives, or after a
failed load `Description couldn’t be loaded.` as an alert, with Try again,
which calls `onRetry`, or opens `retryHref` in a static depiction. Once the
text shows, `contentRef` receives the description, or the title of an entry
without one, so that the host can focus it after Try again. A description of
more than three lines shows its first three, which fade out, with a down
arrow, Show more, that unfolds the rest and then folds it again as Show less.
The head measures the text in the browser at each change of its size, so a
static render shows the whole text.
`InspectVariants` draws the list of an entry's variants. Its rows are links,
or buttons where the host handles the choice. `MetadataPath` draws a path in
a code chip whose folder segments are breadcrumbs: a link to
a folder's own page, or a button that reveals the folder. `FramesFilter` draws
the Frames filter: the Mobile, Desktop, Light, and Dark toggles, the note of a
disabled toggle, such as `Light only`, and the change mark of a toggle that
hides a changed view, whose wording the toggle names through
`aria-describedby`. It holds the Highlight components switch, whose
description takes the id `descriptionId`. `InspectSelection` draws the
Selection section for nothing, an instance, an element, or a frame. With a
selection, a strip at the top of the section holds the Detail and Props icon
tabs and the label of the selection's frame, and it stays in place while the
section scrolls. The host holds the shown `tab` and changes it in `onTab`.
Detail draws the selection's facts. Props draws `props`, such as an edit form,
for a selected frame or instance. Without `props`, it lists the supplied props
and the slots of an instance. Props is off for an element, and for a frame
without `props`, and Detail then shows. Both bodies stay mounted, so a form
keeps its state while Detail shows. A selected frame gives its `entry`, its label, and, where known,
its size, its count of `components`, and its source. `BoxModel` draws the box model of an instance or an element as one image whose
accessible name gives the same numbers in words. The head of a selected
element holds the chip of its holding component, such as `Action · primary`,
which is a button that reaches `onSelectHolder`, or the chip of the entry,
which is a picture. Its rows give the element's tag, its `id` and its
classes when it has them, and its size, and its source line gives the line
where its holding component is used after the component's name, or the
entry's file. No element shows its own line. The section draws no path and no
children of an element. `elementDetails` gives the state of the listed
frame's element details: with `loading`, the section draws the plain note
`Loading element details…` below its chip in each of its states,
so above the hint with nothing selected, and with `unavailable`, the plain
note `Element details aren’t available for this frame.` below the chip of a
selected instance.

`LayersTree` draws the Layers tree of the canvas's frames at the top of
Inspect, as the [Layers tree](../../docs/protocol/mokly-viewer-layers.md) and
its [layout](../../docs/protocol/mokly-viewer-layers-layout.md) specify. Its
head holds the label `Layers` with `count`, such as `4 frames`, then at most
one line of the current frame. `head.usage` gives `Waiting for the component
preview.` as a polite status, or `Component inspection is unavailable for this
view.` Without it, `head.elementDetails` gives `Loading element details…` as a polite status, or `Element details
aren’t available for this frame.`, from the same source as the Selection
section's notes. The host
gives the shown rows in page order, each with its id, its depth, its
disclosure, its layer (a frame with its name and its glyph, a component with
its title and instance id, an element with its name, or a slot with its name
and writer), and its `marked` flag. A frame row stands at depth 0, and the rows
of its page follow it from depth 1.
Rows indent 12px for each level from an 8px root inset and draw one guide for
each ancestor level.
A name never wraps or ends in an ellipsis: the rows' region scrolls both ways,
and the hover and selected fills span its scroll width. The marked row keeps
its selected fill under the pointer. The rows form a tree
widget with one tab stop: Up, Down, Home, and End move between the rows, Right
opens a row or moves into an open one, Left closes it or moves to its parent,
and Enter does what a press does. A press on a frame row, a component row, or
an element row reaches `onSelect`, a press on a slot row or on a disclosure reaches
`onDisclosure`, and the pointer on a row reaches `onHover`. After each change of the rows, and
when the tree goes, `onHover` hears the row under the pointer again, or
`undefined` when that row is gone, because a browser reports no leave of a
removed row. A new `rows` array is a change of the rows, so a host keeps the
same array while no row changes what it names. A new marked row
takes the tab stop, and while a row holds the focus, the focus too, so the
keys act from the new marked row. A cleared selection leaves the focus and
the tab stop on the focused row. After each change of the rows, and at each size change
of the rows region, the tree keeps the marked row in view in the region with
a row of room above and below it and its start in view sideways, and no
other scroller moves. A new mark waits until the region has a box, such as
in a closed sheet that opens. The tree leaves the region where the reader
scrolled it away from the row, and where a disclosure that the reader made
moved the rows, and with the same rows and size it scrolls nothing.

`InspectSplit` sets the tree above the details, such as Selection, which scroll apart from the tree in a region that `detailsRef` receives. The
split fills the panel's body. The tree takes its share of the split,
whatever the number of its open rows. `separator` draws the separator on the
tree's lower hairline, which a drag, Up and Down by 16px, Home and End, and a
double click move. Its share is a fraction of the split's height, one half
(`STARTING_SHARE`) by default, and each share that it reports to `onShare`
and `onShareCommit` keeps the tree's head and three rows above it and the
Selection head below it. The tree writes its share at each render, the
host's or the starting share, as the percentage `--mbk-layers-share`, which
the split's stylesheet reads. The separator measures its bounds at its first
render and at each size change of the split and the head, and announces them
as its range in whole percent, rounded inward, with its value clamped into
the range. Home, End, and a drag stop at the same bounds. The host keeps the
share. Below the layout
breakpoint, in the phone's Inspect sheet, the split draws no separator and
the tree takes the height of its open rows, up to two fifths of the sheet's
body. The resting grip and
the thin scroll thumbs of the rows and the details take the control edge,
and the grip turns accent while hovered, focused, or dragged.

`useHeldReveal` of `@mokly/ui/held-reveal` holds one request to scroll a
scroller until the scroller has a box, because a scroll in a closed sheet or
in a tab that is not selected moves nothing. `request` calls its `serve` at
once where the scroller has a box, and otherwise when the scroller gets one.
It calls it once, with the scroller, and a new request takes the place of one
that still waits. `cancel` drops the request that waits. The Layers tree's
marked row, the viewer's scroll of the details to Selection, and its scroll of
the catalogue to the current row use it.

```tsx
const details = useRef<HTMLDivElement>(null);
const held = useHeldReveal(details);
useLayoutEffect(() => {
  held.request((scroller) => {
    scroller.scrollTop = 0;
  });
}, [held, selected]);
```

The Agent tab parts draw a host's tab that holds a branch's agent sessions,
such as the cloud's. They take every word and every glyph as props, and every
control that the host draws, such as a button, the message field or a failure
frame, as a slot, so the host's own controls and icons stand in them. A glyph
prop stands in a frame that assistive technology skips. `AgentTab` draws the
tab's column: its `head`, which a hairline closes, a body that scrolls
between the head and its `foot`, and a status that only assistive technology
reads. The status is always present, so a host that sets `status` when work
starts has that word announced, and a host leaves it out again so that nobody
hears it twice. The same part gives `AgentTabState`, the glyph, title,
optional line and optional action that the body shows where it holds no log.
`AgentSessionTabs` draws the session tab row, a navigation region named by
`label`: one tab for each session with its glyph and title, the `current`
tab on the surface with the host's `close` control, the other tabs that
shorten first, and the host's `end` controls; a tab reports its key through
`onSelect`. `AgentBranchLine` draws the branch line: its `from` word and the
start branch in code type, which wraps and never shortens, then, at the
line's end, the `commits` words and the host's `end` control. They share the
name's row while the name leaves room for them, and take a row of their own
under it otherwise. Their part is 30px high, or 44px below the layout
breakpoint, and reserves 232px or the available width if less, whatever the
end control is. This fits "No commits yet" beside Open pull request. A
taller control, such as a link with a 44px touch target, stays centred and
extends outside the row. Changing the control leaves the rows and log in
place.
A refusal of the end control's write stands around the whole line in the
host's own failure frame.

`AgentLog` draws the session's log, a region named by `label` that a keyboard
reader can scroll, whose newest entries stay at its foot. Its entries, in the
order that the host gives them, are `AgentPrompt`, the member's message in an
ink bubble, whose sender assistive technology hears first;
`AgentPromptAttachments`, the chips of that message's attachments under the
bubble, a list named by `label`, each chip with the host's thumbnail, which
fills its tile and which assistive technology skips, or the host's kind
glyph, the file's name and its size, where only a chip with a thumbnail opens
the larger view, through `onOpen` or the host's `href`;
`AgentWork`, a
turn's work as a native disclosure with the host's `summary`, one glyph for
each tool in the order of first use, and its tool calls, messages and the
host's child threads in order, whose open state the host holds and whose
`onOpenChange` hears only a toggle that moves the fold away from that state,
not a toggle of a fold inside it; `AgentThread`, a read-only child thread in
that list, such as a subagent's, under the step that started it: a native
disclosure whose line gives the host's glyph, its `title`, which wraps
rather than shortens, and its `summary`, with `kind` heard first where the
title does not say it, and whose list gives its steps and then its `reply`,
with no control, and whose open state the host holds in the same way;
`AgentReply`, the agent's reply as the blocks that the host parses from its
Markdown: headings, paragraphs, lists, quotes, code blocks, tables and rules,
with strong, emphasised, struck and code runs and links, drawn as elements and
never as host HTML, where only an `http`, `https` or `mailto` link opens;
`AgentWorking`, the line of a running turn or of a message that waits
for its turn, with its word and its time, which announces neither, because
the status of `AgentTab` announces the start; `AgentTurnFoot`, a
finished turn's time and a toggle chip for each changed file with
`+{added} −{removed}`, or no counts for a file with neither, pressed while
its diff shows, which asks for its file or, pressed, for none through
`onOpenFile`; `AgentDiff`, that file's diff, a
region named by its path, whose `body` gives its lines, which its head
counts, with the head of each hunk after the first as a quiet line of the
kind `hunk`, which it does not count, the read's wait, with the host's
content in the counts' place and in
one line, a quiet `note` in place of the lines, or a `failure` alert with the
host's action and details; `AgentNote`, a quiet line; `AgentFailure`, a
failed turn as an alert with the host's action and details; and
`AgentStartSteps`, the start of a view sandbox on the stage's card: its title
over a `StepList`. `StepList` draws the steps of a start in their order, each
done, running or waiting, with the host's glyph of the state and the host's
word for it, which only assistive technology reads, and marks the step that
runs as the current step. `AgentPictureView` draws the larger view of a
picture inside the host's dialog: the host's picture, named by its own text,
on the muted surface. Under the log, `AgentNotice` draws a notice of what stops the next
message, with its title, an optional line, the host's rows, actions and
details, under the log or, `plain`, in a host's frame; `AgentLine` a quiet
line over the composer with a glyph, its words, an optional control and the
`warning` tone, and a line under another joins it; `AgentAside` a quiet
line in the composer's place or above it; and `AgentRefusal` the frame of a
refused send, at rest too, with the host's rows above the host's
write-failure fragment and its control, in one column whose fragment the
host lays out, under the log or, `plain`, in a host's frame. `AgentComposer` draws the
composer's frame around the host's attachments over the field, attach clip,
model menu and end controls, and the host's drop
zone over all of them while the reader drags files over the composer: under
the log in the `panel` frame, as the `box` alone inside a host's frame, or
`plain` in a dialog's body. Its words are the host's, so a dialog that writes
a first message reuses it. `AgentComposerAttachments` draws the chips of the
message's attachments, a list named by `label`: each chip gives the file's
thumbnail or kind glyph, its name and its size, a ring that reads the share
of an upload as a progress bar while the upload runs, and after a failure the
cause in place of the size, with its own Try again where the host names one,
and every chip ends with its own Remove; each press reports the chip's key
through `onRetry` or `onRemove`. `AgentDropZone` draws the drop zone's glyph
and words. Both lists take a host's `lead` chip before the files,
such as `AgentContextChip`, the chip of the message's context: the host's
glyph of what it names, the name, its place, and Remove in the composer.
`AgentModelFace` draws the model, its effort and a chevron inside the host's
menu control.

`CanvasSelection` draws the selection on a frame: a signal outline with
square handles and a size tag below its middle. A selected instance or
element has eight handles, a tag above its top-left corner that names it,
and the redline of its left padding, which hides while the padding is too
narrow on screen to read. An instance's tag names its component, and an
element's tag gives its tag and first class, such as `a.firna-view`, after
the element glyph. A selected frame has a handle at each corner. With
`people`, it draws the selection of other readers instead: an outline in each
person's colour, the first 3px outside the box and each further one 3px
further out, and one tag at the top right that lists every name, with no
handle, size tag or redline, so the reader's own selection hides none of them.
`CanvasHoverOutline` draws what a click at the pointer would select, an element
or an instance: a 1px outline at its box with its name in a soft tag, and no
handles, size tag, or redline. It lets the pointer through to the frame, and
assistive technology skips it, because it follows the pointer. It gives its
element to `ref`, and `canvasHoverMarkAreas` gives the areas that its ring and
its name tag paint, for a host that keeps them clear of a highlight's scrim.
`CanvasFrame` holds the selection as its `marks`, over its document and outside its
clip. With `selected`, the frame's label reads in the signal colour, and with
`onSelect`, its name is a button. `CanvasSelection` gives its element to `ref`,
and `canvasSelectionBoxes` gives the boxes of its outline, handles, tags, and
redline that show, for a host that places the selection in view.
`canvasSelectionNameTag` gives the box of its name tag, and
`canvasSelectionMarkAreas` the areas that its marks paint, the ring of its
outline and each handle and tag, for a host that keeps them clear of a layer
over the frame, such as a highlight's scrim. `CanvasFrame` gives
its label to `labelRef`, and `EntryBar` its bar to `ref`. `SelectionPill` draws the compact layout's
pill above the dock, which names the selection and opens the panel's sheet:
an instance's component, first prop, and padding, or with `kind="element"`
an element's name, `in` and its holding component or the entry, and its
padding, such as `a.firna-view in Action padding 10`.

`CanvasStage` draws the canvas of the wide layout: a full-bleed dot grid that
holds one section, with the zoom pill at the bottom centre of its stage. The
canvas keeps its view, the zoom and the position of the section, itself, so a
pan or a zoom renders the canvas alone and not the host's tree. The host
reaches the view through the `CanvasStageHandle` that `ref` receives: `fit`,
`zoomIn`, `zoomOut`, `zoomTo`, `zoomAt`, `zoomBy`, `zoomToBox`, `panBy`,
`holdHand`, `releaseHand`, and `run`, which runs a zoom command supplied by
the host. `zoomToBox` takes a box of the page, such as the drawn selection,
and zooms so that it fills the stage less Fit's margins, centred, at any zoom
from 8% to 400%. `holdHand` starts the hand while the pointer is over a
canvas that holds a section, and says whether it did: a layer with the grab
cursor then covers the section, its frames included, so a drag pans the
canvas also over a frame, and a press selects nothing, until `releaseHand`.
The host holds it while the reader holds Space. `releaseHand` also ends a
press that started on the hand, moved or not, so it moves nothing more while
its button stays down. `zoomAt` multiplies
the zoom by a factor about a point of the page, which keeps its place, for a
wheel or a pinch that a frame's document forwards. `zoomBy` multiplies it about
the stage's centre, for a wheel or a pinch over the host's chrome, and
`bindGestureScale` reads Safari's pinch on that chrome. `panBy` moves the
section by a distance as the reader, as a drag does, such as for the plain
wheel that a frame forwards; a third argument, `"host"`, moves it as the host
instead, such as to show a selection above a sheet. A `CanvasView` says with
`placedBy` who placed it: `"fit"` for Fit, `"reader"` for a pan or a zoom of
the reader, and `"host"` where the host's move ended the fit. A host's move of
the reader's view keeps
it the reader's, and a reader's move of the host's view makes it the
reader's. The host listens for the keys where
they belong, such as on a whole document or on one root, and a later control,
such as a dock's Fit, uses the same handle. `wheelZoom` gives the zoom after a
wheel distance, at the canvas's own rate, and `wheelPixels` counts a wheel's
lines and pages in pixels as the canvas's own wheel does, for a host that
zooms or pans the canvas from input that it receives elsewhere. The host passes the
section as
`section`, a `CanvasSection` without its reading size, and names it with
`fitKey`: a new name fits the canvas again, a view that Fit placed refits
when its stage or the section's lengths change, and a view that the reader
or the host moved stays, and `onViewChange` hears of each pan,
zoom, and Fit with the section's tracks, after the stage is measured.
`onViewCommit` also gives the measured stage and the reader move revision.
A `panBy` with `"host"` is not a reader move, so it leaves that revision as it is.
`applyHostView` computes a move from the frames and view that the canvas
currently shows. Pass the revision last reported to the host to give a reader
move priority until its report. A host can pass `fitFilter` to count a refit
from its reader's filter as a reader move.

With `fixed`, the canvas holds its section where Fit places it, such as one
document to read. A fixed document stays at 100%: on a small stage its margins
and its padding shrink before its frame does, as `fixed-layout.ts` gives. The
canvas draws no zoom pill and gives the section the pill's room.
No drag, pinch, zoom wheel, or handle command moves it, and it asks for no
`keptView`. `onScroll` hears of each vertical wheel distance over the canvas in
CSS pixels, so that the host scrolls the document.
When the host passes `onKeys`, the Keyboard shortcuts button stands alone at
the bottom centre of a fixed canvas.

A host that keeps the reader's view across sections gives `keptView`: as a section
opens, the canvas asks it for a `CanvasKeptView`, a view and its section's
tracks, and keeps that view when the tracks are the same and the reader
moved it, so a host's own move does not carry to the next section. The stage is the canvas less `--mbk-canvas-inset-top`,
`--mbk-canvas-inset-end`, `--mbk-canvas-inset-bottom`, and
`--mbk-canvas-inset-start`, each 0 until a layout sets it, and less the zoom
pill's room. The canvas measures an invisible box of that size, so a change
of an inset refits like a resize. The canvas takes the drags, wheels, and
pinches around the frames, Safari's `gesturestart`, `gesturechange` and
`gestureend` included, and cancels the page's own zoom for each gesture; a
frame's document keeps its own. Over a `held` frame's box, the wheel pans and
a pinch zooms the canvas, and a press, a drag, or a swipe that starts there
moves nothing. While the wheel or a pinch moves the canvas, through its own
listener or a reader's `panBy`, `zoomAt` or `zoomBy`, the canvas marks itself
`data-canvas-wheeling`, and the documents of the frames whose `wheelPans` is
true take no pointer input, so the next swipe over one of them starts on the
canvas. The mark goes at the first move of the pointer with no button down,
or at the release of a press; a press on such a frame's box while it shows
moves nothing. Below the layout breakpoint the canvas has no
zoom pill and no pill room, and a section with `compact` draws no box and no
head, leaves only its frames' labels' room, and Fit stands it at the stage's
top. `onEmptyClick` hears of each click on the empty canvas, away from the
frames and the controls, whose press also started there and that no drag
made. A click with no press, such as one that a script sends, also counts. While the zoom is below
`CANVAS_TAG_ZOOM`, 60%, the canvas hides the fixed-size tags on its frames,
such as a highlight's labels and the selection's tags, and the marks that they
name stay. `canvasTagsShown` gives the same rule for a frame's scale. A host's
`overlay` draws over the section in the stage's box, under the zoom pill, and
takes no press, such as the pointers of other readers. While the host's
`loading` is true, because a shown frame of the section is late, the canvas
holds one status for assistive technology, `Loading preview…`, out of sight.
The status stays in the page with no text while nothing is late, so that each
change of its text is announced.

The parts of presence draw the other readers that a host passes, each with a
name, a kind, `person` or `agent`, and the index of one of the eight people
colours, which each part reads from the theme's `--cv-people-*` roles.
`PersonAvatar` draws a person's initials, from `personInitials`, on a
circle of their colour. `CanvasCursors` stands each pointer's tip on its point
of the stage, and puts a tag on the left of its arrow where the tag would pass
the stage's right edge, so a floating panel does not cut it; `CanvasCursor`
draws one pointer, whose agent tag ends with the Agent badge. A host places
the other three in the viewer's bar slots. `AvatarStack` draws the people
in the order in which they arrived: three avatars at most and the count of
the rest on a full bar, or one control on a compact bar. A person's avatar
opens `AvatarMenu`, their identity and place with Go to and Follow, and the
count opens `PeopleMenu`, whose rows open a person's menu; each opens as a
popover under its control. The first action takes focus when the popover
opens. The named identity popover takes focus when it has no actions.
Escape and Tab close the popover. In a list, a long place moves beneath the
name and wraps to fit the popover. An open list follows the people behind
its control. When the overflow control disappears, focus in the control or
its menu moves to the last visible avatar or to the compact control.

A compact host can use `onSheet` to open its own sheet. Pass `sheetOpen` to
reflect the sheet's state on the compact control. Draw the sheet's list from
the current `people`.

The person whom the reader follows carries a ring in their colour. While the
host's channel reconnects, the people wait, disabled and faded after the retry
glyph. `FollowBar` draws whom the reader follows with Stop, as the full bar's
chip or the compact bar's control.

`FloatingPanel` draws a panel that floats over the canvas at its `side`, the
catalogue at the left or the right panel at the right, and below the layout
breakpoint is a bottom sheet: it shows only while its `sheet` is open, at its
compact or expanded height, with a grabber, the size toggle that a press or a
drag switches, and a close control, which `noun` names, such as `Close
catalogue`. A `label` makes the panel a region, and `scroll` makes its body
scroll its content. A `head`, such as the right panel's tabs, stands above
the body and stays while the body scrolls. With `resize`, the right panel
draws a separator on its left edge with the drag, the keys, and the double
click of the catalogue's separator, and the host states the width as
`--mbk-resized-panel-width`. The sheet draws no separator. The separator names the
panel, whose `id` the host can give, through `aria-controls`, and bounds
that leave no range draw it as the picture of its grip. A panel at the left edge
ignores `resize`, because the catalogue draws its own separator. A drag
keeps a width only when it changed the width, and a separator that unmounts
or turns static during a drag ends it.
`compactSheetTop` gives where a sheet's top
stands at its compact height, also while it is expanded or on its way
between its heights, so a host can place the canvas above it.
`compactSheetTopIn` gives the same place from the area that the sheet covers,
also while the sheet is closed. `CanvasDock` draws the compact
layout's dock, a group named `Canvas controls` with Catalogue, the right
panel's current tab, and Fit, each from its callback, and gives Catalogue and
the tab to the host's refs. The tab is Browse with an open eye, Inspect, or a
host's own tab, which the dock names by the host's `icon` and
`label`. `EntryBar` draws the compact layout's entry bar: the title tag, the
`Component` kind tag, the status slot, the host's `slot` in the `statusEnd`
container of `HostSlot`, which it gives to `slotRef` and draws only for
content, an optional `quietLabel`, such as
"Showing previous version", and the frame picker, a native select named
`Frame` of the `picker`'s frames. The dock and the entry bar show below the
layout breakpoint only. A host tab's label that is too long for the dock ends
in an ellipsis there.

`CanvasSection` draws the section: the box of a screen, a document or a use
case, or the dashed outline of a component's variant set, its head with the
title tag, the `Component` kind tag, the path chip that reports `onCopyPath`,
the status slot, the host's `slot` in the `statusEnd` container, as the entry
bar draws it, and an optional `quietLabel`, such as "Showing previous
version", and its frames in a grid. Each frame takes its cell from its `column`
and `row`. A `hidden` frame stays mounted, with its document, but takes no
room in the grid or in Fit. `section-layout.ts` holds the padding, the gaps,
and the reading size, which the section draws and Fit reads, so the two
agree. A use case's section leaves more room at its top, for each step's
description. `groups` holds columns together, such as the views of one step:
the columns of a group stand closer together than the groups, and each group's
`head`, such as a `CanvasStepHead` with the step's number, link and
description, stands above the labels of its frames. `CanvasFrame`
draws one bare frame at its nominal `width` and `height` times the canvas's
zoom, `--mbk-canvas-zoom`, with its label and size tag, and holds its
document at the nominal size, scaled. A nominal size can hold a fraction of a
pixel, as a component's measured document does: the size tag reads whole
pixels, rounded, and the document's box rounds the size up, so the document
fits without a scrollbar and the frame clips the fraction. A frame too narrow
for its label and its size tag drops the tag. A reading frame has no tag and takes the reading size
that its section gives. A use case's step frame takes the step's number as
`step`, which leads the label in a dark tag that reads `Step 1`, a `link`,
which makes its name a link with a chevron and an accessible name of the
host's, and a `description`, which reads muted below the label. Its label
keeps room around the link for the focus glow. `lightOnly` adds `Light only`
after the name. `under` names the head that the frame stands under, such as
`Step 1 Welcome`, for assistive technology alone. `focusVisible` draws the focus glow on the frame's box while
the host reports keyboard focus inside the frame's document. `held` marks a
frame whose page takes no input, such as while the host waits for its
document to apply a state; the host keeps the document itself from input,
such as with `PreviewIframe`'s `inert`. `place` replaces the document with what stands in the frame's
place: the place keeps the frame's size and label, draws a dashed outline and
no surface, ring, shadow or size tag, and holds its content unscaled.
`CanvasMissingView` puts the note of `PreviewNotCaptured` there for a view
that was never captured, and hides its second sentence while the host says
that a frame of the other viewport shows. `CanvasState` draws the canvas
without a section, so without the pill, and holds a state, such as an
`EmptyState`, in a card in the middle of the stage. `CanvasPreviousVersion`
is the host of a removed entry's previous version, which carries
`data-mokly-preview` and announces each state. `CanvasZoomPill` draws the
pill, a group named Zoom, from the zoom and its callbacks. Its zoom level is
a button named `Zoom to 100%` that names the current zoom, and a click zooms
to 100%. `KeysButton` draws the Keyboard shortcuts button of the
[key sheet contract](../../docs/protocol/mokly-shell-key-sheet.md): beside
the zoom pill in the pill's surface, and at the end of the dock on a device
whose primary pointer is fine. `KeySheet` draws the key sheet, a modal
dialog that lists the host's groups of keys and then its extra groups, such
as a host's own keys, with the Single-key shortcuts switch. With `onClose` it
opens as a modal dialog and returns focus when it closes; without it, it is
the static depiction, whose native switch still dims the single-character
keys. `KeyCap` draws one key name as caps, with the drawn ⌘ ⌃ ⇧ glyphs on
Apple's platforms and the words Ctrl and Shift elsewhere, and
`actingKeys` selects the names that act under the state of the single-key
switch, and `ariaKeyShortcuts` gives those names in the form of
`aria-keyshortcuts`, with the plus key as `Plus`. `useKeyTooltip` gives a
control, from its part's `KeyHints`, its key tooltip, which shows the
control's name and its first key that acts in the top layer on the hover of
a mouse or a pen and on keyboard focus, and its `aria-keyshortcuts`. The
pointer can move onto the tooltip, at most one shows in a document, and
Escape hides it wherever focus is without taking the key. `hideKeyTooltips`
hides the shown tooltip of a document, for an Escape that the document does
not hear, such as one that a frame forwards. A part with keys takes them as
`KeyHints`, a prop that maps each of its controls to its key names, with the
platform and the switch's state, so no part reads a context. Each
`PanelTabItem` can give its own `keyNames` for its tooltip and
`aria-keyshortcuts`.
`CanvasIcon` draws the canvas glyphs on the
Canvas design's 16-unit grid. The canvas parts mix their rings, fills, and
shadows from the Canvas roles through `light-dark()`, so they follow the
colour scheme that the shell root states for its appearance.

`FrameUnavailable` and `FrameFailure` draw the lines of a preview that is
unavailable or that failed to load, which `CanvasFrame` holds in its note.
The failed line shows Try again when the host passes `retry`: a callback, or
an address in a static depiction. `PreviewIframe` is the `<iframe>` element
itself, sandboxed without scripts unless the host passes the `sandbox` of a
frame on a separate origin. The host passes the frame's `ref`,
its `src` or `srcDoc`, its `key`, and its data attributes in their order, and
it loads and reads the frame's document; no component reads it. With
`inert`, no press, click, hover, key, wheel, swipe, or move of focus by the
reader reaches the document, and the pointer's input over the frame reaches
what lies under it. With `picture`, the element only shows the page that it
already holds, as the picture of an earlier page over the element that loads
the new one: the `.mbk-frag-picture` layer lies over its sibling at the same
place, and the element is inert, hidden from assistive technology, out of the
tab order, and has no `title`, `ref` or data attributes. The host keeps the
element's `key`, `src` and `sandbox`, so the element neither moves nor loads
again. With `standby`, the element loads the page of the next screen under
the live page: the `.mbk-frag-standby` layer lies under its sibling at the
same place and size, so the browser paints it. `FrameBox` of
`CanvasFrame` reads the `standby` prop of its children. While it holds a
standby, the `.mbk-canvas-frame-cover` surface in the frame's scheme lies
over the standby and under the page and its picture, so the standby never
shows, also in a frame with no page. A standby is not the frame's document,
so a frame that holds only a standby shows its unavailable note. The standby
is inert, hidden from assistive technology, out of the tab order, and has no
`title` or data attributes, but it keeps its `ref`, so the host mounts its
page. At the switch the host renders the same element, with the same `key`,
without `standby`, so it becomes the frame's element with no new load.

`StageFailure` and `PreviewNotCaptured` draw the states of a preview that has
not arrived. `EmptyState` draws the quiet state of a
stage, and `HomeState`, `MissingRouteState`, `RemovedState`, and
`RemovedVariantState` the shell's own. `ComparisonPanes` draws the grid of a
comparison's panes, and `ComparisonFailure` the failure of a comparison that
could not load, with Try again and its details. `ComparisonPane` and
`ComparisonLayer` draw one version, and `ComparisonViewport` and
`ComparisonSurface` pass their elements to the host's scroll controller
through refs. The host supplies the wording of its copy modules, such as the
unavailable previous version and the comparison's state labels.

A state that a host focuses after Try again takes a ref: `focusRef` on
`EmptyState`, `PropsStatus`, `UsageStatus`, `UsageList`,
`InspectHead`, and the loading `RootState`, and `contentRef` on `InspectHead`.
Each element then takes `tabindex="-1"`, so that a script can focus it and Tab
skips it.

`ShellLayout` draws the standalone shell's root, which states its appearance
and its preview scheme: the skip link, the top bar, and the body with the
navigation and the `MainRegion`, and the `RouteStatus` that announces each
navigation. `EmbeddedLayout` draws an embedded root with
the same parts and its host's slots. With `catalogueSheet` both roots draw
the Canvas layout: the main region is the canvas, the catalogue, or an
embedded root's rail host with its slots, floats over it in a
`FloatingPanel`, the `dock` floats at the canvas's bottom, and
`navigationWidth` sets the catalogue's width that the canvas's start inset
follows. The main region is the containing block of a view's right panel and
entry bar. The canvas's end inset follows the right panel's width. The
standalone root's `panelWidth` and the embedded root's `resizedPanelWidth`
give the panel the width from the resize control, which every tab of the
panel shares. Without it, the right panel starts at 312px, or 284px below
the step.
Without `catalogueSheet` the navigation stands in a column. `HomeState` and
`MissingRouteState` with
`canvas` stand in a card on the canvas. Its `topBar` function receives the
containers of the three top-bar slots, which the bar places in its columns.
It places each slot's content
without reading it, keeps the host's stage overlay over the shown preview,
and takes the host's `MarkerLayer` and label layer. The shown preview is a
workspace's preview, or the routed canvas that holds a use case's section or
a document's reading frame. `WorkspaceLayout` lays out
a workspace's preview on the canvas with its `entryBar` and the right `panel`
that holds its tabs, Browse, Inspect, and a host's own tabs.
`RootState` takes a root's place while its catalogue loads, cannot be loaded, or needs a
compatible viewer, or when the requested view is unavailable, as the
`EmptyState` of the standalone root or of an embedded root, with the root class
and the root's appearance. `LabelLayer` and
`HighlightLabel` draw the labels of highlighted instances. A label is a button
over the preview, and `interactive={false}` draws a label that only draws and
lets the pointer through to the preview under it. `pointerEvents="auto"` makes
such a label take the pointer.
`LabelLayer` gives its layer to `ref`, and `labelLayerBoxes` gives the boxes of
its labels that show, each with its `instanceKey` and its `labelKey`, for a
host that places the labeled instances in view or measures its labels. Every
kind of label carries both keys. `LabelLayer` marks the depth that its labels
show with `depth`, which `labelLayerDepth` reads.
`HighlightMask`
draws the dimmed layer with a cutout and an outline for each box, in the
colours of the `--mbk-highlight-scrim` and `--mbk-highlight-edge` roles. It
leaves each area of `clear` clear of the scrim without an outline, such as
the marks of a selection or of a hover outline over the preview.
The masks, the label layers and an embedded root's marker layer lie over the
canvas and under its floating chrome: the zoom pill, the entry bar, the
dock, the floating panels and the top bar cover them, as they cover the
frames.

Both roots mark the state that the stylesheets select on the root. `resizing`
names the separator that the reader drags, so the whole shell keeps the
drag's cursor.

The package gives a host each element that the host measures, focuses, or
scrolls through a ref. `WorkspaceLayout` gives its preview pane to
`previewRef`. `MainRegion` gives its element to `ref`.
`CatalogueNavigation` gives its Collapse all button to `collapseAllRef` so
the host can focus it. `ShellLayout` and `EmbeddedLayout` give the outer
catalogue panel to `catalogueRef`.
`CanvasStage` gives its canvas, which clips its frames, to `canvasRef`, and
its stage's invisible box, the canvas between the floating panels and above
the zoom pill, to `stageRef`. `TagPicker` gives its button and its picker to
`toggleRef` and `pickerRef`, and `FramesFilter` its Highlight components
switch to `highlightRef`. `InspectSelection` gives its section to `sectionRef`, which
the host scrolls into view. `CatalogueNavigation` gives the current page's row
to `currentRowRef`, and each section and folder summary, by its disclosure
key, to `summaryRef`. `EmbeddedLayout` names each host slot's container
through `slotRef`.

In a static mockup, `PropFieldFrame` frames a native control that the mockup
draws itself in the field's label column, Set check box, Not set line, help,
error, and Undo, which is a link with an `undoHref`. An optional field draws both its control and its Not set line under
`data-native-supply`, and the package stylesheet shows the one that matches
the Set check box. `TextButton` with an `href` is a link with the button's
look, and the controls panel takes `resetHref`, `retryHref`, and `startHref`,
which draw Reset while the props differ, the alert's action, and a failed
start's action as links. `PropsStatus` and
`UsageStatus` take `retryHref`, which draws Try again of a failed load as a
link.

A static mockup sets `interactive={false}` on `EmptyState`, which draws an
action without an `href` as a picture of itself.

A static mockup gives `ExternalLink` no `address`, because a design link opens
a design entry. The link is then an anchor without an address, with the same
words, glyph, and label: a picture of itself that opens nothing and adds no
keyboard stop.

A static mockup cannot measure its preview, so it gives `HighlightMask` its
width, its height, and its boxes as SVG lengths, such as `100%` or
`calc(100% - 48px)`, which the drawing resolves against its area, and it gives
`HighlightLabel` its place as CSS lengths. `HighlightLabel` with an `href` is a
link with the label's look, which `current` marks as the current page, and
`interactive={false}` draws a label without an address as a picture of itself
that keeps the arrow.

A static mockup sets `interactive={false}` on `LayersTree`, which draws the
rows as a list in place of the tree widget: a row with an `href` is a link,
which `current` marks as the current page, and a row without one is a
picture of itself. `hovered` draws a row's hover fill, a marked row opens in
view in the region where the browser supports `scroll-initial-target`, and
the separator is a picture of its grip.

A static mockup cannot measure its canvas either, so it gives `CanvasStage`
its `view`: the zoom and the canvas position of the section's top left, which
the canvas draws in place of its own view. `fitView` gives the view that Fit
shows for a section's lengths, which `sectionExtent` gives, on a stage that
the mockup knows. On `CanvasStage` and `CanvasZoomPill`,
`interactive={false}` draws Zoom out, Zoom in, and Fit as pictures of
themselves. On `CanvasDock` it draws Catalogue, the tab, and Fit as pictures,
on `FloatingPanel` the sheet's grabber and close control, and on `ShellLayout`
and `EmbeddedLayout` the grabber and the close control of the catalogue's
sheet. Each picture is
named by what it would do and takes neither the pointer nor the hover look.
On `PanelTabs`, `interactive={false}` draws a group named `Panel` whose tabs
are pictures of themselves. The selected tab's picture is marked as the
current one and keeps the tab's id, so the body that it shows keeps its name.

A static mockup gives each tab of `AgentSessionTabs` an `href`, which draws
the tab as a link, the current tab as the current page, and sets
`interactive={false}`, which draws a tab without an address as a picture of
itself. The folds of `AgentWork` and `AgentThread` are native disclosures,
which open without a script, and the chips of `AgentTurnFoot` stay toggle
buttons that report their pressed state, because a link reports none. A
static mockup gives the picture chips of `AgentPromptAttachments` an `href`,
which draws each one as a link to its larger view, and passes no callback to
`AgentComposerAttachments`, whose Try again and Remove stay buttons. The
other Agent tab parts act only through the host's slots.

## Development

From the repository root, `npm run build` builds this package before the
viewer. `npm run typecheck` includes it. Tests live under `tests/` and run with
`npm test -- packages/ui/tests/<file>`. A test that mounts a component imports
`tests/dom.ts` first, which registers a happy-dom window for Testing Library.
Compare DOM nodes with the helpers of `tests/dom-assertions.ts`, not with
`assert.equal`: a failed comparison formats a happy-dom node, which runs out
of memory. File names are kebab-case, such as `top-bar.tsx` exporting
`TopBar`. A lint
checks the rule only for the JavaScript and TypeScript files under `src/` and
`tests/` and for the directories that hold them. A component imports only
`react`, `react-dom`, and the other components of this package by relative path;
a lint holds that rule too.

The design library and the design artboards of the
[design mockups](../../docs/design/README.md) import each package component
that they show, with its stylesheets, from `src/` by repository path, not from
`dist`: the base side of a Changes comparison renders from Git, which holds no
build output. A change here therefore also changes their design mockups, so
run the mockup check of [`AGENTS.md`](../../AGENTS.md) after it. The Canvas
design family there imports the palette module by repository path too, and
`@mokly-cloud/tokens` imports `@mokly/ui/palette` for the Canvas drawings of
the cloud mockups under `docs/mockups`. After a change of a palette value,
also run the check that the [mockups README](../../docs/mockups/README.md)
gives.

Two stylesheets are generated from the Canvas palette and committed: this
package's `src/theme/theme.css`, and the repository's
`crates/mokly-html/src/document_palette.css`, the colours and fonts of the
Markdown documents. Each starts with a header that names its source. Do not
edit either file. Change the palette module, or the role table in
`scripts/palette-roles.mjs` for a role without a Canvas source, then run
`npm run palette:generate` from the repository root and commit both files. The generator computes each mix in sRGB, as `color-mix()` does, and
formats each file with Prettier, so the bytes pass `npm run format:check`.
`npm run palette:check` writes nothing; it names each file that differs from
the module or is missing, and exits 1. The repository suite runs it. The
generator is not part of `npm run build`.

A component lives in `src/<name>/`: `<name>.tsx`, and `<name>.css` when it has
styles. Its subpath in the `exports` map is `./<name>`, with `types` and
`import` targets in `dist/<name>/`. The build copies
`<name>.css` beside the JavaScript. The palette module keeps the same layout
without a stylesheet: `src/palette/palette.ts` under the `./palette` subpath.
Each stylesheet keeps its rules outside every cascade layer, so neither an
element reset nor a host layer overrides a component rule, and a host rule
competes with them by specificity and order; a test holds the rule.

A component's own rules name its `mbk-` classes, so they match only its
elements. A rule whose selector names only generic class names, such as
`.mb-pane` or `.mb-viewport`, adds `:where(.mbk-reset)` to its subject: the
rule then weighs the same and still never matches a host element that carries
the same class name. Give each new element the reset class, last in its class
list, and give no rule a selector of the page or of a bare element; the
viewer's styles test holds both stylesheets to that.

Keyboard focus draws the focus glow that the
[shell design](../../docs/protocol/mokly-shell-design.md#focus) requires. The
reset class declares its two shadows: `--mbk-focus-glow` outside the box and
`--mbk-focus-glow-inset` inside it, both in the shell accent at 75%. Its
baseline rule gives each focusable element the outer glow in place of the
browser's outline, and a 2px `Highlight` outline in forced colours. The rule
weighs one pseudo-class, so a component's own focus rule wins. Write such a
rule for a control that draws a shadow of its own, and repeat that shadow
after the glow, as the shown option of the All/Changes filter does. Write one
for a control in a container that clips or scrolls, which draws the inset
glow, as a catalogue row does on its pill. Write one for a drawn control
under a transparent native control, which shows the glow with `:has()` and
adds its own forced-colours outline. The baseline rule leaves a search input
to its field, so the catalogue's search field draws its input's glow the same
way. A focus rule sets only the shadow, so the baseline keeps the
forced-colours outline. That outline stands outside the control, so a control
in a container that clips also sets `outline-offset: -2px` in forced colours,
as a tab of the right panel's strip does. `palette.test.ts` holds the glow at
3:1 on each surface in both appearances.

Shell widths use `px` or `em`, not `rem`, unless a protocol contract requires
`rem`. A `rem` length follows the root font size of the page. A host page that
embeds the viewer sets that size, so a `rem` width can change from host to
host. An `em` width follows the element's own font size instead. The
[responsive behaviour](../../docs/protocol/mokly-shell-device-chrome.md#responsive-behavior)
requires the two `rem` queries, the layout breakpoint at `56.25rem` and the
panel step at `73.75rem`, and the viewer's styles test holds the package to
them. The drawer of a navigation column without a floating panel keeps
`max-width: 20rem`, the one `rem` width, for a static depiction of the
earlier layout; the
[compact layout](../../docs/protocol/mokly-shell-device-chrome.md#compact-layout)
replaces that drawer with sheets.

`src/styles.css` sets the order of `styles.css`. It lists the component
stylesheets with one `@import` each, in cascade order: the theme and the reset
class, the shared controls, the components, then the layout and its
responsive rules. The build
concatenates the stylesheets in that order. A component stylesheet that the
list omits joins the end in name order, with a build warning. Add each new
stylesheet to the list at its place in the cascade. A later rule of equal
specificity overrides an earlier one, as the narrow-width layout rules
override the desktop layout rules.

### Key Code

- [`src/theme/theme.css`](./src/theme/theme.css) — generated: the Canvas
  roles, the tokens, and the Light and Dark palette on the root class and the
  stub's document class, Auto through the system appearance, and the stub
  page's own rules
- [`scripts/palette-generate.mjs`](./scripts/palette-generate.mjs) — the
  command behind `npm run palette:generate` and `npm run palette:check`:
  `generatePaletteStylesheets` writes each generated stylesheet that differs,
  or reports it in a check
- [`scripts/palette-styles.mjs`](./scripts/palette-styles.mjs) —
  `themeStylesheet` and `documentPaletteStylesheet`, the renderers from a
  palette to CSS text, and `paletteStylesheets`, the generated files by path
- [`scripts/palette-roles.mjs`](./scripts/palette-roles.mjs) and
  [`scripts/palette-sources.mjs`](./scripts/palette-sources.mjs) — the source
  of each generated role, with the fixed values of the roles without a Canvas
  source, and the sRGB mixes, tints, and shadows that the sources compute
- [`src/reset/reset.css`](./src/reset/reset.css) — the reset class: border-box
  sizing, the reader's reduced motion, the link and text block resets, and
  the focus glow with its baseline focus rule and forced-colours outline
- [`src/plain-list/plain-list.tsx`](./src/plain-list/plain-list.tsx) —
  `PlainList`: a list without markers and without an indent, which keeps its
  list role in every browser; each list gives the class of its own layout
- [`src/palette/palette.ts`](./src/palette/palette.ts) — `palettes`, the named
  palettes, with the `PaletteColors`, `PaletteFonts`, and `Palette` types;
  `canvas` is the only palette and the source of the generated stylesheets
- [`src/icons/icons.tsx`](./src/icons/icons.tsx) — the shell glyphs and the
  workspace control icons, with `IconSvg` as their frame; the icons entry
  also exports `BrandIcon` and `CanvasIcon`
- [`src/change-mark/change-mark.tsx`](./src/change-mark/change-mark.tsx) —
  `ChangeMark`, the dot and the screen reader wording that mark a view control
  whose other view changed
- [`src/appearance-selector/appearance-selector.tsx`](./src/appearance-selector/appearance-selector.tsx)
  — `AppearanceSelector`, the Auto, Light, and Dark control of the standalone
  shell
- [`src/top-bar/top-bar.tsx`](./src/top-bar/top-bar.tsx) — `TopBar` and
  `TopBarHost`: the three columns with the brand, the end control, and an
  embedded root's top-bar slots
- [`src/top-bar/top-bar-links.tsx`](./src/top-bar/top-bar-links.tsx) — the
  brand, as a control, a link, or a picture
- [`src/top-bar/brand-icon.tsx`](./src/top-bar/brand-icon.tsx) — `BrandIcon`,
  the Mokly mark, whose parts the top bar's stylesheet colours
- [`src/catalogue-navigation/catalogue-navigation.tsx`](./src/catalogue-navigation/catalogue-navigation.tsx)
  — `CatalogueNavigation`: the column, the All and Changes filter, the status
  line, the foot of the comparison base, and the resize separator with its
  drag and keys
- [`src/catalogue-navigation/navigation-collapse.tsx`](./src/catalogue-navigation/navigation-collapse.tsx)
  — Collapse all, the icon control of the column's head, with its tooltip
- [`src/catalogue-navigation/navigation-search.tsx`](./src/catalogue-navigation/navigation-search.tsx)
  — the search of the catalogue: its toggle, the row of its field with the tag
  picker and Close search, and their focus
- [`src/catalogue-tree/catalogue-tree.tsx`](./src/catalogue-tree/catalogue-tree.tsx)
  — `CatalogueTree`: the sections, folders, and entry rows with their changed
  mark, drawn from the records of `tree-records.ts`
- [`src/tag-picker/tag-picker.tsx`](./src/tag-picker/tag-picker.tsx) —
  `TagPicker`: the tag button of the search field and its picker, with the
  roving focus of the chips, Escape, and the focus return
- [`src/tag-picker/tag-picker-toggle.tsx`](./src/tag-picker/tag-picker-toggle.tsx)
  — the picker's button, as a control, a link, or a picture of a static
  depiction
- [`src/tag-chip/tag-chip.tsx`](./src/tag-chip/tag-chip.tsx) — `TagChip`, the
  toggle chip of one tag; its stylesheet holds the rules of every chip
- [`src/icon-control/icon-control.tsx`](./src/icon-control/icon-control.tsx) —
  `IconButton`, the 34px icon control
- [`src/change-status/change-status.tsx`](./src/change-status/change-status.tsx)
  — `ChangeStatus`: the change status beside an entry's title
- [`src/metadata-row/metadata-row.tsx`](./src/metadata-row/metadata-row.tsx)
  — `MetadataRow` in its metadata and props presentations, and the code
  chips, paths, links, chip groups, and entry chips of a value
- [`src/external-link/external-link.tsx`](./src/external-link/external-link.tsx)
  — `ExternalLink`: a link that leaves the catalogue in a new tab, with its
  glyph and its new-tab label, or the picture of a static depiction, and
  `webAddress`, the check that makes the `WebAddress` that the link opens
- [`src/panel-tabs/panel-tabs.tsx`](./src/panel-tabs/panel-tabs.tsx) —
  `PanelTabs`, `PanelTabBody`, and `PanelHostTabBody`: the right panel's tab
  list with its keys, or the pictures of its tabs in a static depiction, the
  body of one tab, and the body of a host's tab with its host slot;
  `strip-tabs.tsx` draws the tab buttons, or the pictures; `tab-keys.ts` gives
  the tab that a key selects;
  `strip-scroll.ts` scrolls the strip to the selected tab and marks the edges
  that fade
- [`src/agent-tab/agent-tab.tsx`](./src/agent-tab/agent-tab.tsx) —
  `AgentTab` and `AgentTabState`: the Agent tab's column with its status,
  head, body and foot, and the state of a body without a log
- [`src/agent-session-tabs/agent-session-tabs.tsx`](./src/agent-session-tabs/agent-session-tabs.tsx)
  — `AgentSessionTabs`: the session tab row, as buttons, links, or the
  pictures of a static depiction
- [`src/agent-branch-line/agent-branch-line.tsx`](./src/agent-branch-line/agent-branch-line.tsx)
  — `AgentBranchLine`: the start branch, and the row of the commits and the
  end control, which keeps one height
- [`src/agent-log/agent-log.tsx`](./src/agent-log/agent-log.tsx) — `AgentLog`,
  `AgentPrompt`, `AgentNote`, `AgentWorking`, and `AgentFailure`: the log and
  its plain entries, with `AgentReply` of `agent-reply.tsx`, and
  `AgentPromptAttachments` and `AgentPictureView` of
  `agent-log-attachments.tsx`
- [`src/agent-work/agent-work.tsx`](./src/agent-work/agent-work.tsx) —
  `AgentWork`: a turn's tool calls, messages and child threads in one fold,
  with `AgentThread` of `agent-thread.tsx`, a subagent's read-only thread,
  the list of steps that both draw in `agent-steps.tsx`, and the toggle
  handler that both use in `fold-toggle.ts`
- [`src/agent-files/agent-files.tsx`](./src/agent-files/agent-files.tsx) —
  `AgentTurnFoot`: a finished turn's time and its file chips, with
  `AgentDiff` of `agent-diff.tsx`, one file's diff and what stands in place
  of its lines
- [`src/agent-start-steps/agent-start-steps.tsx`](./src/agent-start-steps/agent-start-steps.tsx)
  — `AgentStartSteps`: the start of a view sandbox and its steps
- [`src/step-list/step-list.tsx`](./src/step-list/step-list.tsx) — `StepList`:
  the steps of a start, which asks for a glyph and a word for each state
- [`src/agent-notices/agent-notices.tsx`](./src/agent-notices/agent-notices.tsx)
  — `AgentNotice`, `AgentLine`, `AgentAside`, and `AgentRefusal`: the
  notice, the quiet line over the composer, both in the panel's frame or in a
  host's own, the aside under the log, and the frame of a refused send around
  its control
- [`src/agent-composer/agent-composer.tsx`](./src/agent-composer/agent-composer.tsx)
  — `AgentComposer` and `AgentModelFace`: the composer's frame in its three
  frames and the model menu's face, with `AgentComposerAttachments` and
  `AgentDropZone` of `agent-composer-attachments.tsx`
- [`src/agent-context/agent-context.tsx`](./src/agent-context/agent-context.tsx)
  — `AgentContextChip`, the chip of a message's context in the composer and
  under a sent message
- [`src/agent-attachment/agent-attachment.tsx`](./src/agent-attachment/agent-attachment.tsx)
  — the internal face of every attachment chip: its tile, its upload ring,
  its name and its detail line
- [`src/agent-shared/agent-shared.tsx`](./src/agent-shared/agent-shared.tsx)
  — the internal glyph frame and hidden words of the Agent tab parts
- [`src/inspect-panel/inspect-panel.tsx`](./src/inspect-panel/inspect-panel.tsx)
  — `InspectPanel`, `InspectSection`, and `InspectFold`: the sections of the
  Browse tab and Inspect, and the folded sections with their counts
- [`src/inspect-panel/inspect-head.tsx`](./src/inspect-panel/inspect-head.tsx)
  — `InspectHead`, the title, tag, status, and description. The component in
  `inspect-head-description.tsx` shows the description or its load status,
  and the component in `inspect-description-text.tsx` folds a long
  description to three lines.
- [`src/inspect-panel/inspect-variants.tsx`](./src/inspect-panel/inspect-variants.tsx)
  — `InspectVariants`: the list of an entry's variants
- [`src/frames-filter/frames-filter.tsx`](./src/frames-filter/frames-filter.tsx)
  — `FramesFilter`: the toggles or the radio pairs of the frames, their
  change marks and key tooltips, and the Highlight components switch of
  `highlight-switch.tsx`
- [`src/inspect-selection/inspect-selection.tsx`](./src/inspect-selection/inspect-selection.tsx)
  — `InspectSelection`: the Selection section with its Detail and Props tabs
  for nothing, an instance, an element, or a frame, with the parts of
  `inspect-instance.tsx`, `inspect-element.tsx`, and `inspect-frame.tsx`, the
  shared chip, rows, and source line of `selection-parts.tsx`, and the box
  model of `box-model.tsx`
- [`src/icon-tabs/icon-tabs.tsx`](./src/icon-tabs/icon-tabs.tsx) — `IconTabs`:
  the internal tab list of glyphs on the Selection section's strip, or its
  links and pictures in a static depiction
- [`src/layers-tree/layers-tree.tsx`](./src/layers-tree/layers-tree.tsx) —
  `LayersTree` and `InspectSplit`: the head of `layers-head.tsx`, the rows of
  `layers-rows.tsx` as a tree widget with the keys of `layers-keys.ts` or as
  a static list, each row's indent, guides, and content in `layer-row.tsx`,
  the rule that keeps the marked row in view in `layers-keep.ts`, the scroll
  of a row into the region in `layers-scroll.ts`, the separator of
  `layers-separator.tsx`, the split of `inspect-split.tsx`, and the records
  of `layers-records.ts`
- [`src/held-reveal/held-reveal.ts`](./src/held-reveal/held-reveal.ts) —
  `useHeldReveal`: the one request to scroll a scroller, which waits until the
  scroller has a box
- [`src/element-details/element-details.ts`](./src/element-details/element-details.ts)
  — `ELEMENT_DETAILS_LINES`, the internal lines that the Layers head and the
  Selection section show while the listed frame's element details load or
  are unavailable
- [`src/canvas-selection/canvas-selection.tsx`](./src/canvas-selection/canvas-selection.tsx)
  — `CanvasSelection`: the outline, the handles, the name and size tags, and
  the padding redline of the selection on a frame, or the outlines and the
  tag of other readers' selection; `selection-readers.ts` holds
  `canvasSelectionBoxes`, `canvasSelectionNameTag`, and
  `canvasSelectionMarkAreas`, the functions that read the boxes of a drawn
  selection from the page, and `canvasHoverMarkAreas`, which reads a drawn
  hover outline; `canvas-hover-outline.tsx` holds
  `CanvasHoverOutline`, and `selection-box.ts` the box that both place
- [`src/person-avatar/person-avatar.tsx`](./src/person-avatar/person-avatar.tsx)
  — `PersonAvatar`, `personInitials`, and `personColorStyle`: another
  reader's avatar, initials, and colour
- [`src/canvas-cursor/canvas-cursor.tsx`](./src/canvas-cursor/canvas-cursor.tsx)
  — `CanvasCursor` and `CanvasCursors`: another reader's pointer, and the
  layer that places the pointers on the stage and flips their tags
- [`src/row-readers/row-readers.tsx`](./src/row-readers/row-readers.tsx) —
  `RowReaders`: the people who read the entry of a catalogue row
- [`src/avatar-stack/avatar-stack.tsx`](./src/avatar-stack/avatar-stack.tsx)
  — `AvatarStack`: the people in the bar with their menus, the followed
  ring, and the reconnect state; `stack-control.tsx` draws one control
- [`src/avatar-menu/avatar-menu.tsx`](./src/avatar-menu/avatar-menu.tsx) —
  `AvatarMenu` and `PeopleMenu`: a person's menu with Go to and Follow, and
  the list of people, with their keys
- [`src/follow-bar/follow-bar.tsx`](./src/follow-bar/follow-bar.tsx) —
  `FollowBar`: whom the reader follows, with Stop
- [`src/selection-pill/selection-pill.tsx`](./src/selection-pill/selection-pill.tsx)
  — `SelectionPill`: the compact layout's pill of the selected instance or
  element
- [`src/prop-field/prop-field.tsx`](./src/prop-field/prop-field.tsx) —
  `PropField` and `PropFields`: a field with its label, help, error, Undo, and
  optional supply, and the native control of each kind in `prop-input.tsx`;
  `PropFieldFrame` frames a static depiction's own control, and
  `ReadOnlyRows` lists the props without a control
- [`src/controls-panel/controls-panel.tsx`](./src/controls-panel/controls-panel.tsx)
  — `ControlsPanel` and `SavedPropsPanel`: the edit form with its alerts and
  focus targets, and the saved props
- [`src/edit-status/edit-status.tsx`](./src/edit-status/edit-status.tsx) —
  `EditStatus`, the status of a render of edited props over the preview
- [`src/props-panel/props-panel.tsx`](./src/props-panel/props-panel.tsx) —
  `PropsPanel`, `PropValues`, `PropSlots`, `PropsMessage`, and `PropsStatus`:
  the supplied props and slots, the line of an empty tab, and its loading and
  failed states
- [`src/usage-list/usage-list.tsx`](./src/usage-list/usage-list.tsx) —
  `UsageList` and `UsageStatus`: the Used by and affected consumers, each list
  with its count, its first five rows and Show all, and the section's loading,
  failed, and unchecked states
- [`src/count/count.ts`](./src/count/count.ts) — `count`, the internal count
  wording of the usage list and the Layers head, such as "1 instance" and
  "3 instances"
- [`src/data-attribute/data-attribute.ts`](./src/data-attribute/data-attribute.ts)
  — `DataAttribute`, the internal type of the data attribute through which a
  component marks an element
- [`src/comparison-evidence/comparison-evidence.tsx`](./src/comparison-evidence/comparison-evidence.tsx)
  — `ComparisonEvidence`: the comparison facts of the Changes section in the
  designs' order, with the outcome lines of the compared frames, a use case's
  changed steps, the saved variant's rows, and the files of
  `evidence-files.tsx`, which lists each file as a card and starts the card of
  a lone stylesheet open
- [`src/comparison-evidence/file-card.tsx`](./src/comparison-evidence/file-card.tsx)
  — `FileCard` and `StaticFileCard`: a file's card as a native disclosure,
  with the file's name over its folder, the count of its changed styles, and
  its outcomes, or as a static card with nothing to open
- [`src/comparison-evidence/wrap-parts.ts`](./src/comparison-evidence/wrap-parts.ts)
  — `pathParts` and `selectorParts`: the parts of a folder and of a selector,
  between which a line may break
- [`src/comparison-evidence/evidence-list.tsx`](./src/comparison-evidence/evidence-list.tsx)
  — `EvidenceList`: the files list, the excluded list and each selector
  list, each a `PlainList`
- [`src/changes-section/changes-section.tsx`](./src/changes-section/changes-section.tsx)
  — `ChangesSection`: the Changes section's parts in their order under its
  heading, with the `changesStart` host slot, and `ComparisonDetails`: the
  closed fold of the comparison details with its count of files
- [`src/change-stepper/change-stepper.tsx`](./src/change-stepper/change-stepper.tsx)
  — `ChangeStepper`: the pill on the canvas with `Change N of M`, then Previous
  change and Next change as links, disabled buttons at the ends, or pictures of
  a static depiction
- [`src/compare-modes/compare-modes.tsx`](./src/compare-modes/compare-modes.tsx)
  — `CompareModes`, `CompareMode`, and `COMPARE_MODES`: the row of icons of
  `mode-button.tsx`, each with its key tooltip, Scroll together and Refresh of
  `compare-sync.tsx`, with the private glyphs of `compare-icons.tsx`
- [`src/text-button/text-button.tsx`](./src/text-button/text-button.tsx) —
  `TextButton`, the text button of the right panel's sections
- [`src/canvas-stage/canvas-stage.tsx`](./src/canvas-stage/canvas-stage.tsx)
  — `CanvasStage` and `CanvasStageHandle`: the dot-grid canvas with its
  section and its zoom pill, the handle with Fit, the zoom steps and the
  hand, the zoom rule of the fixed-size tags, and the view that a static
  depiction gives
- [`src/canvas-stage/use-canvas-empty-click.ts`](./src/canvas-stage/use-canvas-empty-click.ts)
  — the click on the empty canvas whose press also started there, which
  `onEmptyClick` hears, and the test for a press on a control
- [`src/canvas-stage/use-canvas-hand.ts`](./src/canvas-stage/use-canvas-hand.ts)
  — the hand that a drag pans with over the frames, while the host holds it,
  whose end also ends the press of `canvas-gestures.ts` that started on it
- [`src/canvas-stage/use-canvas-view.ts`](./src/canvas-stage/use-canvas-view.ts)
  — Fit for the measured stage, and the view that the handle's commands move
- [`src/canvas-stage/canvas-view-handle.ts`](./src/canvas-stage/canvas-view-handle.ts)
  — the handle's commands of the view, the zooms about a point and to a box
  of the page included
- [`src/canvas-stage/canvas-view-command.ts`](./src/canvas-stage/canvas-view-command.ts)
  — the rules for applying reader, layout, and host moves in order
- [`src/canvas-stage/canvas-view.ts`](./src/canvas-stage/canvas-view.ts) —
  Fit, the zoom steps, a zoom about a point, and a pan, over the section's
  fixed and scaled lengths
- [`src/canvas-stage/canvas-view-box.ts`](./src/canvas-stage/canvas-view-box.ts)
  — the zoom to a box of the drawn section, such as the selection
- [`src/canvas-stage/canvas-gestures.ts`](./src/canvas-stage/canvas-gestures.ts)
  — the drag, the wheel, and the pinch of the canvas, and `wheelPixels`
- [`src/canvas-stage/canvas-gesture-pinch.ts`](./src/canvas-stage/canvas-gesture-pinch.ts)
  — Safari's pinch: `bindGestureScale`, which reads the zoom factor of the
  gesture events on any target, and the canvas's pinch about their point
- [`src/canvas-stage/canvas-fixed-input.ts`](./src/canvas-stage/canvas-fixed-input.ts)
  — the wheel of a `fixed` canvas, and the zoom gestures that it cancels
- [`src/canvas-section/canvas-section.tsx`](./src/canvas-section/canvas-section.tsx)
  — `CanvasSection`: the section box or the variant set's outline, its head
  with its quiet label, and its grid of frames
- [`src/canvas-section/section-layout.ts`](./src/canvas-section/section-layout.ts)
  — the section's padding and gaps by kind, the reading size, and
  `sectionExtent`, the lengths that Fit reads
- [`src/canvas-section/fixed-layout.ts`](./src/canvas-section/fixed-layout.ts)
  — the margins, the padding, the frame size and the place of a fixed document
- [`src/canvas-frame/canvas-frame.tsx`](./src/canvas-frame/canvas-frame.tsx) —
  `CanvasFrame`: a bare frame, its label and size tag, a step's description,
  its scaled document or the place that holds a note, what lies over the
  document at the frame's size, such as Swipe's divider, and its marks, such
  as the canvas selection, unclipped over the frame. `unsized` hides a frame
  whose size the host does not know yet, and keeps its document's layout, so
  the host can measure it. `dimmed` lays a veil of
  the canvas colour over the document, under the overlay and the marks, and
  keeps the label and the description clear; the veil takes no input.
  `late` draws a late frame: `kept` dims the earlier page that the frame
  still shows under the same veil, also while the frame is active, and
  `empty` draws no veil, also while another frame is active; both show a
  small `Loading…` note in the style of the error note, which assistive
  technology does not read. The host decides when a frame is late.
  `loading` marks a frame whose document is on its way, which then shows no
  unavailable note without a document. `wheelPans` marks a frame whose wheel pans the canvas, which the canvas's
  wheel shield reads. Its rules
  are in
  [`src/canvas-frame-dimmed/canvas-frame-dimmed.css`](./src/canvas-frame-dimmed/canvas-frame-dimmed.css)
- [`src/canvas-frame/frame-box.tsx`](./src/canvas-frame/frame-box.tsx) — the
  frame's box: its document, the veil, the overlay, and the line of a missing,
  failed, or late document
- [`src/canvas-frame/frame-label.tsx`](./src/canvas-frame/frame-label.tsx) —
  the frame's label: its glyph, the Before or Current tag of a frame of Side
  by side, a step's number, its name or the link that it is, `Light only`,
  and its size tag
- [`src/canvas-missing-view/canvas-missing-view.tsx`](./src/canvas-missing-view/canvas-missing-view.tsx)
  — `CanvasMissingView`: the note of a view never captured, in its frame's
  place
- [`src/canvas-state/canvas-state.tsx`](./src/canvas-state/canvas-state.tsx)
  — `CanvasState`: the canvas that holds a state in place of a section, in a
  card
- [`src/canvas-previous-version/canvas-previous-version.tsx`](./src/canvas-previous-version/canvas-previous-version.tsx)
  — `CanvasPreviousVersion`: the host of a removed entry's previous version on
  the canvas
- [`src/canvas-zoom-pill/canvas-zoom-pill.tsx`](./src/canvas-zoom-pill/canvas-zoom-pill.tsx)
  — `CanvasZoomPill`: Zoom out, the zoom level that zooms to 100%, Zoom in,
  and Fit, as buttons with their key tooltips or as the pictures of a static
  depiction
- [`src/keys-button/keys-button.tsx`](./src/keys-button/keys-button.tsx) —
  `KeysButton`: the Keyboard shortcuts button beside the zoom pill or at the
  end of the dock, as a button, a link or a picture
- [`src/key-sheet/key-sheet.tsx`](./src/key-sheet/key-sheet.tsx) —
  `KeySheet`: the key sheet, modal or static, with its head, its switch and
  the groups and columns of `key-sheet-groups.tsx`
- [`src/key-cap/key-cap.tsx`](./src/key-cap/key-cap.tsx) — `KeyCap`,
  `isSingleCharacterKey`, `actingKeys` and `ariaKeyShortcuts`: the caps of a
  key name, the key name's kind, the names that act under the switch, and
  their attribute form, with `keyPlatform` and `useKeyPlatform` of
  `key-platform.ts`, which give a host the reader's platform
- [`src/key-tooltip/key-tooltip.tsx`](./src/key-tooltip/key-tooltip.tsx) —
  `useKeyTooltip` and `KeyHints`: the key tooltip of a control and the keys
  that a part takes, with the drawn `KeyTooltip` and its top-layer placement
  of `key-tooltip-view.tsx`, and the one shown tooltip of each document and
  `hideKeyTooltips` of `key-tooltip-owner.ts`
- [`src/canvas-dock/canvas-dock.tsx`](./src/canvas-dock/canvas-dock.tsx) —
  `CanvasDock`: the compact layout's group of Catalogue, the current tab, a
  host's tab included, Fit and the Keyboard shortcuts button, as buttons or
  as the pictures of a static depiction
- [`src/entry-bar/entry-bar.tsx`](./src/entry-bar/entry-bar.tsx) —
  `EntryBar`: the compact layout's entry name, status, and frame picker
- [`src/floating-panel/floating-panel.tsx`](./src/floating-panel/floating-panel.tsx)
  — `FloatingPanel` and `FloatingPanelSheet`: the panel over the canvas with
  its head, and its bottom sheet, with the grabber of `sheet-grab.tsx` and
  the close control, or their pictures in a static depiction, the resize
  separator of `panel-resize.tsx`, which the catalogue's separator also
  draws, and `compactSheetTop` and `compactSheetTopIn`, from the sheet heights of `sheet-heights.ts`
- [`src/icons/canvas-icons.tsx`](./src/icons/canvas-icons.tsx) — `CanvasIcon`,
  the glyphs of the frames' kinds, the zoom pill, the keyboard, the dock,
  the sheet, the frame picker, the external link, an element and the entry
  that a selection names, and the slot of a Layers row
- [`src/preview-frame/preview-frame.tsx`](./src/preview-frame/preview-frame.tsx)
  — `FrameUnavailable`, `FrameFailure`, and `PreviewIframe`: the lines of an
  unavailable or a failed preview, and the `<iframe>` element, also as the
  picture of an earlier page
- [`src/preview-state/preview-state.tsx`](./src/preview-state/preview-state.tsx)
  — the loading, failed, and missing states of a preview
- [`src/empty-state/empty-state.tsx`](./src/empty-state/empty-state.tsx) —
  `EmptyState` with its action, as a link, a button, or the picture of a
  static depiction, and the home, missing route, and removed states
- [`src/comparison-stage/comparison-stage.tsx`](./src/comparison-stage/comparison-stage.tsx)
  — `ComparisonPanes` and `ComparisonFailure`: the grid of a comparison's
  panes, and the failure of a comparison that could not load
- [`src/comparison-pane/comparison-pane.tsx`](./src/comparison-pane/comparison-pane.tsx)
  — `ComparisonPane`, `ComparisonLayer`, `ComparisonViewport`,
  `ComparisonSurface`, and `ComponentFrame`: one version and its viewport
- [`src/canvas-comparison/canvas-comparison.tsx`](./src/canvas-comparison/canvas-comparison.tsx)
  — `CanvasComparisonStage` and `FrameComparison`: the canvas of a compare,
  with the comparison's state on a canvas in place of the section while the
  section stays mounted, and a canvas frame's document in a compare mode,
  whose page viewport draws no scrollbar. The viewer puts every live stage in
  the stage, also without comparisons: with `active` false and no `state`, it
  takes no focus and draws nothing of its own
- [`src/swipe-divider/swipe-divider.tsx`](./src/swipe-divider/swipe-divider.tsx)
  — `SwipeDivider`: Swipe's line, grip and Before and Current tags over a
  frame, which a drag, the arrow keys, Home and End move
- [`src/shell-layout/shell-layout.tsx`](./src/shell-layout/shell-layout.tsx)
  — `ShellLayout`, the standalone root; `SkipLink`, `ShellBody`,
  `MainRegion`, `RouteStatus`, and `FloatingCatalogue`, which both roots
  draw; and `RootState` of `root-state.tsx`, the state of a root without a
  shell
- [`src/shell-layout/root-marks.ts`](./src/shell-layout/root-marks.ts) — the
  class of a root's drag, and the Canvas layout's mark and the widths of its
  floating panels, which both roots share
- [`src/merged-ref/merged-ref.ts`](./src/merged-ref/merged-ref.ts) —
  `useMergedRef`, the internal ref of an element that a component and its
  host both need
- [`src/embedded-layout/embedded-layout.tsx`](./src/embedded-layout/embedded-layout.tsx)
  — `EmbeddedLayout`, an embedded root with the host slots, whose top-bar
  containers it hands to the top bar, and the stage overlay of
  `host-slot.tsx`, and `MarkerLayer`, the host's markers. `HostSlot` of
  `host-slot.tsx` names each slot's container, the Changes section's
  `changesStart`, each host tab's `hostTab` and the entry head's `statusEnd`
  included, and `StatusEnd` draws the last for the entry bar and the section
- [`src/workspace-layout/workspace-layout.tsx`](./src/workspace-layout/workspace-layout.tsx)
  — `WorkspaceLayout`: the preview on the canvas with the entry bar and the
  right panel's tabs
- [`src/highlight-label/highlight-label.tsx`](./src/highlight-label/highlight-label.tsx)
  — `LabelLayer` and `HighlightLabel`: the layer and the labels of
  highlighted instances, as buttons or as the links and pictures of a static
  depiction, and `labelLayerBoxes` and `labelLayerDepth`, the readers of a
  layer's labels and of its depth
- [`src/highlight-mask/highlight-mask.tsx`](./src/highlight-mask/highlight-mask.tsx)
  — `HighlightMask`: the dimmed layer with a cutout and an outline for each
  box, and a cutout for each clear area, as an SVG mask
- [`scripts/build.mjs`](./scripts/build.mjs) — compiles the package, copies
  each CSS file beside its JavaScript, and writes `styles.css`
- [`scripts/styles.mjs`](./scripts/styles.mjs) — finds the component
  stylesheets and orders `styles.css`
- [`tests/dom.ts`](./tests/dom.ts) — the happy-dom window, the act
  environment, and the cleanup of each DOM test
- [`tests/dom-assertions.ts`](./tests/dom-assertions.ts) —
  `assertSameElement`, `assertNotSameElement`, and `assertSameList`, which
  compare DOM nodes by identity and describe them in a few words
- [`tests/navigation-fixture.ts`](./tests/navigation-fixture.ts) — the
  records and props of the catalogue navigation tests
- [`tests/tag-picker-fixture.tsx`](./tests/tag-picker-fixture.tsx) — the tags
  of the tag picker tests and a host that holds the picker's state
- [`tests`](./tests) — Testing Library tests on happy-dom

### Related Docs

- [Shared UI package contract](../../docs/protocol/mokly-ui-package.md)
- [Package and consumer boundary](../../docs/architecture/package-boundary.md)
- [Design components](../../docs/protocol/mokly-design-components.md)
- [Viewer appearance](../../docs/protocol/mokly-viewer-appearance.md) and
  [Viewer palette](../../docs/protocol/mokly-viewer-palette.md), the Canvas
  palette and the theme that the package draws in
- [Shell design](../../docs/protocol/mokly-shell-design.md),
  [Shell canvas stage](../../docs/protocol/mokly-shell-canvas-stage.md) and
  [Shell canvas frames](../../docs/protocol/mokly-shell-device-chrome.md), the
  Canvas stage, its frames, pan, zoom and Fit, and the compact layout
- [Component inspector design](../../docs/protocol/mokly-component-inspector-design.md),
  the right panel with Browse and Inspect, [Changes screen
  controls](../../docs/protocol/mokly-changes-controls.md#changes-section), the
  parts of the Changes section and the change stepper, [Canvas
  selection](../../docs/protocol/mokly-viewer-selection-canvas.md),
  the selection on a frame and its box model, and
  [Comparison panes](../../docs/protocol/mokly-comparison-panes.md), the
  compare modes
- [Shell brand](../../docs/protocol/mokly-shell-brand.md), the mark that the
  top bar draws
