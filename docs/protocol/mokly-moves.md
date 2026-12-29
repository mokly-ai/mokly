# Moves

## Candidates And Uniqueness

Pairing runs once per comparison after the base and current catalogues are
both validated. The candidates are the base entries whose path names no
current entry of the same kind, and the current entries whose path names no
base entry of the same kind. A pair always joins one removed and one added
entry of the same kind. Variants pair through their parent first: when a parent
pairs, each current variant whose slug equals a base variant's slug pairs
with it, and the remaining variants of that kind continue through the signals
as ordinary candidates.

Candidate identity and variant slugs use case-folded paths. Case-only changes
are existing identities, never moves. A component parent can move only to
another component parent; component variants can move only to variants. This
does not change same-path parent/variant shape-change classification.

The signals run as passes in the order below. Within a pass, an added entry
pairs with a removed entry only when it matches exactly one removed candidate
under that signal and that removed candidate matches exactly one added
candidate. An added or removed entry that matches two or more counterparts is
ambiguous: it pairs with nothing in that pass or any later pass, and the
comparison records the diagnostic
`added <kind> <path> matches removed entries <path> and <path>; declare movedFrom to pair it`,
listing every match in UTF-16 order. Paired entries leave the candidate set
before the next pass.

For an ambiguous removed entry the symmetric diagnostic is
`removed <kind> <path> matches added entries <path> and <path>; declare movedFrom to pair it`.
List every counterpart, joined by `and`. A pass evaluates its candidate set
before accepting pairs; it does not make greedy choices after removing a pair.
Automatic same-slug variant pairs follow each accepted parent before the next
signal. An explicit variant declaration takes precedence in the declared pass.
Within each pass a proven parent claims its same-slug children before independent
variant matches or ambiguity diagnostics. Parent content equality requires a
pairing or identical view evidence for every variant, not schema and slugs alone.

## Signals

1. **Declared.** The current entry's `movedFrom` names the removed entry's
   path. This pass is exact and runs first so authors can resolve any other
   outcome.
2. **Identical content.** The normalised content of the two entries is equal
   under [normalisation](#normalisation). Repeat this pass with each new set of
   accepted pairs until it accepts no more pairs. Every iteration evaluates its
   full remaining candidate set; ambiguity is permanent across iterations.
   Recompute logical-reference signatures after accepting pairs.
3. **Same source and title.** Both entries come from the same repository
   source module and have equal titles. Documents never use this signal,
   because the file is the source.
4. **Similar content.** Documents and pages only: the
   [similarity score](#similarity) is at least `0.5`, and the added entry's
   best-scoring removed candidate and that candidate's best-scoring added
   candidate are each other. Screens and components never use this signal,
   because shared template markup makes unrelated screens similar.

## Normalisation

Normalised content is the data the
[materiality rule](./mokly-comparison.md#materiality) of the comparison
contract compares, with every catalogue link rewritten to a logical
destination before hashing. For each view of a screen or component entry it
is the view's canonical form; for a document or page it is the canonical form
of the document per scheme; for a use case it is its ordered step
paths and step metadata; for a component parent it is its prop schema, slots,
and controls together with the pairing of every variant. A link's logical
destination is the target's current path when the target is current, the
target's paired current path when an earlier pass or iteration accepted it, and
otherwise the written path. Content is identical only when every corresponding
view or document is identical and the set of views is the same.

The canonical form keeps real URLs separately for resource traversal and CSS
selector matching. Link canonicalization changes equality
material only; it never changes captured documents or the selector matching tree.
Resource references compare by their resolved catalogue route, with query
and fragment retained. Relative spelling and directory depth are not material,
also in a [`srcdoc` document](./mokly-comparison-tree.md#srcdoc-documents).
During candidate matching, bundled stylesheets, assets and the document
resources of the closure at different routes can use equal content digests; same-route resources keep
route identity. CSS digests resolve their URL tokens recursively. Accepted entry
moves map the routes of root-module stylesheets and of assets whose source files
lie under corresponding source directories. Document resources map by their
source-relative reference.
Compare the mapped bytes as well; CSS compares bytes after resolving its URLs
through the same resource map. Equal moved resources suppress current
rendered-resource evidence. A different image or stylesheet stays
resource evidence under the ordinary attribution rules. A per-view byte proof
requires both corresponding references, so an unrelated equal file cannot hide
an edit. These aliases affect comparison only, never Serve or snapshot routes.

Two frames or stylesheets with equal bytes write the same addresses. So the
files that both name by one address correspond, and each such pair needs the
proof. A file can correspond to more than one file. When the bytes of two
corresponding frames or stylesheets differ, a file that has no other counterpart
corresponds to the file behind its own address.

The evidence of a paired entry compares the two files at each place. A different
image or document is resource evidence for the entry or the component that loads
it there. A different stylesheet lists its changed rules only in the frames, or
the view, that load it there, also through an import. A `srcdoc` frame is a
separate document from the frame that holds it. The matching reads the documents
of both views at the place together. A load that corresponds to other files
never compares its file with its own path, and the comparison does not read that
path for it. A load that corresponds to no file compares its file with its own
path in the other commit, also when another load of the same file has a
counterpart.

Views are identical only when the other view loads equal bytes for each file
that only one view loads. For this proof, such a file never compares with its
own path in the other commit, because the other view does not load that path. A
file that cannot be read gets no counterpart from an address. A speculative hint
inside a frame is no evidence, so its file needs no counterpart.

An identical-content move needs the known bytes of each file that either view
loads, also of a file that keeps its path. A view with an
[unavailable base resource](./mokly-comparison.md#resources) never proves one.
Another signal can still pair the two entries. The file then gives the pair no
reason.

Inventoried source paths relocated under accepted defining-module moves also
share logical identity for ownership metadata. Confined base and head reads
must prove equal bytes before their relocation loses dependency evidence; edits
keep that evidence. Missing source proof never suppresses a dependency reason.

Reviewable references use the same paired identities: flow steps, memberships,
variant parents and component usage.

## Similarity

Similarity uses author content, never the rendered document template. A
Markdown document uses its body after the BOM and front matter are removed.
Head bodies come from the working tree; base bodies come from regular,
inventoried source files at the base commit, read from Git blobs. They are
private and never enter a public artifact. Unavailable source content supplies
no similarity evidence; there is no fallback to rendered HTML or a later
generation.

A page uses text from the body of its light-scheme canonical form. Block elements and `br` end a line; table cells separate text with a
space. Inline source whitespace collapses to one space, while `pre` keeps line
breaks. Trim lines and omit empty lines. Exclude head, script, style, template,
noscript, `hidden` and `aria-hidden="true"` subtrees. This static text rule needs
no browser, CSS evaluation or shared head markup. Changed tags or attributes
still count in ordinary material classification, but cannot inflate similarity.

Remove trailing whitespace and unify LF/CRLF. With `shared` the multiset
intersection of the two line lists, the score is
`2 × shared ÷ (linesBefore + linesAfter)`. The threshold is `0.5`, inclusive.
An LF or CRLF terminates a line without adding an extra trailing empty line;
interior empty Markdown lines count. Empty or unavailable author content cannot
justify a similar-content pair. Ties at or above the threshold make each tied
side ambiguous, even when only one edge would otherwise be mutual.

## Declared Moves

A screen, page, use case, component, or variant declares `movedFrom` in its
definition; a document declares it in front matter. The value is a complete
path. Build validation rejects a value outside the path grammar, a value equal
to the entry's own path, a value that names a current entry, and the same
value on two current entries, under the
[entry module diagnostics](./mokly-entry-modules.md#diagnostics). Pairing
rejects nothing: a `movedFrom` that names no removed base entry of the same
kind leaves the entry `added` and records the comparison diagnostic
`<path>: movedFrom <path> matched no removed base entry of kind <kind>`.
A nonmatching declaration excludes that added entry from later signals.
A declaration may be removed once the base branch contains the move; keeping
it is harmless, because it names no removed entry.

## Result

The review result and the public read model carry `previousPath` on every
paired current entry; the field is absent on unpaired entries. A paired
entry's `changes.kind` follows the ordinary classification of its comparison
with the paired base entry: `unmodified` when nothing material or
reviewable differs, otherwise `changed`. A paired entry is `included` in
Changes even when unmodified, so a pure move is visible, and the
[Changes count](./mokly-catalogue-changes.md#changes-count) counts it under
`moved`. The paired base entry is not
removed: no removed record, removed preview, or removed row is produced for it.
A paired entry's comparison, previous version, and per-view evidence use the
paired base entry's documents as the before side. The
[branch-point lookup](./mokly-branch-point-lookup.md) owns shell reference,
counterpart and parent resolution, including supplied-input pairing.

Review v8 contains screen, component and use-case records only.
Each moved record carries `previousPath`; a pure move has an explicit empty
`ReviewEntry.reasons` list. Page/document membership and prior paths belong to
the catalogue snapshot and read model, not synthetic visual review records.
The comparison keeps its pairing,
`{ moves: { kind, path, previousPath }[], diagnostics: string[] }`, for all
kinds; the terminal's `moved` count and the exact diagnostics come from it. Serve reports each diagnostic through its terminal
reporter when the classification generation is accepted. Superseded generations
stay silent. `build` and `publish` report them during comparison. Plain
mode writes the exact diagnostic and a newline; rich mode uses the bounded
diagnostic presentation of [terminal output](./mokly-terminal-output.md).
They are not fields of the review result, the index, or the details. A build without
Changes publishes no inferred or authored `previousPath`.

Complete and selected comparisons keep each side's actual spelling and source
documents. Group each compared view with the same side of its variant pair:
current views use the current variant path; base-only views use the
base variant path. Keep the union of viewports and schemes when a move
adds or removes views. A moved component variant groups beneath its current
parent; a removed variant stays with its base parent. A removed parent can therefore
have an empty historical variant group after all its variants pair elsewhere.
The index and detail readers accept that removed parent with zero
variants and keep its removal row; they must not restore the moved variants
under it or omit the parent. A current variant requires a current parent; a
parent needs no variant.
Affected-consumer evidence keeps each side's context and chain paths. Its
canonical consumer and changed-component identity use the accepted current path.

The viewer labels a paired entry `Moved` in Changes rows, and a paired variant
in the Variants list of the
[Browse tab](./mokly-component-inspector-design.md#browse) under Changes, and
in details, and shows the previous path in details; the
[variant navigation](./mokly-variant-navigation.md)
and [catalogue changes](./mokly-catalogue-changes.md) contracts own the rows.
Mokly Cloud may use `previousPath` to move comment anchors on publish; that is
outside this repository.

## Links

A link to a path that names no current entry is `unknown-link-target` unless a
validated map knows its current destination. `build` and Serve's first
generation use only the current catalogue's authored `movedFrom` hints. They
do not infer moves from incomplete output or render the base solely to improve
a failed link diagnostic.

After comparison accepts both catalogues and its pairs, on-demand and
temporary-props renders in that same generation also receive those pairs. Accepted pairs take precedence over authored hints. The destination must
still name a current entry of the paired kind. Runtime replacement and unavailable
comparison evidence clear the accepted map; a mismatched generation is rejected.

A known prior path reports `moved-link-target` with the new path under the
[path diagnostics](./mokly-paths.md#diagnostics). If neither map knows it, the
failure stays `unknown-link-target`. Links never follow a move automatically.

## Related Docs

- [Paths, roots, and identity](./mokly-paths.md)
- [Entry modules](./mokly-entry-modules.md)
- [Markdown documents](./mokly-documents.md)
- [Changes and screen comparisons](./mokly-changes.md)
- [Catalogue change metadata](./mokly-catalogue-changes.md)
- [Removed content previews](./mokly-removed-previews.md)
