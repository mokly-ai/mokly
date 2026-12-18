# CSS Attribution Membership

Continuation of [CSS Change Attribution](./mokly-css-attribution.md).

## Membership Rule

The [rule membership contract](./mokly-css-attribution-rules.md) defines
matched elements, the components a rule changes on their own pages, the
entry's own evidence, and rule identity across stylesheets. The outcome for a
view is the set of per-rule records below, each with an owner. A `matched` or
`unresolved` record whose owner is the entry makes a paired view `changed` and
gives the entry a Changes row. A record whose owner is a component is that
component's change and keeps the view's entry affected without a row of its
own. An `excluded` record changes nothing. A component-only match can change
the complete render of an affected consumer without giving that consumer a
row. A formatting-only edit has no changed rules and produces no record.
Every independent Changes signal keeps its meaning.

Rule evidence is read from linked stylesheets and owned or ownerless head
styles in the composed documents. The analysis compares delivered bytes. A link added or removed without a byte change is document material under the
[materiality rule](./mokly-comparison.md#materiality) and invents no rule.
[Token tracing](./mokly-css-token-tracing.md) also reads the readers of every
style source of the document, `style` attributes included. A reader source
gives no record of its own.
When the bytes change, reachability on either side admits both available
documents for rule matching, including a side without that link.

A variant's view states follow the matches on its own view; no synthetic
variant is created for a consumer's props. Non-CSS resources keep their
file-level attribution.

## Evidence Schema

The [comparison contract](./mokly-comparison.md#review-result-v8-and-snapshot-v4)
owns the record: `RuleEvidence` with `stylesheet`, `selector`, `status`, and
`owner`, in the `rules` list of a review view. This section states how the
analysis fills it.

- One record exists per stylesheet, changed rule, selector, and owner that
  the analysis keeps on this view. A rule with several selectors produces one
  record per selector that matched or is unresolved; a selector that matched
  nothing produces none. A rule that matches no element on either side
  produces no record. A stylesheet whose changed rules all match nothing on
  this view has one record with status `excluded`.
- `stylesheet` is the public route of the delivered stylesheet, relative to
  the artifact root, including a bundle under `static/mokly-generated/`. It never names
  a private source. An inline or head style uses the containing public
  document route; no synthetic stylesheet file is required. A traced token
  change keeps the `stylesheet` of the token change, never the stylesheet of
  a reader.
- `selector` is the serialized selector as the parser wrote it, including `&`
  before nesting substitution. A selector-less at-rule's record carries the
  at-rule name and its prelude. An excluded stylesheet's record and a
  whole-stylesheet parse failure's record carry an empty `selector`. The
  `selector` of a traced token change is a reader selector, and a `style`
  attribute reader is `[style]`, under
  [CSS token tracing](./mokly-css-token-tracing.md#evidence).
- `status` is `matched` when the selector matched an element outside ignored
  content on either side, `unresolved` for a kept construct, a
  parse failure, or an analysis failure, and `excluded` on the one record of
  a stylesheet whose changed rules all match nothing. For one selector of one
  rule and one owner on one view, `unresolved` takes precedence over
  `matched`. Records with equal selector text and different owners stay
  separate, so a component keeps its `matched` record when the entry gets an
  `unresolved` record.
- Each linked-CSS or ownerless head match belongs to the innermost physically containing component
  changed by that rule. Emit one `{ kind: "component", path }` record for
  each such owner. Emit `{ kind: "entry" }` only for matches outside every
  changed component. A selector can have component and entry records on the
  same view. Unresolved records, parse failures, and excluded records have
  only the entry owner. Both sources use the shared own-page proof and nested test under
  [style ownership](./mokly-comparison.md#style-ownership).
  A receiver can claim supplied slot content when its own pages prove the
  rule. Without that proof, the match falls back to the entry unless another
  physically containing changed component claims it.
- Trusted sidecar rules join the same unfiltered own-page proof and nested
  test as linked CSS. Equal identities join across owner sets. A nested copy
  of the same component never takes its match. Supplier input ancestry only
  decides whether a nested component can take a declared supplier's rule.
  A kept match inside the declared owner's physical region belongs to that
  owner, including supplied content. Exact-instance proof does not require
  own-page matches under [style ownership](./mokly-comparison.md#style-ownership).
  Owned, ownerless, and linked sources share the same excluded and unresolved
  record rules.
- Records of equal rules in different stylesheets stay separate records,
  because `stylesheet` differs; the rule identity joins their proof, not their
  records.

Records sort by `stylesheet`, then `selector`, then `status`, then owner kind
and path, and are unique. An empty `rules` list is omitted. A view with no
record has no kept and no excluded stylesheet evidence.

## Projection And Merging

The `rules` list of a view describes the complete composed render of that
view, affected-only consumers included. Membership reads only the records
whose owner is the entry: a view with one gives its entry a `dependency`
reason for that stylesheet under the
[component comparison schema](./mokly-component-review.md#reasons-and-secondary-evidence).
A changed component's own reason comes from kept own-page matches under
[style ownership](./mokly-comparison.md#style-ownership), never from a
consumer-only path. A variant's component reason comes only from matches that
the component keeps on that variant's own page; the variant can still have an
entry-owned record of its own.

Across the views of one entry, the shell merges records by `stylesheet` and
`selector`, with `unresolved` taking precedence, under the
[CSS evidence presentation](./mokly-css-evidence-presentation.md) contract.
One view's `excluded` record never cancels another view's `matched` record.
An entry-owned record and a component-owned record from one stylesheet
coexist on one view without turning every selector of that stylesheet into
entry evidence.

The [entry detail](./mokly-entry-details.md#entries-and-views) of a screen or
component carries each view's `rules` and `resources` records as the view's
`resourceEvidence`, and a page's detail carries the records of its one
document; the index carries none. A detail carries them only while Changes is
`ready`; pending, unavailable, and disabled states omit them. A removed
entry's detail inside a comparison generation keeps its before-side records.
The static build copies the same records. The selected comparison
of Serve never reruns the analysis and never recomputes a smaller
changed-component set from the selected entry alone.

The analysis renders no document and generates no snapshot. Every entry's
evidence uses the own-page matches of the whole catalogue. A cache eviction
changes only the time that the analysis takes, never its records. The shell's
exact text and grouping are in
[CSS evidence presentation](./mokly-css-evidence-presentation.md).

## Validation

- Every `stylesheet` names a changed public stylesheet reached on either
  side, or the containing public document of changed inline style rules. An embedded document uses its own
  tree.
- Records are sorted and unique as stated above. A stylesheet with a
  `matched` or `unresolved` record on a view has no `excluded` record on that
  view.
- A component owner names a registered component with a kept own-page match
  for that rule identity, or a kept trusted exact-instance match. Physical
  containment supplies the claim for owned, ownerless, and linked rules.
  Supplier ancestry only prevents a nested component from taking a supplier's
  own rule for content that the supplier passed into it.
- An `unresolved` record is owned by the entry.
- A record never carries a private source path or a match node.
- Serve's background classification, the selected comparison, `build`, and
  `publish` produce the same records for one view. A view's records depend on
  both sides' documents, both sides' stylesheet bytes, and the
  catalogue-wide own-page matches, not on the view's bytes alone.

## Non-goals

Do not evaluate media, container, or supports conditions, specificity,
cascade order, overrides, pixels, or screenshots. Do not infer owners from
CSS Modules, CSS-in-JS, bundle paths, or source imports. The custom-property
keep rule and token tracing are the only inheritance analyses. Token tracing
reads no scripts, so a script that reads a custom property is not a reader.
