# Viewer Host

Status: For a private publication, a 401 that arrives after the first access exchange ends still starts a second exchange, until the late 401 item (`plans/follow-ups/private-reads-renew-twice-after-a-late-401.md`) shares one.

This is the package-host sub-contract of [Viewer](./viewer.md). It defines what
the cloud guarantees to the workspace `@mokly/viewer` and what the reader sees
when the package reports a version failure. The reads that the package cannot
authenticate, the web fonts of its comparison and previous-version documents,
are in the [private artifact limit](./viewer.md#private-artifact-limit), and
the origin, frame and access rules are in [Catalogue
isolation](./viewer.md#catalogue-isolation).

## Package Host

The host is the cloud boundary around the workspace package.
It is controlled: the route supplies the complete selection and writes every
`onSelectionChange` proposal back to the address. The package owns Browse,
Changes, its catalogue, frames and their loading, empty and unavailable
presentation. The cloud owns stage selection, the access exchange, routing
and the chrome placed in the package slots. A ready publication or confirmed
live access can mount the catalogue. Other stage states show a cloud card
beneath the same slot bar.

The host passes the package a complete selection: an optional entry path, the
optional snapshot identity of a removed record, the view, the viewport, the
preview scheme, the search text and the tags. The entry path names any
catalogue entry; a screen or component variant has its own path, so there is
no variant field. The snapshot identity is the package's opaque identity of
the one removed record the reader is looking at. An absent snapshot is
omitted, because the package refuses a selection with a key it does not know.
The mapping between the address and the package selection is lossless in both
directions. [Viewer address state](./viewer-address-state.md) defines the URL
grammar and the history rules, and [Viewer catalogue](./viewer-catalogue.md)
defines the index and the details.

The package draws its own top bar, catalogue and stage chrome around the
cloud slots, so its interface follows the app chrome. The app's scheme is the
reader's [Theme](./viewer-chrome-account.md#theme) choice, which the device
keeps, or their system preference until they choose. The host passes that
resolved scheme as the package `theme`, never the package's `auto`, so the
package chrome and the cloud controls it holds always come from one value.
`theme` is independent of the selection's preview scheme, which chooses the
preview documents and stays the reader's address state; a change of `theme`
keeps the mounted runtime, frames and selection.

### Sources

#### Publications

The host reads the index and details for both public and private
publications from the paths that
[Viewer catalogue](./viewer-catalogue.md#fetch-and-version-gate) gives.
It passes the index as an object and sets `baseUrl` to the catalogue origin.
The package asks the `detail` source for one detail file at a time: a
current family by the path of its parent, or a removed entry by its path and
the `snapshotId` of its record. The host answers with the family file or the
historical file that it reads. Each
read omits credentials for a public catalogue, includes them for a private
catalogue only after its access exchange has been confirmed, and rejects
redirects to another origin and unsuccessful responses. A
private detail read that answers 401 runs the access exchange once more and
repeats the read once, because the catalogue cookie lives 300 seconds and
details load during navigation. Decision: the host reads the
index and the details of a publication itself rather than passing their URLs,
because a URL source would leave the detail reads without the host's access
exchange and its repeat after a 401. It does so for
a public catalogue too, so one credential policy covers both visibilities.

For a private catalogue, the host also passes the package's
[host transport](../mokly-shell-fences.md#host-transport). The transport
reads each file that the package reads itself, with the catalogue cookie: the
comparison documents and the previous versions. A read that
answers 401 runs the access exchange once more and repeats the read once, as
a private detail read does. Reads at the same time share one exchange. A public
catalogue gets no transport, so the package reads its files without
credentials. Decision: a transport that the host renews, not a credentials
setting of the package, because the catalogue cookie lives 300 seconds and
only the host can renew it.

While the index read runs, the stage shows the same pending card as the
access exchange. A failed index read shows a cloud error card
with **Try again**, which repeats the access exchange of a private catalogue
and then the index read.

The host keeps one source, the index it read, its `detail` function and, for
a private catalogue, its transport, for one publication origin and access
policy, in memory only. The
source changes only when the publication origin or the access policy changes,
and the `postMessageAdapter({ frameOrigin: catalogueOrigin })` frame boundary
changes only with that origin. A change of either keeps the viewer, as
[One viewer for each address](#one-viewer-for-each-address) says. A traversal
that reconstructs the route keeps the same source and its version failure.

#### Live Screens

For an agent branch's [live screens](./viewer-chrome-agent.md#the-live-stage),
the app obtains a [screen grant](./catalogue-session-host.md#screen-grants) and
exchanges it at the [session host](./catalogue-session-host.md). It confirms the
exchange with a credentialed HEAD request for the index. A 401 on this request
shows the blocked-cookie state. The stage gives the viewer the live source
only after confirmation. Other access failures show **Live screens couldn’t open** and
**Try again**.

The host passes the session host's `mokly-viewer/index.json` URL as `index`.
It passes `serveLiveSource({ origin })` as `live` and
`postMessageAdapter({ frameOrigin: origin })` as `frameAdapter`. The package
reads the index and entry details itself.

The [host transport](../mokly-viewer-live.md#host-transport) carries every
viewer read of the live origin with `credentials: "include"`. It preserves
the method, headers and body of render requests and streams the event response.
After a 401, the read waits for the page to be visible, exchanges a new screen
grant and repeats once with the renewed cookie. Leaving the live stage cancels
a pending wait. Reads and scheduled renewals share an exchange in flight.

While the live screens show, the app schedules renewal four minutes after the
last successful exchange. A hidden page pauses scheduled renewals. When it
becomes visible again, a due renewal runs and a fresh cookie keeps its
remaining time. A failed renewal keeps the viewer mounted. The app retries
after one second while the page is visible and doubles the delay up to 60
seconds. A successful exchange resets the retry delay.

A `catalogue` error without stored screens gives the live viewer its own
retry. The package reloads a replacement Serve deployment itself and keeps
the selection.

### One Viewer For Each Address

- The app keeps one mounted viewer, with one package store, while the address
  names the same project and reference, and the same commit or none.
- A change of source keeps that viewer: stored screens to live screens and
  back, the head in place after View latest, and a replacement Serve
  deployment. The store keeps the screen, the selection, the tab of the right
  panel, the phone sheet, the scroll and the prop edits, as
  [Viewer shell state](../mokly-viewer-shell-state.md#shell-tree-and-state) says.
- While the new source gets access and prepares the current route, the old
  source stays on the stage. The host draws no card in its place.
- Over stored screens that a reader can make live, the app passes the
  package's [live start](../mokly-viewer-live.md#live-start-over-a-stored-source):
  `starting` until the live screens install, `failed` after a failed start,
  refused access or a failed source change,
  and `unavailable` with "Live screens resume on {date}" after a
  minutes refusal. After a failed install or reload it supplies the stored
  source again, and the edit stays.
- Another reference, another commit in the address or another project mounts
  a new viewer. Decision: one store for each address, rather than one for each
  source, so that a change of source keeps what the reader did.

The host tags a source with its reference and commit. The installed snapshot
from `onSourceChange` supplies the pill, comment scope and picks, palette rows,
and presence place and titles. The old snapshot stays while a candidate opens.
Each source change, live revision or Serve reload reports a new snapshot.
The snapshot's detail reader accepts only details that match its index. The app
does not read a second copy of the live index.

### Package Presentation

Link the public `@mokly/viewer/styles.css` export once, and serve the font
bytes it declares unchanged beside it. The package and the app chrome take
their colours from the one Canvas palette of `@mokly/ui`, as
[Viewer palette](../mokly-viewer-palette.md) and
[Design token colors](./design-tokens-color.md) define, so the package's
defaults already match the chrome around them. The containing host passes its
Canvas accent roles only through `--mokly-accent`, `--mokly-accent-contrast`
and `--mokly-accent-soft`; package selectors, geometry and internal
`--chrome-*` variables are not extension points. Decision: one palette source
serves the package and the cloud, rather than a cloud override of the
package's private roles, because one source cannot drift. The package's
catalogue marks its current row with a soft fill, so the ready viewer's one
filled button is the cloud's Share, as
[Viewer compositions](./folio-viewer.md#compositions) defines. At compact
widths Share sits in **More**, and the cloud does not promote another action
to fill that budget. The app does not deep-import package rendering code.

### Host Keys

The host passes the package five
[host keys](../mokly-viewer-api-host-keys.md), which the key sheet lists in
its Project group:

- `c`, labelled `Comments`, makes the
  [Comments tab](./screen-comments-viewer.md#the-comments-tab) current while
  the right panel offers it beside an entry. Its `tab` names the `comments`
  host tab, so that tab's key hint names `c`. The host passes the key only to
  a reader who has that tab.
- `a`, labelled `Agent`, makes the
  [Agent tab](./viewer-chrome-agent.md#the-agent-tab) current while the right
  panel offers it beside an entry. Its `tab` names the `agent` host tab, so
  that tab's key hint names `a`. The host passes the key only to a reader
  who has that tab.
- Shift+B, labelled `Switch branch`, opens Branches in the
  [command palette](./viewer-chrome-palette.md#opening), as the publication
  pill does.
- Shift+P, labelled `Switch project`, opens the
  [Projects panel](./viewer-chrome-projects.md#search-and-keys), as the project
  trigger does. The host passes the key only to a signed-in reader.
- Shift+H, labelled `History`, opens History in the palette, as its control
  in the bar does. That control's
  [key hint](../mokly-shell-key-sheet.md#key-hints) names Shift+H.

Each key follows the package's key rules, the off switch included, so the cloud
binds no key listener of its own. The host marks all five with `frames`, so
they act also from a [canvas
frame](../mokly-viewer-api-host-keys.md#keys-from-a-canvas-frame). Decision:
all five, because each only shows a part of the viewer and changes no data.

The host keeps the package's
[single-key switch](../mokly-viewer-api-host-keys.md#single-key-switch) on
the reader's device, as it keeps the
[Theme](./viewer-chrome-account.md#theme). The switch is on until the reader
turns it off, and the choice holds for each viewer on that device.

### Version Failure

The public readers check the version of the index and every detail. They do not
validate content. The [reader
contract](./mokly-artifact-compatibility.md#frame-boundary) applies. They
accept catalogue index 11 and entry detail 6 only, and reject any other version
before they use an entry or a path. On a rejected version the package draws its
own headline, without an action and without host slots, and reports `onError({
code: "version", message, details })` with that headline as `message` and the
typed diagnostic as `details`. The diagnostic names the boundary, `catalogue`,
`detail` or `live`, the version and the supported version.

The host latches every `version` error against the current source, whether
the index or a detail caused it. It stops rendering the package for that
source and renders the cloud stage card inside cloud chrome. Selection and
theme changes do not clear the failure. Ignore late errors from another
source. A new source clears the failure; **Reload** reloads the browser
document at the same complete URL.

**Named copy exception: Upstream viewer version failure.** The packaged
`mokly-viewer-namespace.md` contract gives every host one headline for a
version failure: **This catalogue needs a compatible viewer**. The card uses
that headline exactly, with no supporting sentence, and offers one action,
**Reload**, because a reload loads the app's current viewer. This named
exception to [Product copy](./product-copy.md#upstream-viewer-version-failure)
keeps the upstream headline unchanged. Put optional `ViewerError.details` as
plain text in a closed **Details** disclosure; omit that disclosure when
details are absent. Do not invent an API request reference.

The sibling `app/viewer/branch/version` depicts this card in both
viewports and schemes. The `app/viewer/branch/error` screen
links to it with a catalogue-only `MockLink` below the artboard.
The drawing and the app use the same version-failure card.

For a publication, `code: "catalogue"` keeps the package's own unavailable
state and **Try again**. A publication without `mokly-viewer/index.json`
fails the host's index read before the version gate.
