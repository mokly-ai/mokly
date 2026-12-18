# Viewer Address State

The cloud route owns the controlled selection supplied to the workspace
`@mokly/viewer` of [Viewer host](./viewer-host.md). This contract defines
immutable publication addresses, reference alias resolution, URL round trips,
panels and browser history. See
[Viewer](./viewer.md) for package loading, slots and isolation.

## Entry And Resolution

Publication path: `/:workspaceSlug/:projectSlug/publications/:publicationId`.
A publication address always shows its one publication.

| Entry          | Resolution                                                        | Retained publication context                                                           |
| -------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Publication ID | Exact `getPublication` in the authorized project                  | Its own branch and nullable originating PR                                             |
| Branch alias   | That branch's `latestPublicationId`                               | Selected ready publication; newest failed attempts stay in reference summaries/history |
| PR alias       | That PR's `latestPublicationId`, matched by admitted PR number    | Selected publication's `pullRequest`                                                   |
| Standalone     | Default branch's ready target, otherwise newest ready publication | Same immutable publication response                                                    |

Aliases are `/:workspaceSlug/:projectSlug/branches?branch=<name>` (names can
contain slashes) and
`/:workspaceSlug/:projectSlug/pull-requests/:number`. This doc calls an alias
or the project's own address `/:workspaceSlug/:projectSlug` a short address.
A short address keeps its address when it resolves: the stage shows the
publication that the table gives, and the address keeps every query key that it
has. These are the complete viewer selection, an open cloud `panel`, any
settings pane, `branch` and any key that the app does not own. Decision: a
short address keeps its address rather than being replaced with the
publication's address, so that a reader can bookmark or copy from the address
bar a link that follows its branch or pull request; a publication address pins
one publication. A short address resolves when the reader opens it, reloads it
or comes back to it with Back or Forward from another path or reference, so
each of these can show a newer ready publication. Refreshing a publication
address never changes its publication. A short address that resolves again on
the same page, such as after a plan change, shows its wait and then its answer,
as when the reader opens it. An older answer never replaces a newer one.

Without a ready target a short address shows the reference's build, its
failed newest publication or the publishing card, as
[Viewer builds](./viewer-builds.md#references-without-a-ready-publication)
orders them; a project that
cannot build keeps Set up publishing. When a build that a short address shows
publishes, the address shows the new publication and stays as it is. An agent
branch alias follows [The live stage](./viewer-chrome-agent.md#the-live-stage)
when the session list names an agent branch for the reader. The list requires
[member access](./agent-sessions.md#roles). Otherwise the ordinary branch alias
rules apply. If the list names an agent branch and its branch read fails, the
app shows the error at the branch address. Authorization uses the resolved
project UUID for both current and retired slugs.

The app reads the session list of a branch alias only where the
[configuration answer](./rest-api-surface.md#configuration-answer) says
`branchSandboxes: true`. The app reads that answer once per page load, beside
the session read, and gives it to every surface that uses it, Sign in
included. While the last read of the answer failed, a surface that uses it
reads it again when it mounts. While the answer is pending, a branch alias
waits, because an agent branch must not show the ordinary branch stage first.
Where the answer says false, has no such field, or its read failed, the branch
alias makes only the reads of the ordinary rules. Reason: ordinary branch
navigation then depends on no agent read in a deployment that runs no branch
sandboxes.

Build details are `/:workspaceSlug/:projectSlug/builds/:buildId`; that
address names no publication and carries no viewer selection keys: the route
corrects any it carries away, while `panel` and `settings` behave as on every
viewer route. Reference rows' `newestBuild` supplies the build state without a
read per row.

Reference rows carry `newestPublication` with the newest attempt's state,
admission time and head SHA. The switcher follows each paginated list that it
reads, the agent branches included, through `nextCursor`, at most 20 pages of
50 rows. A capped list says
how many rows it read and offers both ways on. Standalone entry follows the
same complete branch traversal when the default branch has no ready target.
History reads one page, as
[History And Switcher](./viewer-build-navigation.md#history-and-switcher) says.

## Selection Mapping

The address maps losslessly to the package selection:

| Package field | URL representation                                     |
| ------------- | ------------------------------------------------------ |
| `screenPath`  | `catalogueScreen`; absent maps to package `null`       |
| `snapshotId`  | `catalogueSnapshot`, only beside `catalogueScreen`     |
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
published record; that record's snapshot travels in later proposals.
Every complete `onSelectionChange` proposal is mapped back
without dropping or recreating fields.

Selected identities have a 2048 UTF-8 byte limit.
`catalogueScreen` is a complete entry path with one or more `/`-joined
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
`catalogueScreen` names it. There is no variant key.
`catalogueSnapshot` names one previous version:
the 64-character lowercase hexadecimal `snapshotId` the package publishes for a
removed record. Absent, the address names current content. Two shapes are
corrected away, keeping the rest of the address:

- a repeated, empty or otherwise malformed `catalogueSnapshot`, keeping its
  screen, and a `catalogueSnapshot` with no valid `catalogueScreen`, because
  the package answers either with its unavailable view in place of the whole
  viewer;
- a `variantId` key, keeping its `catalogueScreen`. Only the catalogue knows
  which entry a variant name became, so the cloud never composes one from the
  parent and the variant.

A well-formed snapshot is the package's to resolve, as an entry path is.

The package distinguishes a user route activation from an incompatible
controlled value supplied by the host. A package route activation proposes its
destination in one complete selection, with any filter clearing the
destination needs and All when the destination is not in Changes. A shell link
activated in Changes may also propose that destination's first changed viewport
and scheme in the same selection; the cloud writes it like any other proposal.
For an already controlled selection whose entry conflicts with its search or
tags, the package shows the destination in its stage without emitting a
replacement selection; the address therefore remains the host's requested value
while the visible filter hides it. Cloud does not guess package membership,
deep-import its normalizer or rewrite that address.

`catalogueScreen` is the only screen key because React Navigation reserves
`screen`. Cloud neither reads nor writes `screen`, so a copied address and the
package's controlled state agree. `catalogueSnapshot` takes the same prefix
rather than the package's own `snapshot`, so the two halves of one catalogue
record read as a pair beside the app's own keys.

## Validation And Screen Knowledge

Syntactically invalid optional values are replaced with defaults. Routed-entry
and snapshot membership belong to the package, whose catalogue covers screens,
components, their variants, pages, documents, use cases and removed records. The cloud's
`listScreens` response covers only API-shareable screens and therefore never
validates or rewrites `catalogueScreen` or `catalogueSnapshot`: loading, a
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

`panel` is `projects`, `switcher`, `history` or `share`; absent means closed.
`settings` is owned by the settings dialog. Opening a panel or settings pushes
one entry. Moving between overlays replaces that entry. Close undoes it, so one
Back press restores the underlying viewer with its full screen, snapshot, view,
viewport, scheme, search and tags. Back and Forward re-read the complete
selection. A correction replaces the invalid address and preserves every key
owned by another surface.

Package selection proposals replace the current entry so typing search does not
create one history entry per keystroke. Opening and closing cloud overlays does
not reset package state. Settings query writes carry every selection key
unchanged, and a resolution writes no key.

While the stage shows a publication, a visible tab asks for a newer ready
publication of its reference at once, then every sixty seconds, and again when
the tab becomes visible; a hidden tab does not ask. A pull request alias asks
its pull request. Any other address asks the branch of the shown publication.

On a short address other than an agent branch alias, when a check finds a newer
ready publication, the stage keeps the shown publication while the app reads
the newer one, and then shows it in place in one step. A failed read keeps the
shown publication without a message, and the next check tries again. The change
replaces the address without `catalogueSnapshot`, keeps every other query key
as written and adds no history entry. Reason: a newer publication can compare
against another base commit and so lack the removed record that the snapshot
names. Decision: a short address follows its reference rather than offering
View latest, because its reader asked for the newest one.

On a publication address, keep the current publication and complete selection
mounted and offer **View latest**, which opens the newer publication's address
as a new history entry. The app never moves it to a new head without that offer.

## Sharing

URLs never contain email addresses, sessions, access cookies, API keys or OAuth
tokens.
Sharing changes no visibility and grants no access. Private sharing says
“Project members can open this link.” Public sharing says “Anyone with the link
can view.”

The API mints a link with the workspace and project slugs current at that
moment. Renaming either subject retains its old claim, so an already-copied
link still resolves and the app replaces it with both current slugs without
changing publication or selection state.

`getShareLink` accepts only `catalogueScreen`,
`viewport=desktop|mobile` and `scheme`. Search, tags, view, snapshot, panels and
settings are working-state only and are not sent to that operation. For a
comparison-backed publication, Share may offer an API-validated screen and its
single viewport/scheme view. Share requests `viewport=desktop` or
`viewport=mobile` for a single viewport and no viewport for Both, which the
operation does not support. The host copies the canonical app URL that the API
returns unchanged, on every address. The recipient therefore opens the
sender's viewport: a link without a viewport opens on Both, the default.
On a short address, the copied link names the publication and the address bar
names the reference. Decision: Share copies the pinned publication link rather
than the short address, because the address bar already holds the short
address and a shared link shows the recipient what the sender saw.

Under the dark scheme, the package shows the light view of a screen that
has no dark view. This doc calls that the light fallback. When the selected
viewport has no dark view of a screen, or neither viewport has one under Both,
Share still offers that screen. Its link names the light view with
`scheme=light`. Decision: Share links the light view rather than hiding the
screen or requiring the sender to switch to the light scheme, because the
viewer already shows that screen. The copied link and the sender's address
differ only by transient panel state, working-state fields that Share does not
carry, the path and any `branch` key of a short address and, for a light
fallback, `scheme=light` in place of the sender's dark scheme.

For a current-only publication, `listScreens` and screen-specific
`getShareLink` return `operation-unavailable`. Share must therefore omit the
package-selected screen and copy the real publication-level link; it must not
call the unsupported operation, fail the whole panel, claim that the
publication has no screens, or erase the package selection.
