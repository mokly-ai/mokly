# Product Mockups: Viewer

Status: The blocked-cookie card of the mockups still offers **Open catalogue in a new tab**, until the blocked-cookie message item (`plans/follow-ups/blocked-cookie-message-has-no-words.md`) gives the card its words.

This inventory is part of [Product mockups](./product-mockups.md).
Its paths match the current source and generated catalogue.

## Viewer

Six screens on the [package host](./viewer-host.md#package-host): two
entries into the stage, and the four panels its slots open. Every one
renders the same chrome, so the family reads as one application. Every viewer
drawing draws the cloud's own chrome, panels and cards in the Canvas palette
with Geist, and its `@mokly/ui` parts with the package's own stylesheet.

| Path                        | Canonical content and action                                                                          | Empty / missing data                                                        | Error recovery                                 |
| --------------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------- |
| `app/viewer/branch`         | A branch's ready publication on the stage                                                             | No branch sandboxes: Nothing to show yet                                    | Publication unavailable; choose another branch |
| `app/viewer/pull-request`   | A pull request entry with Changes preselected                                                         | No branch sandboxes: Nothing to show yet                                    | Publication unavailable; choose another branch |
| `app/viewer/menus/projects` | A search over the workspaces and their projects, Create project, Create workspace, Workspace settings | No projects in this workspace; create. No project matches; clear the search | Projects couldn't load; retry                  |
| `app/viewer/menus/switcher` | Branches then pull requests, each with the short SHA the stage shows                                  | No ref matches the search; clear it                                         | Branches couldn't load; retry                  |
| `app/viewer/menus/history`  | This branch's publications and builds, newest first, with each one's state                            | No earlier publications; Choose another branch                              | History couldn't load; retry                   |
| `app/viewer/menus/share`    | The branch's own link, its access sentence, the screen and Copy link                                  | A view sandbox: no screens to choose                                        | Screens couldn't load; retry                   |

`app/viewer/branch` and `app/viewer/pull-request` carry the chrome and the stage,
and their document heading is visually hidden in the top bar, which already
names the project and its publication. The four panel screens render the
viewer beneath the open panel and give the panel the document's `main` and
`h1`, exactly as the settings dialog does. The next paragraph defines the
drawing of the ready state. Empty, loading and error each hold one centered
cloud card. The empty stage is a reference with nothing ready in a deployment without
branch sandboxes: Nothing to show yet, with no action, because the pill opens
the switcher. Every project reader reads the same reference through its
[view sandbox](./view-sandboxes.md), which `app/viewer/branch/live`
and `app/viewer/pull-request/live` draw, as
[Product mockups: viewer builds](./product-mockups-viewer-builds.md#view-sandboxes)
lists.

The [command palette](./viewer-chrome-palette.md) has its own entries:
`app/viewer/menus/command-palette` draws All, and its `branches`, `history`,
`screens` and `actions` entries draw the other tabs. Each tab draws its rows,
a search that matches nothing, its loading rows and its failure. All and
Screens also draw a search. History's empty drawing has no earlier
publication, and Actions draws no loading and no failure, because it reads
nothing.

`app/viewer/menus/send-feedback` draws the [Send feedback](./feedback.md)
dialog that the palette's row opens, with a message and two files. Its
variants are the blank dialog, a refused file, the running send and the daily
limit. `app/viewer/menus/send-feedback/drop` is a screen beside it, with the
drop zone over the whole dialog.

The ready drawing is a static depiction composed of workspace `@mokly/ui` parts.
Its embedded layout holds the cloud chrome in the `topBarStart`, `topBarCenter`
and `topBarEnd` host slots of the package top bar, which takes no end control,
because the cloud's bar has no theme toggle. The search's toggle stands in the
head of the catalogue, with the search closed. The cloud controls take the looks of [Viewer
compositions](./folio-viewer.md#compositions), in the ready drawing and in the
cloud's own bar alike: the project switcher led by its workspace in muted ink,
the publication pill, History as its history glyph alone, Share, the avatar, and
More with its chevron. For a reader who can start a branch, the ready
drawing's bar and the cloud's own bar both join New branch's + to the right
of the pill, as
[Viewer chrome: agents panel](./viewer-chrome-agent.md#new-branch) says.
The layout also holds the catalogue navigation and the
workspace on the canvas. A desktop drawing's canvas shows the current screen's
section with its frames, Desktop beside Mobile and Light above Dark, the zoom
pill, and the right panel with Browse, Inspect, Changes and, for a reader who
has it, the Agent tab. A branch drawing shows the Browse tab, which a
[full page load](../mokly-component-inspector-design.md#right-panel) opens. A
phone drawing shows the compact layout: the entry bar, the one frame of the
document's scheme and the dock. A sample screen fills each frame in the
frame's own scheme. The
navigation rows and the sample screen come from cloud fixtures, never from a
fixture file of an installed package. A static document cannot measure its
canvas, so the drawing keeps the view that Fit gives in a document of the size
of Mokly's canvas frame, where every frame stands clear of the right panel and
the floating controls.

The drawing runs no script, and the layout states the drawing's color scheme
as its appearance, never Auto. Decision: compose the package parts,
not a server render of the viewer or a stage slot on `MoklyViewer`, because
the packages have neither. The parts are the elements that
the viewer itself draws, so the drawing follows the package.

A project Mokly has not observed a repository for has no branches and no pull
requests, which is where every reader starts and is not the empty search beside
it: only one of the two has a search to clear.
`app/viewer/menus/switcher/no-branches` draws it as a variant of `app/viewer/menus/switcher`, with
the administrator-only Set up publishing.

Set up publishing carries the external glyph on the switcher, because it
leaves the app for the site's CI setup guide.

Every account is created by an email address, so a reader who has not set a
display name is called by theirs. `app/viewer/branch/account` draws that bar as
a screen beside `app/viewer/branch`, pairing a long workspace display
name with a reader named by a long address. The full bar keeps every action on
one row: the project switcher leads with the long workspace name in muted ink
and truncates it first when the bar runs short, while its complete accessible
name and tooltip remain, and the avatar shows the address's initials, with the
whole address as its accessible name and tooltip.

`app/viewer/branch/signed-out`, another screen beside `app/viewer/branch`,
draws the bar of a [reader who is not signed
in](./viewer-chrome-account.md#signed-out-readers): the project as text, Sign
in in the avatar's place, and neither New branch's + nor the Agent tab. A
desktop drawing whose bar is too narrow for the full composition opens **More**
under its trigger, and a phone opens it as the bottom sheet: History, Share,
Theme, Sign in, Docs and Changelog.

The account menu has its own screen beside `app/viewer/branch`:
`app/viewer/menus/account-menu` draws it open under the avatar, with
who is signed in, Theme with Light and Dark, Settings, Docs, Changelog and Sign
out. Docs and Changelog carry the external glyph, because each leaves the app
for the site. A desktop drawing whose bar is too narrow for the full
composition opens **More** under its trigger instead, with the project, History
and Share above the same account rows. Both are non-modal popovers, so the
viewer beneath keeps its heading and landmark. The phone opens More as the
panel's bottom sheet, titled More, whose rows are 44px targets, and the sheet
takes the document's `main` and `h1`, as a panel does. Catalogue-only links
below the artboard lead to the settings index, the site's documentation and
changelog, the sign-in screen and the settings drawing.
`app/viewer/branch/settings`, another screen beside
`app/viewer/branch`, draws the settings dialog over the viewer in
Canvas, on the Members pane that its rail opens, because the menu's Settings
opens the index, which shows no pane. The phone shows the same pane in the
settings layer.

The drawing of `app/viewer/pull-request` opens the right panel on Changes,
whose check slot holds the cloud's Mokly check, as [Viewer chrome: check
slot](./viewer-chrome-check.md) places it. The check card says the check
succeeded, gives the changed, added and removed counts of the drawing's
catalogue, and links the pull request's checks on GitHub. The phone drawing
holds the same tab in the panel's closed sheet, and no branch drawing has a
check.

A read that never produced the publication is not the same as one that is gone:
`app/viewer/branch/unreadable` draws the address that named a publication the
stage could not load, where asking again is the one thing on offer. The
workspace ownership lookup that decides whether the reader is offered Upgrade
is a second read, and it fails on its own:
`app/viewer/branch/workspace-unreadable` draws the branch whose project
capability resolved and whose workspace did not, so the card names the
workspace rather than the project and offers that read again.

Four waits are screens beside `app/viewer/branch`. Each draws the
stage's waiting card, titled with its read, except where the page heading
already names the read. `app/viewer/loading/project` is the
route's project read: its heading names the read for screen readers, its
card's title is a bar, and its bar draws its controls in their waiting forms.
`app/viewer/loading/publication` is the read of a
publication's address, which only a link made outside the app opens: the
address names no reference, so the reference trigger
is a placeholder in its own frame beside Loading, and the heading names the
project alone. The `loading` variant of `app/viewer/branch` is a
branch alias's own read, which names its branch.
`app/viewer/branch/plan-loading` is the workspace read that decides
the Team card. `app/viewer/branch/uploading` is a publication that CI
still uploads.

A failed attempt opens as its own details rather than an absent catalogue: the
branch that could not be published and the one sentence of recovery its kept
classification chose. `app/viewer/branch/failed` draws it as a screen beside
`app/viewer/branch`. The history panel's failed publication row opens
it. A switcher row opens its reference's alias, so a row with nothing ready
opens the reference's view sandbox, and a failed attempt over an earlier ready
publication opens that publication, because a catalogue the reader can read
beats an old failure.

When a newer publication arrives on the reference the reader is inside, the
chrome offers View latest beside the publication it is already showing and
moves nobody; `app/viewer/branch/latest` draws that offer as a screen beside
`app/viewer/branch`.

`app/viewer/branch/notice` draws the operator's notice, as
[Operator switches](./operator-switches.md#the-app) defines, above the viewer,
which takes the bar's height off its own. Its variants draw the four other
colors, the red one without Close.

A ready publication is still behind its own host's credential, so the stage has
three more cards before a catalogue mounts: the exchange in flight, the refusal
another press can fix, and the blocked third-party cookie, whose card is a
final message with no action.
`app/viewer/branch/catalogue` draws all three, as a screen beside
`app/viewer/branch` that draws the blocked cookie, with the exchange in
flight and the refusal as its variants, because the chrome and the branch are
the same in each and only the card inside the stage differs.

A private comparison draws as a public one does, because the app reads its
documents through the package's host transport, under the
[private artifact limit](./viewer.md#private-artifact-limit) of Viewer. The
blocked-cookie card offers no new tab, under the same section.

Each viewer drawing opens from the build output with no browser error. It
sends no request outside that output, except Mokly's frame probe script, which
Mokly links from the site root.
Every frame on the canvas must hold the sample screen and show it: each frame
of a desktop drawing, and the one frame of a phone drawing, of its own
viewport.

Share offers the screen the link points at, beneath the link itself: the whole
catalogue or one of the publication's own current screens, narrowed to the ones
it draws at the selected single viewport and scheme. For Both, a current screen
with either viewport in that scheme remains selectable, and the link names no
viewport, so it opens on Both. Under the dark scheme, Share still offers a
current screen with no dark view at the selected viewport, or in either
viewport for Both. The viewer shows that screen through its
[light fallback](./viewer-address-state.md#sharing), so its link carries
`scheme=light`. A current-only publication has no released API screen
inventory, so the choice is not offered, the package selection stays intact
and the link points at the whole catalogue; `app/viewer/menus/share/catalogue` draws that
as a variant of `app/viewer/menus/share`.

The version failure has its own sibling at
`app/viewer/branch/version`. It composes the shared failure card
with both viewports and schemes, uses the exact copy
from [Viewer host](./viewer-host.md#version-failure), places `ViewerError.details` in a
closed Details disclosure and offers one Reload action. One disclosure holds
the optional diagnostics and the request reference. The
`app/viewer/branch/error` screen links to it with a catalogue-only
link below its artboard.
Its cloud chrome surrounds the cloud stage card; the package is not mounted
for that failed source.
The drawing and the app use the same version-failure card.

## Keyboard Shortcuts

`app/viewer/branch/keys` draws the [key sheet](../mokly-shell-key-sheet.md) that `?` opens over the ready viewer, as a screen beside `app/viewer/branch`. The sheet lists every key of the embedded viewer by group, with the Single-key shortcuts switch on, as by default. The cloud's [host keys](../mokly-viewer-api-host-keys.md) end the sheet in the Project group: Comments (`c`), Agent (`a`), Switch branch (Shift+B), Switch project (Shift+P) and History (Shift+H). Shift+B and Shift+H open the Branches and History tabs of the [command palette](./viewer-chrome-palette.md#opening), and Shift+P opens the [Projects panel](./viewer-chrome-projects.md#search-and-keys). The account menu sets the theme, so the sheet omits the Appearance row. A phone draws the sheet as a bottom sheet with one column. `app/viewer/branch/history-hint`, another screen beside `app/viewer/branch`, draws the pointer on History, whose key tooltip names History and Shift+H. A phone has no hover, so its drawing is the bar at rest.

## Builds

The build drawings and the stage cards around them are in
[Product mockups: viewer builds](./product-mockups-viewer-builds.md).

## Presence

The drawings of the people who have the project open, of following and of the
menus that the people open are in
[Product mockups: viewer presence](./product-mockups-viewer-presence.md).

## Comments

The drawings of the Comments tab, its pins and its writes are in
[Product mockups: viewer comments](./product-mockups-viewer-comments.md).

## Agents Panel

The drawings of the agents panel on the Agent tab of the ready viewer's right panel are in
[Product mockups: agents panel](./product-mockups-viewer-agent.md).
