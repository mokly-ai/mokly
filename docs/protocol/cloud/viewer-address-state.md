# Viewer Address State

Status: Following a person in presence still opens the publication address, which then redirects to its reference at its commit, and a newer publication, not the newest commit, gets the offer, until Milestone 4 of the commit-keyed viewer plan (`plans/commit-keyed-viewer.md#milestone-4-comments-presence-and-view-latest-in-the-app`) in `mokly-ai/mokly-cloud`. A built publication still replaces live screens, until Milestone 7 of that plan (`plans/commit-keyed-viewer.md#milestone-7-live-start-and-the-newest-commit-viewer`).

The cloud route owns the controlled selection supplied to the workspace
`@mokly/viewer` of [Viewer host](./viewer-host.md). This contract defines
reference addresses, the address of a reference at one commit, alias
resolution, URL round trips, panels and browser history. See
[Viewer](./viewer.md) for package loading, slots and isolation.

## Entry And Resolution

Every address and link of the app names a project, a branch, a pull request, or
one of the last two at one commit, never a publication (Cal, 2026-12-21). An
address without a commit follows what it names and never gains a branch or a
commit. Decision: only a commit opened in History pins one, because a reader
shares the branch, and a project address stays in the address bar (Cal,
2026-12-22). A build page and a GitHub check still lead to one commit.

| Entry               | Resolution                                                                 |
| ------------------- | -------------------------------------------------------------------------- |
| Branch alias        | That branch's `latestPublicationId`                                        |
| PR alias            | That PR's `latestPublicationId`                                            |
| Standalone          | Default branch's ready target, otherwise newest ready publication          |
| Reference at commit | The project's newest ready publication of that commit, else a view sandbox |

Aliases are `/:workspaceSlug/:projectSlug/branches/<name>` and
`/:workspaceSlug/:projectSlug/pull-requests/:number`, whose path [Viewer
paths](./viewer-paths.md) defines. An alias at one commit adds `commit=<SHA>`,
a full lowercase SHA of 40 or 64 hexadecimal characters. Any other `commit`
value is corrected away, and the alias remains. An alias or a standalone
address that has a ready target stays and shows the target in place. A
standalone address acts as the branch that it shows, whose switcher row says
Current. A switcher row opens a reference's own address.

An address at one commit reads the project's publications with
`listPublications` and its `commit` filter, and shows the newest ready one
whose head is that commit, whichever reference uploaded it. The address stays.
Without one, it follows the
[reference order](./viewer-builds.md#references-without-a-ready-publication)
with the commit, and a project reader gets the
[view sandbox](./view-sandboxes.md) of the commit. Decision: a commit with no
ready publication gets a view sandbox of that commit, rather than the
reference's current stage (Cal, 2026-12-21).

`/:workspaceSlug/:projectSlug/publications/:publicationId` remains only for
publication links made before this rule, such as an older GitHub check. The
address that `mokly publish` prints and the GitHub check name the reference at
the publication's head SHA, with `view=changes`. The route reads the
publication with `getPublication` and replaces the address with its reference
at its head SHA: the pull request when the publication has `pullRequest`, and
its branch otherwise. The replacement uses both current slugs, carries the
viewer selection, an open `panel` and any settings pane, and drops the
router-reserved `screen`. The app writes no such address. Without a ready target an
alias remains and shows the reference's view sandbox, build, failed newest
publication or Nothing to show yet, as [Viewer
builds](./viewer-builds.md#references-without-a-ready-publication) orders them.
An alias that shows its running build resolves again once a build has
published, and an alias on live screens stays live. An agent branch alias
follows [The live stage](./viewer-chrome-agent.md#the-live-stage) when the
session list names an agent branch for the reader. The list requires [member
access](./agent-sessions.md#roles). Otherwise the ordinary branch alias rules
apply. If the list names an agent branch and its branch read fails, the app
shows the error at the branch address. Authorization uses the resolved project
UUID for both current and retired slugs.

The app reads the session list of a branch only where the
[configuration answer](./rest-api-surface.md#configuration-answer) says
`branchSandboxes: true`. The app reads that answer once per page load, beside
the session read, and gives it to every surface that uses it, Sign in included.
While the last read of the answer failed, a surface that uses it reads it again
when it mounts. While the answer is pending, a branch alias and a standalone
address wait, because an agent branch has a stage of its own. Every other
address resolves at once. A later answer changes only a reference with no ready
publication, which then shows its view sandbox. Decision: an open viewer stays
and loads its publication once (Cal, 2026-12-23). Where the answer says false,
has no such field, or its read failed, the branch alias makes only the reads of
the ordinary rules, so ordinary branch navigation depends on no agent read there.

Build details are `/:workspaceSlug/:projectSlug/builds/:buildId`, which the
build card needs; that address names no publication and carries no viewer
selection keys: the route corrects any it carries away, while `panel` and
`settings` behave as on every viewer route. Reference rows' `newestBuild`
supplies the build state without a read per row.

Reference rows carry `newestPublication` with the newest attempt's state,
admission time and head SHA. The switcher follows each paginated list that it
reads, the agent branches included, through `nextCursor`, at most 20 pages of 50
rows. A capped list says how many rows it read and offers both ways on.
Standalone entry follows the same complete branch traversal when the default
branch has no ready target. History reads one page, as
[History And Switcher](./viewer-build-navigation.md#history-and-switcher) says.

## Selection Mapping

The address maps losslessly to the package selection:

| Package field | URL representation                                     |
| ------------- | ------------------------------------------------------ |
| `screenPath`  | `/screens/<entry path>`; absent maps to package `null` |
| `snapshotId`  | `catalogueSnapshot`, only beside an entry path         |
| `view`        | `view=changes`; All is omitted                         |
| `viewport`    | `viewport=desktop` or `mobile`; Both is omitted        |
| `colorScheme` | `scheme=light` or `dark`; system preference is omitted |
| `search`      | `search=<text>`; an empty search is omitted            |
| `tags`        | one `tag=<value>` per normalized tag, in package order |

The complete defaults are catalogue home, All, Both, the system color
preference (otherwise light), empty search and no tags. Decision: the viewport
default is Both, as in the package, rather than Desktop, because Desktop fits
only a one-frame stage and opens a phone on a scaled desktop frame. An address
that names a default value, such as `viewport=both`, is valid and is not
corrected; the app's own writes omit it. Search and tag values use normal URL
encoding; repeated `tag` is the only repeatable viewer key. Empty,
whitespace-containing or duplicate tags make an address invalid.
The package remains authoritative for its documented normalization of `tag:`
search terms. A removed entry selected by path alone resolves to its one
published record; that record's snapshot travels in later proposals. Every
complete `onSelectionChange` proposal is mapped back without dropping or
recreating fields.

Selected identities have a 2048 UTF-8 byte limit.
The entry path has one or more `/`-joined
`^[A-Za-z0-9_-]+$` segments. Preserve case. Reject empty
segments, dots, spaces, controls, backslashes and case-insensitive Windows
device names (`aux`, `con`, `nul`, `prn`, `com1`–`com9`, `lpt1`–`lpt9`).
Reject `mokly-generated` as the first segment without case sensitivity.
Decode the query once with normal URL parsing. Repeated, empty, invalid or
overlong values are corrected away; valid unknown paths remain for the package
to resolve. App Share uses this same grammar.
The package's navigation-event type uses `screenPath`.
The host does not subscribe to `onScreenNavigate`.
`onSelectionChange` is the only package URL writer.

A screen or component variant is a catalogue entry with its own path, so
the entry path names it. There is no variant key.
`catalogueSnapshot` names one previous version:
the 64-character lowercase hexadecimal `snapshotId` the package publishes for a
removed record. Absent, the address names current content. Two shapes are
corrected away, keeping the rest of the address:

- a repeated, empty or otherwise malformed `catalogueSnapshot`, keeping its
  screen, and a `catalogueSnapshot` with no valid entry path, because
  the package answers either with its unavailable view in place of the whole
  viewer;
- a `variantId` key, keeping its entry path. Only the catalogue knows
  which entry a variant name became, so the cloud never composes one from the
  parent and the variant.

A well-formed snapshot is the package's to resolve, as an entry path is.

The package distinguishes a user route activation from an incompatible
controlled value supplied by the host. A package route activation proposes its
destination in one complete selection, with any filter clearing the
destination needs and All when the destination is not in Changes. A shell link
activated in Changes keeps the viewport and the scheme, as one activated in All
does.
For an already controlled selection whose entry conflicts with its search or
tags, the package shows the destination in its stage without emitting a
replacement selection; the address therefore remains the host's requested value
while the visible filter hides it. Cloud does not guess package membership,
deep-import its normalizer or rewrite that address.

Where a [path cannot name the entry](./viewer-paths.md#names-that-stay-in-the-query),
`catalogueScreen` holds it. React Navigation reserves `screen`, so Cloud neither
reads nor writes that key, and alias resolution drops it.
`catalogueSnapshot` takes the same prefix rather than the package's own
`snapshot`, so the two halves of one catalogue record read as a pair beside the
app's own keys.

## Validation And Screen Knowledge

Syntactically invalid optional values are replaced with defaults. Routed-entry
and snapshot membership belong to the package, whose catalogue covers screens,
components, their variants, pages, documents, use cases and removed records. The cloud's
`listScreens` response covers only API-shareable screens and therefore never
validates or rewrites the entry path or `catalogueSnapshot`: loading, a
successful nonempty list, `operation-unavailable` for current-only data and
other failures all preserve the complete package selection. A selected
component variant or previous version stays intact even when it does not
appear in a successful screen list.

The Share panel alone consumes `listScreens`.
Cloud never derives entry or snapshot metadata from paths or filenames. An
unknown entry is the package's not-found view, with its navigation. An unknown
or stale snapshot is the package's unavailable state and one `selection` error;
the package draws that state in place of the whole viewer, cloud slots
included. Neither is a value the host silently resets.

## Panels, Settings And History

`panel` is `projects`, `share`, `feedback`, which opens [Send feedback](./feedback.md#the-dialog), or a [command palette](./viewer-chrome-palette.md#opening) tab: `search`, `switcher`, `history`, `screens` or `actions`. Absent means closed.
`settings` is owned by the settings dialog, which sends a [signed-out reader](./product-navigation.md#signed-out-readers) to sign-in. Opening a panel or settings pushes
one entry. Moving between overlays replaces that entry. Close undoes it, so one
Back press restores the underlying viewer with its full screen, snapshot, view,
viewport, scheme, search and tags. Back and Forward re-read the complete
selection. A correction replaces the invalid address and preserves every key
owned by another surface.

Package selection proposals replace the current entry so typing search does not
create one history entry per keystroke. Opening and closing cloud overlays does
not reset package state. Alias resolution and settings query writes carry every
selection key unchanged. `thread` names the
[open thread](./screen-comments-notices.md#the-thread-address).

When the shown reference has a newer head, the commit and the selection stay,
and the bar offers the head, as [The newest commit](./viewer-chrome-live-stage.md#the-newest-commit)
says. At one commit, **View latest** opens the alias. The visible tab polls
the shown reference every sixty seconds; a hidden tab does not. Never move a
reader silently.

## Sharing

URLs never contain email addresses, sessions, access cookies, API keys or OAuth
tokens. Sharing changes no visibility and grants no access. Private sharing
says “Project members can open this link.” Public sharing says “Anyone with the
link can view.” That includes a [signed-out reader](./product-navigation.md#signed-out-readers).

Share copies the project or the reference that the address names, with the
workspace and project slugs current at that moment. The link names a commit
only when the address names a commit, a publication or a build. Renaming
either subject retains its old claim, so an already-copied link still resolves
and the app replaces it with both current slugs without changing the
reference, the commit or the selection. Share does not call `getShareLink`,
whose link names a publication.

The link carries only the entry path, `viewport=desktop|mobile`, `scheme` and
an open `thread`. Search, tags, view, snapshot, panels and settings are working
state and are not carried. For a comparison-backed publication, Share may offer
a screen that `listScreens` lists and its single viewport/scheme view. A view
sandbox has no screen list, so its link carries the selected screen and view as
the address names them. The link names `viewport=desktop` or `viewport=mobile`
for a single viewport and no viewport for Both. So the recipient opens the
sender's viewport: a link without a viewport opens on Both, the default.

Under the dark scheme, the package shows the light view of a screen that
has no dark view. This doc calls that the light fallback. When the selected
viewport has no dark view of a screen, or neither viewport has one under Both,
Share still offers that screen. Its link names the light view with
`scheme=light`. Decision: Share links the light view rather than hiding the
screen or requiring the sender to switch to the light scheme, because the
viewer already shows that screen. The copied link and the sender's address
differ only by transient panel state, working-state fields that Share does not
carry and, for a light fallback, `scheme=light` in place of the sender's dark
scheme.

For a current-only publication, `listScreens` returns `operation-unavailable`.
Share must therefore omit the package-selected screen and copy the link of the
whole catalogue; it must not fail the whole panel, claim that the publication
has no screens, or erase the package selection.
