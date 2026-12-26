# Component Page Comparisons And Links

This continues the
[component pages contract](./mokly-component-explorer.md#catalogue-and-component-pages).
It fixes when a component page offers its compare modes, the status beside its
title, and how a link targets a component parent or a variant.

## Compare Modes

While a [comparison shows](./mokly-changes-controls.md#changes-section), each
shown frame of a compared row compares its own view, and a row that does not
compare, such as an Added one, keeps its current frames.
Sibling-mode retention, read-only Props, disabled highlighting, and response
fencing follow [variant navigation](./mokly-variant-navigation.md). A removed
component variant stays eligible with a missing current side.

Only offer the compare modes other than Current while a shown row compares: when
its shown status is Changed, or when a component variant entry's shown status is
Removed. A known selection shows Added, Changed, Removed, or Unmodified beside
its title from the shown views; several shown views follow the aggregation rule
of the [Changes screen controls](./mokly-changes-controls.md#screen-controls). A
removed variant is its own Removed entry and does not mark its surviving parent
Removed; the parent's status describes the parent only. Added and Unmodified
show only their current preview. Missing per-view evidence keeps entry-level
status and eligibility rather than implying Unmodified. Affected consumers can
stay eligible without entering Changes; temporary control edits never establish
comparison eligibility. Do not eagerly generate screenshots to decide whether
the compare modes are available.

## Links

A logical link can target a component parent or any of its variant entries by
path under the [navigation contract](./mokly-navigation.md). A link to the
parent resolves to the parent's own view in the effective viewport and theme;
a link to a variant entry resolves to that entry's own view. Variant and
Used by links are shell-owned `/view/<path>/` URLs; do not overload the
logical fragment grammar with component prop JSON or variant suffixes.
Affected-consumer destinations use the
[branch-point lookup](./mokly-branch-point-lookup.md#reference-sides) and carry
explicit comparison eligibility. An Added consumer link opens Current without
a comparison query because its view has no base side. A removed screen link opens its Removed
state, showing its [previous version](./mokly-removed-previews.md) without a
comparison query; an eligible removed component variant may request its
comparison with the missing current side. The destination validates its view
before activating a comparison query.

## Related Docs

- [Component pages and screen inspection](./mokly-component-explorer.md)
- [Variant navigation and Changes](./mokly-variant-navigation.md)
- [Changes screen controls](./mokly-changes-controls.md)
- [Mokly catalogue navigation contract](./mokly-navigation.md)
- [Branch-point entry lookup](./mokly-branch-point-lookup.md)
- [Removed content previews](./mokly-removed-previews.md)
- [Variants](./mokly-variants.md)
