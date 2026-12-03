# Variant Navigation And Changes

Status: The shell has no Browse tab yet, so the Variants list sits in Inspect, and Inspect alone shows the current frames while Changes holds a compare mode. [Milestone 18 of the element inspection plan](../../plans/element-inspection.md#milestone-18-browse-and-inspect-in-the-shell) adds the Browse tab.

## Navigation Rows

The catalogue tree lists no variants, in every layout and under every filter.
The Variants list of the
[Browse tab](./mokly-component-inspector-design.md#browse) is where a reader
finds and opens them:

- A parent with variants renders as an ordinary entry row, with no
  disclosure. Its row stands for its variants.
- Opening a variant marks its parent's row as the current row and opens the
  parent's ancestor folders and section.
- The parent's row carries the shared changed mark when one of its variants
  changed, as [Changes Rows](#changes-rows) defines.
- A screen or component that is its folder's own page follows the
  [folder row rules](./mokly-folders.md#rows-and-clicks).

Variants follow the shared [search rule](./mokly-folders.md#titles). A parent
stays visible while one of its variants matches. Hiding a parent hides its
row. Tag terms, Changes, and free text compose as for every other entry.

The Browse tab's Variants list names the entry, then its current variants in
authored order, then its removed variants. Each row opens or chooses that
variant. Its rows take the label and the mark of a catalogue row under the
selected filter, because the tree lists no variants:

- A changed row carries the shared changed mark: a trailing accent dot, and
  the word `Changed` for a screen reader. Under All, only a change beyond a
  move counts.
- Under Changes, a row whose entry the [move contract](./mokly-moves.md)
  pairs reads `{title} · Moved` and carries no mark.
- A removed row is labelled `{title} · Removed` and carries no mark.

On the component page, the Browse tab's
[Variants list](./mokly-component-inspector-design.md#browse) links each
sibling variant entry: a row opens the variant's own page, which selects that
variant's Light frame in the set. There is no variant query parameter. If a comparison
mode is selected, a move between the entries of one variant set keeps that mode
and, for every [compared row](./mokly-selected-comparisons.md), its comparison,
its pending work and its presented documents, because the canvas keeps the same
rows. The workspace reads this single comparison-mode state: Props stay
read-only and highlighting stays unavailable only while a
[comparison shows](./mokly-changes-controls.md#changes-tab); the Browse tab
and Inspect show the current frames, where Props edits and highlighting
works. Navigation to another section cancels every row's pending
work and discards its comparison, and a late result for a row of the earlier
section cannot replace the new section.

## Changes Rows

A variant is independently added, changed, unmodified, or removed. Material,
resource, metadata, ancestry, and `variantOf` changes mark the variant rather
than its parent. A flow propagates only from the exact changed screen path.

Changes shows the parent's row when the parent or one of its variants is in
Changes. If the parent is not itself changed, its row carries the shared
trailing change dot for its variants; it does not add a Changes row or count.
Activating the row opens the parent, never a variant. The Browse tab's
Variants list then marks each changed and removed variant, and the change
stepper steps through each changed variant in the order of that list. A variant
that the Variants list opens under Changes lands on its first changed view, as
a row does.

A variant the [move contract](./mokly-moves.md) pairs with a variant of the
base commit, directly or through its moved parent, shows its previous path in
details, like every paired entry. Under Changes, a pure move of a variant
still keeps its parent's row. Under All, a paired variant counts toward its
parent's mark only when its entry changed beyond the move, so a pure move
shows no mark.

A removed variant keeps the `variantOf`, `parentTitle`, and folder titles it
had at the base commit. Resolve its parent with the
[branch-point lookup](./mokly-branch-point-lookup.md#variant-parents).
When the result is a current parent, the removed
variant belongs to that parent: Changes shows the parent's row, and the
parent's Variants list in the Browse tab names the removed variant after its
current variants. Removed siblings keep the authored order of the base commit. The
removed variant's own page opens with that parent's workspace in Serve, the
static output, and the embedded viewer. A parent with no current variants
still shows its row under Changes. Removing both parent and variant yields one
removed entry for each.

If the lookup has no eligible parent, keep the
removed variant as one flat fallback row, because no Variants list can name
it. Its breadcrumbs still show the
folder titles of the base commit and the former parent's title; the former-parent crumb is plain
text because it has no eligible destination. Hierarchy construction removes a
row from flat fallback only after successful attachment, so every removed entry
appears exactly once.

Removed screen variants show their read-only previous version without
comparison controls. Removed component variants are eligible for comparison
with an explicit missing current side.

## View And Scheme Availability

Catalogue-wide Dark availability is true when any current or removed screen,
component, component variant, or Markdown document has a dark render; a
component parent's own views count like any other. A removed variant therefore
keeps Dark available even if no current entry uses it. Per-entry fallback still
uses the selected entry's own effective views.

## Public Viewer

The public tree carries variants as entry-node children in authored order. The
Viewer reconstructs the same parent marks, Variants lists, fallback rows,
breadcrumbs, and dark availability from current entries and
`removedEntries`. A controlled selection stays a proposal until the host
commits it; variant navigation proposes the variant's ordinary entry path.
