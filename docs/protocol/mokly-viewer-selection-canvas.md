# Canvas Selection

Status: In Inspect, while a highlight limits which clicks a frame reports, a modified activation of a marked link outside the highlighted components can still take back the selection of the click before it, when the frame sent no other event between them. A change to the Browse tab between the click on a marked link and the navigation of that click keeps the selection of the click. Both stay until the silent link item (`plans/follow-ups/silent-link-undoes-the-click-before-it.md`) ties each navigation to its own click. No hidden frame holds a standby yet, until Milestone 3 of the plan Load a screen on intent in `mokly-ai/mokly-cloud` (`plans/load-screen-on-intent.md#milestone-3-the-standby-of-a-frame`) builds it.

This continues the [selection contract](./mokly-viewer-selection.md). The
[canvas stage](./mokly-shell-canvas-stage.md) defines the canvas and its zoom,
and the [canvas frames](./mokly-shell-device-chrome.md#canvas-frames) define
its frames. The [inspector design](./mokly-component-inspector-design.md#right-panel)
defines the right panel and its tabs. Its
[Selection](./mokly-component-inspector-design.md#selection) section in Inspect
shows what the reader selects on the canvas.

## Clicks By Tab

The selected tab of the right panel sets what a click on the canvas does. The
[inspector design](./mokly-component-inspector-design.md#right-panel) gives the
tabs, Browse, Inspect, and those of a host, and the tab that a page load or a
navigation selects. While the Browse tab is selected, the [compare
mode](./mokly-changes-controls.md#changes-section) decides whether the canvas
takes input as the page or [compares](#clicks-in-a-comparison). In the
[compact layout](./mokly-shell-device-chrome.md#compact-layout), the dock
names the selected tab.

The click rules of each tab hold in the current frames, the documents that a
[frame adapter](./mokly-frame-adapter.md) mounts. A comparison document and a
removed entry's earlier version stay read-only in every tab, under the
[pane contract](./mokly-comparison-panes.md#presentation) and the
[removed previews contract](./mokly-removed-previews.md#frames-and-lifecycle).
A click there selects nothing, and no link opens, modified or not.

Decision by Cal on 2026-12-02: the canvas has one mode for each intent, the
Browse tab to use the page and Inspect to select, because one mode for each
intent removes the conflict between a click that selects and a click that
follows a link. The rejected options kept one canvas mode and gave each click
a link rule.

In the Browse tab, in Current, the canvas acts as the page:

- A click or a tap in a frame acts on the page, and a link follows under the
  [navigation contract](./mokly-navigation.md#enhanced-navigation-and-safe-degradation).
  The click selects no component and no element.
- Enter or Space on a focused control acts on the page.
- Hover draws no outline, except the outline of a host's
  [element pick](./mokly-viewer-element-host-features.md#element-pick). The
  Browse tab draws no component or element selection and no pill.
- The Browse tab keeps and draws the selection of a frame. On a variant set,
  Variants and a frame's label select a frame, and the selection makes that
  frame active.
- A highlight only draws, under the
  [highlight rule](./mokly-viewer-selection.md#selection-events-and-imperative-use),
  so the page keeps its clicks and its links. A click on a highlight label
  follows the
  [Highlight components](./mokly-component-explorer.md#highlight-components)
  rules, which say when the label is a shell control over the frame.
- Escape ends Highlight components or a host pick first. Otherwise Escape
  clears a selected frame and ends the active frame.
- A click on the empty canvas clears a selected frame and ends the active
  frame.

In Inspect, the canvas selects:

- An unmodified primary click or a tap on a frame selects, and so does Enter
  or Space on a focused control. It selects the innermost component instance
  under the pointer, under the
  [hover rule](./mokly-viewer-selection.md#selection-events-and-imperative-use),
  or a plain element under the
  [element clicks](./mokly-viewer-element-selection.md#clicks). While a host
  pick is active, the click answers the pick instead, as in every tab.
- While Inspect is selected, the viewer turns on the
  [Inspect state](./mokly-frame-adapter.md#inspect-state) of each current
  frame. While the Browse tab is selected, it turns the state off.
- On a mount with the Inspect state, an unmodified activation runs no default
  action, under the
  [press and click rules](./mokly-frame-inspect-state.md#presses-and-clicks).
  A link does not follow, and a checkbox or a disclosure in the page does not
  toggle.
- The Inspect state does not stop a modified or a middle click, so the
  [frame link rules](./mokly-frame-link-navigation.md#forwarded-activations)
  of every tab apply to it. On a marked link, it selects nothing. Elsewhere, it
  selects as a click does, because the frame's `click` event has no modifier.
- A mount without the optional `inspect` method keeps the default action of
  each press and click, under the
  [adapter rules](./mokly-frame-inspect-state.md#adapters). On such a mount, a
  click that follows a link opens its destination and selects nothing.
- Hover draws a 1px outline of what the next click selects, under the
  [hover outline](./mokly-viewer-selection-presentation.md#hover-outline)
  rules.
- On a variant set, a click on a frame's label selects that frame.
- A press on a component row or an element row of the
  [Layers tree](./mokly-viewer-layers.md) selects its component or element on
  the row's frame, as a click does. A press on a frame row selects the frame,
  also on a screen, whose frame labels select nothing.
- While Highlight components is on, a click selects highlighted components
  only.
- Escape ends Highlight components or a host pick first, and keeps the
  selection. Otherwise Escape steps up the selection under the
  [element selection](./mokly-viewer-element-selection.md#escape-and-hover)
  rules, and on a selected frame it clears the selection.
- A click on the empty canvas clears the selection and ends the active frame.

Decision of the element inspection orchestrator on 2026-12-08: in Inspect, a
press or a click in a frame leaves keyboard focus where it was, because the
Inspect state stops the default action of the press, and the move of focus
into the page is part of that action. A viewer that moves focus into the
frame's document after each press in Inspect was rejected, because no rule
asks for it and it adds behaviour at the frame boundary.

In Inspect, the viewer keeps a frame's page from taking input until the
frame's mount is ready and the newest `inspect` call of that mount has applied
the Inspect state. A mount without the optional `inspect` method takes input
when it is ready. So in Inspect, while a frame loads, also for a replacement,
the reader cannot scroll its page or move focus into it.

Decision by Cal on 2026-12-04: the viewer waits for the state that the frame
applied, because only this protects every frame during a first load, a
replacement, and the handshake of a page on a separate origin, with no frame
or wire change. These options were rejected: a frame that stops page actions
through a replacement, because no input tells a new mount that Inspect is
still selected; a first state that the mount and the handshake carry; a new
mount that starts with the state of the mount that it replaces; and a
replacement that loads in a second, hidden frame element, which holds two
documents in each handoff. A switch between two screens does load the new page
in a second frame element, behind a picture of the old page, under the
[loading rule](./mokly-shell-device-chrome.md#canvas-frames).
Decision by Cal on 2026-12-26: a hidden second frame element holds the
[standby](./mokly-shell-standby.md) of the next screen before a screen switch.
It is for a screen switch only, and the decision of 2026-12-04 still holds for
a replacement in Inspect.

In every tab, the viewer also keeps the page of each frame on the canvas from
taking input while the frame's mount loads, also when Try again loads it
again. Over a loading frame, the wheel pans the canvas and a pinch zooms it,
under the
[active frame contract](./mokly-shell-canvas-active-frame.md#page-without-input).
So in the Browse tab, a click, a key, or a scroll in a page that shows but
still loads does nothing.

Decision by Cal on 2026-12-09: the viewer holds a loading frame in every tab,
because before its mount is ready the frame forwards no pinch, and the browser
then zooms the whole page. A frame that catches the pinch from the start of
its page was rejected: it leaves a blank or slow frame open to the page zoom,
and catalogues that are already published keep the problem.

A Try again whose content is a frame that these rules keep from input moves
focus to that frame once its page takes input, while focus is still on
nothing, under the [recovery rule](./mokly-viewer.md#package-and-props).
Decision of the element inspection orchestrator on 2026-12-08: the routed
stage's first preview frame keeps the recovery while it waits, because the
recovery rule names that frame. An exception from the recovery rule for
Inspect was rejected, because the reader then loses their place. A recovery
that moves to the first frame that takes input was rejected, because that can
be a later frame.

The canvas shows the chosen compare mode only while the Browse tab is the
selected tab. In Inspect and in each host tab, the frames show their current
versions, and the chosen mode and its loaded comparison stay, so a return to
the Browse tab shows that mode without a new load. Decision: Inspect shows the
current frames, not the chosen compare mode, because a click in Inspect
selects in a current frame, and comparison documents have no inspection.

While any [host tab](./mokly-viewer-api.md#host-tab) is the selected tab, the
canvas follows the rules of Inspect where the entry has Inspect, and a click
on a frame selects as in Inspect while that host tab stays the selected tab.
Inspect shows that selection when the reader opens it. For an entry without
Inspect, the canvas follows the rules of the Browse tab. Every host tab of a
host follows these same rules. Decision: a click selects as in Inspect and
keeps the host tab, rather than selecting nothing, switching to Inspect, or
following a rule that each host tab chooses, so that the reader
keeps the host's panel in view and still selects on the canvas.

In every tab:

- A press in a frame makes it the
  [active frame](./mokly-shell-canvas-active-frame.md), the one frame
  that the wheel scrolls.
- The wheel, a swipe, a pinch, pan, zoom, and Fit keep the rules of the
  [canvas stage](./mokly-shell-canvas-stage.md#pan-zoom-and-fit).
- A modified or a middle click on a marked link selects nothing, and the
  [navigation contract](./mokly-navigation.md#enhanced-navigation-and-safe-degradation)
  sets where its destination opens. This rule does not apply when a host pick
  or a highlight takes the click under its
  [frame mode](./mokly-frame-adapter.md#public-interface).
- While a host pick is active, a click answers the pick under the
  [selection contract](./mokly-viewer-selection.md#selection-events-and-imperative-use),
  and the canvas selection stays as it is.
- An Escape that a canvas frame forwards under the
  [canvas input rules](./mokly-frame-canvas-input.md#keys) acts as an Escape
  on the canvas does.
- At most one frame, instance, or element is selected at a time.
- A component or element selection made in Inspect stays while the Browse tab
  shows, and only Inspect, or a host tab that follows its rules,
  draws it. A route change clears it.

Decision of the element inspection orchestrator on 2026-12-02: in Inspect too,
a modified or a middle click on a marked link selects nothing and follows the
navigation contract, because that contract owns modified activation, and no
selecting gesture uses a modifier.

### Clicks In A Comparison

While the Browse tab is selected in a compare mode other than Current, the
canvas compares:

- A click on a frame or on a frame's label selects nothing, and the canvas
  draws no selection. A selection that the reader made before stays.
- Hover draws no outline outside a host's element pick.
- [Highlight components](./mokly-component-explorer.md#highlight-components)
  is unavailable.
- A drag on the Swipe divider moves it under the [pane
  contract](./mokly-comparison-panes.md#layout).

Decision: the compare mode, not a tab, decides that the canvas compares,
because the compare modes stand in the Browse tab, whose clicks act on the page
only in Current. A click selects nothing there, not an instance as in Inspect,
because comparison documents have no inspection.

## Selected Instance

The
[canvas selection presentation](./mokly-viewer-selection-presentation.md#selected-instance)
defines the box, the outline, and the tags of a selected instance, and when
that selection clears.

## Instance Copies

The [instance copies contract](./mokly-viewer-instance-copies.md) defines the
copies of an instance, the copy that a selection keeps, and what that copy
changes.

## Sizes

The [canvas selection presentation](./mokly-viewer-selection-presentation.md#sizes)
defines the sizes that the selection and Inspect show.

## Related Docs

- [Viewer selection, events and imperative use](./mokly-viewer-selection.md)
- [Canvas selection presentation](./mokly-viewer-selection-presentation.md)
- [Element selection](./mokly-viewer-element-selection.md)
- [Layers tree](./mokly-viewer-layers.md)
- [Instance copies](./mokly-viewer-instance-copies.md)
- [Component usage records](./mokly-component-usage-records.md)
- [Component inspector design](./mokly-component-inspector-design.md)
- [Viewer frame adapter](./mokly-frame-adapter.md)
- [Viewer markers and multi-instance highlights](./mokly-viewer-markers.md)
