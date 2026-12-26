# Shell Standby

Status: Nothing on this page is built yet. Milestone 3, The standby of a frame (`plans/load-screen-on-intent.md#milestone-3-the-standby-of-a-frame`), and Milestone 4, Intent on links (`plans/load-screen-on-intent.md#milestone-4-intent-on-links`), of the plan Load a screen on intent in `mokly-ai/mokly-cloud` build it.

A standby is the page of the next screen in a canvas frame. The shell loads it
behind the frame's live page when the reader shows the intent to open that
screen. The click then only shows it. This page continues the
[loading rule](./mokly-shell-device-chrome.md#canvas-frames) of the canvas
frames.

## Intent

An intent on a link starts a standby. An intent is one of these:

- a pointer that rests on the link for 100 ms,
- keyboard focus that rests on the link for 100 ms,
- a press of a pointer or a touch that starts on the link.

A touch gives only the press. A pointer or focus that leaves the link before
100 ms gives no intent.

Intent counts on each link of the shell whose plain click switches from the
shown screen to another screen, such as a catalogue row or a variant. It counts
in the standalone shell and in an embedded viewer. A link inside a mockup page
gives no intent. A control of a host outside the viewer gives no intent.

Decision: a rest of 100 ms, because a pointer that crosses the list must not
load each row. A press needs no rest, because the click follows it at once.

## Frames With A Standby

A standby loads only when the shown entry and the next entry are current
screens. A screen variant is a screen. A switch to or from a component, a use
case, a page, a document, or a removed entry gets no standby.

A frame gets a standby only where the loading rule keeps the old page as a
picture at that switch: a shown frame of the shown screen that matches a frame
of the next screen by viewport and scheme. The next screen's frame must be one
that the click would show. A frame without such a match gets no standby. A
frame of a comparison or of a removed entry gets no standby.

The standby stands behind the live page, at the frame's size and zoom. It
takes no pointer, wheel, pinch, key, or focus, and assistive technology does
not read it. The live page keeps all input and stays in view. A standby adds
no entry to the browser history.

One screen waits at a time. Its standby holds one page in each frame that has
a match. An intent on the link of another screen replaces it. An intent on the
link of the screen that waits keeps its standby and starts the 30 seconds
again. An intent on the link of the shown screen starts nothing.

Decision: one screen at a time, because each standby is a live page that
holds memory, and the reader clicks one link. A standby for each link in the
list was rejected, because live pages of many screens take too much memory.

## At The Switch

At the click on the link of the screen that waits, the shell switches as
under the [navigation contract](./mokly-navigation.md). The standby's page
becomes the frame's page. It does not load again, and the shell makes no new
request for it.

- A standby that is ready and has painted shows at once. The old page goes,
  and no blank or picture shows between the two pages.
- A standby that still loads goes on loading. The old page stays as a picture
  under the loading rule until the standby is ready and has painted. The
  [late frame](./mokly-shell-device-chrome.md#canvas-frames) second counts
  from the click.
- A standby that failed is gone. It shows no message. The click loads the
  page as a switch with no standby does.
- A frame without a standby loads its page at the click under the loading
  rule.

From the switch on, the page of a standby is the frame's page in every way.
The shell takes its session at the switch. The page then gets its usage, its
Inspect state, its highlight, and its markers as each mounted page does. The
rules of
[clicks by tab](./mokly-viewer-selection-canvas.md#clicks-by-tab) and of a
[page without input](./mokly-shell-canvas-active-frame.md#page-without-input)
apply to it from the switch. The old page's session ends at the click, as the
navigation contract says.

Decision: the frame mounts its standby at the intent, and the shell takes the
session only at the switch. So picks, markers, highlights, Inspect, and host
events never see a standby, and the handshake of a page on a separate origin
is already done at the click.

## End Of A Standby

A standby goes, with no message, when one of these happens:

- an intent on the link of another screen,
- 30 seconds after its intent with no click on its link,
- a new deployment of the catalogue, or a revision without the screen,
- a switch to another entry in any other way, such as Back or a key,
- its frame leaves the canvas,
- a change of the shown schemes or viewports,
- a failed load of its page.

A standby that goes leaves the live page as it is. Each later intent starts a
new standby.

A new revision that lists another `detailId` for the family of the screen that
waits loads the standby again. Its 30 seconds go on. Any other revision leaves
the standby as it is.

Decision: the `detailId` decides, because the shell does not hold the detail
file of that screen, and Serve publishes a revision for each view that it
renders. An end at each revision was rejected, because a pointer that rests on
a link can itself make Serve render the view and publish a revision.

Decision: 30 seconds, because a reader who has not clicked by then has moved
on, and the standby still holds a live page. A standby with no time limit was
rejected, because it keeps a hidden page that the reader may never open.

## What Never Sees A Standby

A standby is not part of the frame until the switch. Before the switch:

- a pick of a host or of the shell finds no instance or element in it,
- markers and multi-instance highlights draw nothing for it,
- Inspect, the Layers tree, and the selection do not read it,
- its page gets no Inspect state and no usage,
- focus never moves into it, and assistive technology does not read it,
- the viewer sends no event of the [viewer API](./mokly-viewer-api.md) for
  it, and no host callback runs for it,
- it does not make a frame late, and it adds no stage status,
- it changes neither the route, the address, nor the browser history.

## What Loads On Intent

An intent loads only the current page of the next screen in each frame with a
match, and the files that this page itself loads. An intent loads none of
these:

- the detail file of the next screen,
- the deployment file,
- the page of a component, a use case, a page, or a document,
- a comparison or a previous version,
- the page of a link inside a mockup page.

Decision: the detail file does not load on intent. Reason: a detail file that
an intent held makes the first in-shell visit wait for a deployment check, and
that wait would hold a ready page.

### Static Catalogues

A standby requests no deployment file. At the click, a static catalogue makes
the [deployment check](./mokly-shell-fences.md#fetch-and-fences) where a
switch with no standby makes it. A ready standby waits for that check only
where the frames of a switch with no standby wait for it: at the first
in-shell visit to a screen whose family file arrived with another entry. At
every other switch it shows at once, and the check runs beside it. When the
check finds another deployment, the shell acts as the fences say, and the
standby goes with the page.

Decision: a ready standby waits only where a frame waits today, because a wait
at each switch costs a round trip and gives no new protection.

### Serve

Serve answers the request of a standby as each other document request, under
[foreground documents](./mokly-on-demand.md#foreground-documents). So a
pointer that rests on a link can make Serve render a view. That render can
change the view's usage and publish a revision under the
[Serve update rules](./mokly-shell-delivery.md#updates-in-serve), and its
failure reports as each failed render does. That revision loads the standby
again, and Serve then answers from its render cache.

## Decisions

Decision by Cal on 2026-12-26: a switch between two screens shows the new
screen with no wait that the reader notices. Mokly Cloud lets the browser
reuse the shared stylesheets, fonts, and images of a catalogue for five
minutes, and the viewer loads a screen on intent. Only this can feel instant
in Serve and in Mokly Cloud, and its cost does not grow with the catalogue.
These options were rejected:

- The reuse of the shared files alone, because Serve gains nothing and the
  wait only halves.
- The reuse of the shared files with every page downloaded in the background,
  because private pages would stay in the browser, a visitor would download
  about 34 MB of the design catalogue, and Serve gains nothing.

These options were left out:

- Every screen as a live page, because 200 frames took about 1 GB of memory
  in a test.
- Saved pictures of the screens, because they take no input and go out of
  date.
- The prefetch of the browser, because Chrome does not reuse it for a page in
  a frame.
- Reuse of the shared files in Serve, because an edit could show old styles.

The same decision allows a hidden second frame for a screen switch only. The
decision by Cal on 2026-12-04 against a hidden second frame still holds for a
replacement in Inspect, under
[clicks by tab](./mokly-viewer-selection-canvas.md#clicks-by-tab).

## Related Docs

- [Shell canvas frames](./mokly-shell-device-chrome.md)
- [Shell fetch and fences](./mokly-shell-fences.md)
- [Frame mount lifecycle](./mokly-frame-mount-lifecycle.md)
- [Canvas selection](./mokly-viewer-selection-canvas.md)
- [Mokly catalogue navigation contract](./mokly-navigation.md)
- [On-demand Serve](./mokly-on-demand.md)
