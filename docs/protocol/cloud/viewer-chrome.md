# Viewer Chrome

Status: The Threads panel and the pill of a thread wait for Milestone 6 of the threads plan (`plans/threads.md#milestone-6-threads-panel-in-the-app`), and the New thread box for Milestone 7 (`plans/threads.md#milestone-7-new-thread-and-the-palette-in-the-app`).

This is the slot and publication-chrome sub-contract of [Viewer](./viewer.md).
The slots are those of the workspace `@mokly/viewer` of [Viewer
host](./viewer-host.md). The account trigger, the account menu and its Theme
choice are in [Viewer chrome: account menu](./viewer-chrome-account.md), with
the bar of a [signed-out reader](./viewer-chrome-account.md#signed-out-readers),
the check in the Changes section in [Viewer chrome: check
slot](./viewer-chrome-check.md), the cloud before History in [Viewer chrome:
cloud machine](./viewer-chrome-cloud.md), the Threads panel over the catalogue in [Viewer chrome:
threads](./viewer-chrome-threads.md), and the Agent tab of the right panel in
[Viewer chrome: agents panel](./viewer-chrome-agent.md).

## Slot Inventory

The package exposes `topBarStart`, `topBarCenter`, `topBarEnd`, `railStart`,
`railEnd`, `changesStart`, `statusEnd`, `hostTabs`, `sidePanel`, `stageOverlay`
and `emptyState`. `changesStart` is the one host slot of the Browse tab's
Changes section, which holds a check. Cloud composes its five actions into the
three top-bar slots: the workspace and project switcher, the publication,
History, Share and the account. The package bar draws its mark, then
`topBarStart`; `topBarCenter` in the middle of the bar, or right after the mark
while `topBarStart` is empty; then its end control and `topBarEnd`. Its search
stands in the catalogue. When the bar's own width fits all five beside the
package's own controls, the project fills `topBarStart`, the publication pill
fills `topBarCenter`, with its pull request on GitHub and View latest beside it
when each applies, and history, share and account fill `topBarEnd`. The bar has
no Settings action and no theme toggle: Settings and Theme are rows of the
[account menu](./viewer-chrome-account.md#account-menu). While the [pick of a
part](./screen-comments-viewer.md#a-new-thread) runs, its prompt takes the place
of the pill. Decision: Settings and Theme sit in the account menu rather than in
the bar, so that the bar holds only the navigation, the publication and the
actions on it. Cloud-owned wrappers constrain variable workspace, project and
reference labels to one line with truncation when needed, while preserving their
complete accessible names and tooltips. Fixed actions and the package's own
controls remain readable and never overlap at supported widths. Workspace
display names remain separate from route slugs; a reader without workspace
metadata can use the project response's real workspace slug as its label. One
switch width in rem chooses the layout: a bar at least that wide keeps every
control of the full layout whole beside the package's own, also with the Mac
window's buttons at one side. When the bar's own width is too narrow for all
five, as on mobile, the publication pill stays in `topBarCenter`, right
after the mark, `topBarStart` stays empty, and `topBarEnd` holds a Firna
**More** menu, which carries the project, history and share, then the [account
rows](./viewer-chrome-account.md#more). This keeps the package's 48px top bar
intact instead of adding a second row. The choice between the two layouts
follows the bar's own width rather than the window width or a higher compact
breakpoint, because that breakpoint also moves settings and touch targets across
the product. Choosing the project, history or share closes the menu and opens
the same cloud overlay as its desktop control. Dismissing an overlay returns
focus to the current trigger of the cloud action that opened it: **More** while
the compact bar groups that action, or the action's own trigger while the bar
shows it, in whichever slot holds it. The trigger draws its focus ring only when
the reader opened the overlay from the keyboard. A choice in it that leads to
another reference, commit, view or screen moves focus to the viewer, with no
ring, so that the viewer hears its keys. That focus obligation belongs to the
logical action across the cloud fallback, the package loader, the ready package
shell and a change between the two layouts. Restoration is bounded: it ends when
the reader focuses another control, interacts again, opens another overlay or
leaves the route. The package keeps its own top bar and catalogue. Cloud also
fills the [check slot](./viewer-chrome-check.md), `hostTabs` with the [Comments
tab](./screen-comments-viewer.md#the-comments-tab) and the [Agent
tab](./viewer-chrome-agent.md#the-agent-tab), and `stageOverlay` with the [live
stage](./viewer-chrome-live-stage.md): the note over the start branch's dimmed
screens. `railStart` holds the [Threads
panel](./viewer-chrome-threads.md#the-panel). `statusEnd`, `railEnd`,
`sidePanel` and `emptyState` stay empty, because the stage's [tag row](./viewer-chrome-live-stage.md#tag-row) adds
nothing. Failed private comparisons show the package's [failure
state](./viewer.md#private-artifact-limit). Each panel trigger opens a cloud
overlay. The + of the
Threads panel opens the New thread box. The account, **More**, cloud and
people controls open menus. One overlay and one menu can open at a time. Opening
a menu closes the previous menu and takes its focus. Opening an overlay closes
the menu.

In the Mac desktop app, the cloud gives the package bar its window insets, so
the package's mark starts after the window buttons that [Desktop bundle and
origin](./desktop-bundle.md#mac-window) places at the start of the bar, and the
cloud's slots follow it. The cloud fallback bar keeps its own padding clear of
the buttons. The cloud's slot content is the part of the bar that moves the
window, and it reaches over the space between the project and the pill, and
between the compact pill and More. The package's own part does not.

A press that begins on a cloud fallback control also finishes on that logical
slot. If access becomes ready while the primary pointer or Space/Enter
activation is held, the original control still delivers its activation, and an
open **More** menu survives the handoff. Releasing off the logical slot, pointer
cancellation, window blur or another deliberate interaction cancels the held
activation without opening anything. This is host lifecycle around the
documented React slots, not a package event or a replacement for its loader. A
settled package control remains package-owned for its complete native pointer or
keyboard activation and never causes the host to render the fallback again.

| Slot          | Trigger                                                                                          | Opens                                                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `project`     | Workspace and project                                                                            | The workspaces the user can access, their projects, Create project, Create workspace, and Workspace settings for administrators |
| `publication` | The publication pill: the thread and its branch, or the branch or pull request and its short SHA | The palette's Threads: the threads, then the branches and pull requests that belong to none                                     |
| `newThread`   | The + of the Threads panel                                                                       | The [New thread box](./viewer-chrome-new-thread.md)                                                                             |
| `cloud`       | The cloud of the open reference's machine, only on the full bar                                  | The [status of the machine](./viewer-chrome-cloud.md#the-status)                                                                |
| `history`     | History                                                                                          | The palette's History: the commits of the open reference, newest first, each a link to the reference at that commit             |
| `share`       | Share                                                                                            | The link of the project, reference or one commit that the address names, its screen/view projection and Copy link               |
| `account`     | The reader's avatar                                                                              | The account menu: who is signed in, Theme, Settings, Docs, Changelog and Sign out                                               |

The project trigger uses the workspace display name when its authorized
read succeeds and the readable slug while that optional read is pending or
unavailable.

Every panel trigger says what it opens and whether it is open with
`aria-haspopup="dialog"` and `aria-expanded`. The account trigger and, on
compact widths, **More** use `aria-haspopup="menu"` and report the menu itself
as expanded. While an overlay is open the whole chrome
beneath it is `aria-hidden`, which is what makes the overlay the only thing on
the page: the expanded value is recorded rather than announced, and what the
reader hears is the dialog's own name. The cloud stage's stable `div` gives up
its landmark and heading while the overlay owns the document. The stage and its
trigger controls stay mounted. The published package's main and skip-link
limit is recorded in [Web product shell](./web-product-shell.md#viewer).

Every panel is total over the states the route can be in: a panel that needs a
publication the address does not have says so in its own body — history
offers the Threads tab — rather than opening over an empty one. Share always has
a link, because every viewer address names a reference, one commit of it, or
the project. A panel whose read fails, except
in the Share case below and for a [project list](./viewer-chrome-projects.md)
that was read before, replaces the body of that read with the failed operation
and one Try again, which is what a settings pane already does; the panel and the
chrome stay where they are. A panel that makes more than one read answers for
each separately and keeps the sections that succeeded.

Share waits while the route resolves the address. When the address names a
screen of a publication with a comparison, Share also waits for the screen
list. That wait ends when the list has loaded, failed or
[stopped at its cap](./viewer.md#address-and-history). While Share waits, it
shows **Preparing the link** and offers no link to copy. When the screen list
fails, Share offers the link of the whole catalogue. Decision: Share waits
rather than showing the catalogue's link first, because a reader who copies at
once would share the catalogue instead of the screen. The app composes the
link, as [Sharing](./viewer-address-state.md#sharing) says. When [`listScreens`](./viewer-read-model.md#screens--listscreens)
answers `operation-unavailable`, Share hides its Screen group, as for a
publication without a comparison, and offers no Try again for it. Every other
failure of the list keeps its failed state and Try again. Decision: Share hides
the group rather than offering Try again, because this answer says that the
publication has no screen list to offer, as a publication without a comparison
has none.

### Workspace Role

A reference with no ready publication shows a project reader its
[view sandbox](./view-sandboxes.md). A private project uses the project response's
`publishingAllowed` capability, which is always true for a public project and
applies the plan only to a private project.

The empty stage's plan card and a build card's plan refusal use one
workspace-role read rule. While the read is pending, offer no card action or
owner-specific copy. `not-found` means this reader is not an owner. Any other
failure replaces the plan card with **This workspace couldn’t load**, its
request reference and Try again, which repeats the workspace read. A failed read
never tells an owner to ask an owner. `app/viewer/branch/workspace-unreadable`
draws this read failure. Once the role resolves, the card is **Publishing to
private projects is on Team**: an owner is offered **Upgrade** beside
Choose another thread, and everyone else the one sentence asking an owner, which the
catalogue draws as `app/viewer/branch/plan` and `app/viewer/branch/plan-reader`.
The copy is in [Billing](./billing.md). The [reference stage
order](./viewer-builds.md#references-without-a-ready-publication) selects the
plan card before the view sandbox. It also defines the Team card for a
plan-refused pull request. `app/viewer/pull-request/plan` and its `reader`
variant draw that card. The chrome stays mounted in every state, so the user is
never outside the viewer.

The cloud read operations, ordering and share validation are defined in
[Viewer read model](./viewer-read-model.md).

## Chrome And Publication Identity

Standalone entry chooses the project's default branch; pull request entry
resolves the exact publication in the check URL and preselects Changes. A pull
request shows its number and title in the pill, and its author and a link to
GitHub in the Threads tab and the check card, read from the publication's own
`pullRequest` rather than from the address: a branch's address names no pull
request, so only the publication can say which review produced it. An address
that shows a publication which another reference uploaded for the same commit
keeps the name of its own reference. An alias with nothing published
has no publication to read, and keeps the name its own reference list supplied.
An observation with no retained author login draws no author. The head SHA
that the stage shows stays secondary to the branch or pull request that
produced it. Switching a branch or pull request resolves its
[ready target](./viewer-read-model.md#ready-target), or the stage that the reference order chooses. The pill and the
rows of the Threads tab name no publication state, and the rows have no status dot:
only History names a failed build, for a member; there is no list page.
Decision: the pill and the rows show no state (Cal, 2026-12-21). [The
address and the pill](./viewer-chrome-threads.md#the-address-and-the-pill)
gives the pill of a thread. History's rows open
the reference at one commit, as
[Viewer history](./viewer-history.md#the-history-tab) says.

The package's catalogue is not cloud navigation. Its stage takes the full
remaining width below the bar. Back or Close dismisses an overlay without
changing the publication. The live app makes the screen behind an overlay inert,
traps focus and returns it to the trigger on a dismissal. The exact geometry is
the viewer top bar and panel compositions in [Viewer
compositions](./folio-viewer.md).

The pill and History open tabs of the [command
palette](./viewer-chrome-palette.md), which ⌘K also opens. That page gives
the search, the rows and the keys.

## Mockup Representation

The ready canvas is a static depiction composed of the workspace `@mokly/ui`
parts that the viewer renders its shell from, drawn with `interactive={false}`:
the cloud controls sit in the embedded layout's host slots, and a sample screen
fills each frame on the canvas. Non-ready cloud states stay cloud-owned. The six
entries adopt `app/viewer/branch`, `app/viewer/pull-request`,
`app/viewer/menus/projects`,
`app/viewer/menus/command-palette/threads`,
`app/viewer/menus/command-palette/history` and `app/viewer/menus/share`. Each renders the cloud
chrome in the three top-bar slots around that depiction, in both viewports and
schemes, with canonical, empty, loading and error entries. The open account
menu, the check and the settings dialog over the viewer have their own drawings,
which the [viewer inventory](./product-mockups-viewer.md#viewer) lists. A
desktop drawing chooses the full or the compact bar from its own width and
switches at the same width as the application's bar, so a narrow catalogue frame
draws **More** instead of clipping controls. Phone drawings keep the compact
bar. Decision: one switch width serves the application and the drawings, rather
than a copy in the drawings or a minimum drawing width, because a copy can drift
and a minimum width makes readers scroll sideways to reach the controls. Every
other state renders one card inside the canvas — Nothing to show yet, a named
pending operation, or the unavailable publication with the Threads tab as recovery
— or the [view sandbox](./view-sandboxes.md) of a reference with nothing ready.
The three answers the publication's own host can give before a catalogue mounts
are the access pages: the exchange in flight, the refusal a retry can still fix,
and the browser that keeps the host's cookie out of this page, whose final
message offers no action. Their parent entry is `app/viewer/branch/catalogue`.
The build card of [Viewer builds](./viewer-builds.md) fills the same canvas in
the catalogue's build drawings, which the [viewer
inventory](./product-mockups-viewer.md#builds) lists.

The four overlay screens render the viewer beneath the open panel and the panel
as the document's `main` landmark and `h1`, exactly as the settings dialog does;
the viewer beneath is `aria-hidden` and `inert`, keeps no landmark of its own,
and none of its controls, including the package skip link, takes focus. They
carry no skip link: everything before the panel is the inert backdrop, so there
is nothing between the start of the document and the main landmark for a reader
to skip. The standalone and pull request screens carry the document heading in
the chrome, where the
triggers already name the project and its publication. Missing-publication pages retain branch and pull request context
without a publication SHA or published date. Mobile previews remain legible at
390px, usable at 320px, and work with 200% text sizing.
