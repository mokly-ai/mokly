# Live catalogue evidence updates

Status: Inspect does not show the [Props section](./mokly-component-inspector-sections.md#props-section) for now, so no reader can edit props. The Props section item (`plans/follow-ups/show-props-section-in-inspect.md`) shows it again.

## Revisions and publication

Serve has one update model: the publications and the event stream of the
[Serve update rules](./mokly-shell-delivery.md#updates-in-serve). There is no
separate content or evidence version: a source edit and a usage completion
publish the same way, and the shell decides per frame through each view's
`documentKey` in the refreshed details.

Evidence travels only in the index and in the detail files. The index
carries `changesStatus`, each entry's `changes`, each view's `comparison`,
and `removedEntries`; a detail file carries the per-view usage, resource
evidence, direct reasons and workspace of each of its entries, and the usage
lists of its family. There is no evidence route per view or per
navigation state, and a shell page is never fetched as evidence: the stub
holds no data. A completed on-demand render reaches the shell as a
publication whose refreshed detail carries that view's usage as `ready`. A
temporary prop preview of the component controls contract uses the usage
records of its own render response and never enters a detail.
An included entry's detail carries direct `reasons` in the review v8 shape while Changes is ready, independently of workspace readiness.

Document responses do not wait for evidence publication. Completed routes
coalesce into publications of ready or unavailable usage, and a route with no
detail views publishes nothing. Closing Serve stops new publications. A page
or Markdown render does not raise the revision only because its document
completed.
A completion that changes no detail publishes nothing, but its route still
counts as completed. Its current revision and live render validity stay intact.
After a rebuild, ready usage reused for an equal `documentKey` is already
recorded as complete. Its later completion publishes no revision, unless a
frame probe verdict of a host origin changes its usage under the
[on-demand usage rules](./mokly-on-demand.md#startup-and-completeness).

A reconnecting shell catches up at once through the message that the event
stream writes on every new connection. The stream exists only in Serve.

## Browser adoption

The shell adopts a publication under the
[Serve update rules](./mokly-shell-delivery.md#updates-in-serve); the page
never reloads for it. During and after adoption the shell keeps the navigation
tree, the All/Changes buttons, the mounted preview frames, the filter, search
text, section and folder disclosure, focus, an open catalogue, and scroll
positions. It updates the Changes count and status, the changed-entry marks,
and the removed rows from the same state: retained removed rows keep their
identity, and additions and removals follow the canonical server order after
the current tree. Removed rows of every kind appear only in Changes.

A frame whose `documentKey` in the refreshed details is unchanged keeps its
document, scroll, and selection. A removed entry's historical file is fetched
from the generation the refreshed index names; a record absent from the
refreshed index shows the missing state.

Changes `preparing`, loading, and empty or unavailable states use the
catalogue states of the
[navigation design](./mokly-shell-design-navigation.md#catalogue-panel);
`preparing` precedes loading only in a per-commit rebuild. A status-only
publication replaces the count slot and the message of a selected Changes
filter without touching the tree, the current documents, or the focused
control; the tree stays `aria-busy` while a working state is selected.
Adoption never runs destination-reveal recovery: a search may hide the current
entry and its folder may be collapsed on purpose, and an update cannot clear
that search, open the disclosure, or scroll the route into view. Explicit
navigation still reveals its destination under the normal rules.

The shell opens one `EventSource` on `/mokly-viewer/events` when the index
carries `live`. Abort and page exit close it and any refresh in flight. `EventSource` is
an optional browser facility: when it is missing, denied, or throws, the shell
still renders the catalogue, reports the transport failure as a browser
warning, and leaves only live updates unavailable; a page load fetches the
current state.

## Navigation races

In-shell navigation commits the route from the installed index at once and
fetches the destination's family files. It announces its pending and settled
state. A refresh waits for
pending navigation. It discards detail responses that the current route does
not need and fetches the current destination's details. A refresh and a
navigation adopt the same index and route details, so no detail can disagree
with the index. A same-document history action or a sibling-variant navigation
cancels only obsolete requests and releases a refresh waiting on them. Sibling
variants share their family file, held or pending, at the same revision.
Only the current navigation commits.

## Workspace evidence

A screen or component file carries its usage lists, and its entries carry
their workspace, only while every input of the lists is proven. Pending or
unavailable consumer usage cannot prove a complete
Used by list. An absent workspace shows "Usage is unavailable until the
catalogue has been checked." and never shows a zero-consumer result. Serve
gives the lists back in the revision in which every input is proven again.
While Changes is ready, those lists carry the comparison fields of its
accepted result. When Serve cannot project those fields, for example because a
read of base usage fails, that revision publishes Changes `unavailable` with
the recovered usage. Serve reports that error as the diagnostic of the
unavailable Changes result. The
[on-demand usage rules](./mokly-on-demand.md#startup-and-completeness) say how
long the usage of a view stays `unavailable`.

Decision: Serve gives the lists back in the same render generation. Keeping
them absent until the next render generation was rejected, because Used
by would then show "Usage is unavailable until the catalogue has been
checked." after every view is `ready`. Decision: a recovery that cannot
project the comparison fields makes Changes `unavailable`. Publishing the lists
without those fields while Changes stays ready was rejected, because a reader
could then take missing comparison evidence as proof that a component has no
affected consumers.

The route details update comparison eligibility, the inspector's evidence,
and the complete Used by and Affected lists in place. A current component
variant reads its parent's lists from its family file. Only that file proves
that its lists are complete. While any route detail is in
flight Used by shows `Loading usage…` of the
[component pages contract](./mokly-component-explorer.md#catalogue-and-component-pages)
without counts,
an empty state, or rows. A failed or rejected read shows its failure copy with
retry after all route details settle. The shell never derives a list from an
incomplete record or shows a zero-consumer result it has not received.
Temporary props, the current instance selection, inspector
disclosure, highlight state, and authenticated preview documents stay intact
across an update. Updates of Used by keep matching link elements and change only
the affected sections and rows, so an update cannot interrupt a keyboard
interaction with an unchanged link. An update invalidates loaded and pending
comparisons and returns an active comparison to Current; the next explicit
selection requests comparison work against the new state, and browsing
Current makes no comparison request.

### Usage Rows

Serve and `build` write `usedBy` and `affected` as usage rows, one for each
consumer group that the viewer shows. The links of the usage evidence share a
row when every field except the view, the instance key and `direct` is equal:
`entryPath`, `entryKind`, `title`, `removed`, `comparisonEligible`, and every
field added later. A row keeps the place of its first link, the number of
distinct instances and of distinct views of its links, whether any of its
links is direct, and a view and an instance key. An affected or removed row
keeps those of its first link, and opens that view too. A current `usedBy` row
keeps those of its first instance that every viewport of its links holds, else
of its first link, so its link selects in any viewport that the reader shows.
Decision: an instance in every viewport (rejected: the first link, often one
viewport's only), because the link names no view, as the
[explorer contract](./mokly-component-explorer.md#components-in-the-screen-inspector)
says. Each count is at least 1, because a row stands for at least one
use, and the Rust readers of `mokly-model` refuse a row with a zero count. They
do not check that the rows of a list are distinct groups, because a later group
field that a lenient reader ignores could make two valid rows look equal. For `affected`, the links follow evidence order:
affected-consumer record order, then each record's evidence order. A
component variant uses its own `entryPath`; no route or saved-variant field
exists. Rows change neither Changes membership nor comparison eligibility and
rewrite no upstream evidence. Decision: one row for each group that the viewer
shows, because a component page still lists every consumer. One link for each
instance and view was rejected, because it repeats each consumer for every
instance and view, and the viewer shows only the groups.
