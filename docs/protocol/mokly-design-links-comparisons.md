# Design Mockup Scheme, Comparison, And Tag Links

This page is part of the [design mockup links
contract](./mokly-design-links.md). That page owns the scope, the link
behavior, and the canonical destinations of every design link.
This page lists the destinations of the scheme, comparison, stylesheet evidence,
and tag states.

## Scheme, Comparison, And Tag States

Standalone Browse owns one Appearance selector in the top bar, and no design
screen depicts a second scheme control. The Canvas screens render in Light
and in Dark instead. The outer viewer shows both rendered views of such an
entry as the [design mockup links
contract](./mokly-design-links.md#scope-and-ownership) says. A link out of a
dark fragment resolves to the target's dark fragment wherever one exists, and
every Canvas screen publishes both schemes, so no compare mode, tab or stepper
strands a reader in a light document.

The compare modes of a Changes tab open the artboard of the same entry in
each mode that an artboard shows, and a mode without one is a depiction.
Welcome's modes open `viewer-design/canvas/changes/current`,
`viewer-design/canvas/changes/side-by-side`, `viewer-design/canvas/changes/overlay`,
`viewer-design/canvas/changes/difference` and `viewer-design/canvas/changes/swipe`. The
Action's Default variant opens `viewer-design/canvas/components/compare/current`,
`viewer-design/canvas/components/compare/side-by-side`,
`viewer-design/canvas/components/compare` for Overlay, and
`viewer-design/canvas/components/compare/difference`. In Side by side, the chip of the
compared frame opens its own artboard, and the other chips are depictions.
The Browse tab of a Changes artboard opens the same entry on the Browse tab:
Welcome's opens `viewer-design/canvas/overview`, and the Default variant's opens
`viewer-design/canvas/components/usage/browse`. Its Inspect tab opens the same entry
on Inspect where an artboard shows it: Welcome's opens
`viewer-design/canvas/layers/default`, the Default variant's in Current opens
`viewer-design/canvas/components/usage`, and the Default variant's in Overlay opens
`viewer-design/canvas/components/compare/props`, where Inspect shows the current
frames and Props edits them while Overlay stays chosen. The stepper's
Previous change and Next change open the Changes artboard of the neighbouring
change in the order of the Changes filter, and a change without one is a
depiction.

Added Details shows its current version with Current alone. Removed Farewell,
Survey, Invite, Archive, and Timeline show their previous version, its loading
wait, its unavailable state with Try again, or the note in the place of a missing
view, with no compare mode and no live product destination; links inside a
previous version do nothing. The removed pages, the light-only document, the
removed variant and the removed consumer follow the same rules. The Try again
of an unavailable previous version opens the artboard that shows the same entry
while its previous version loads again, as the [loading-state
retries](./mokly-shell-design-inventory.md#loading-state-retries) say, and it is
a depiction where no artboard shows that. The Example tour offers no
compare mode. On its Browse tab, the links inside its step frames open the
artboards of the screens that they name, as each step's title does. On its
Changes tab, these links do nothing. In the comparison details of its Changes
tab, each changed step's title opens that screen on its Changes tab: Welcome
`viewer-design/canvas/changes/current` and Details
`viewer-design/canvas/outcomes/added/changes`. The ignored-only Welcome, in All, and
the empty Changes filter show the current version without compare modes. The
ignored-only Welcome keeps its evidence in the Browse tab, and the All filter
of the empty Changes filter opens `viewer-design/canvas/overview`.

Each comparison evidence design depicts a branch of its own. On the branch
whose changed stylesheet applies to Welcome, Matched styles and Excluded
styles open each other through the catalogue's filter, and each shows its own
compare mode: Matched in Side by side and Excluded in Current. Unresolved,
Unnamed, Excluded content only and Component with excluded styles open from
the catalogue tree. The changed page's two tabs open each other. Every other
row, tab and mode of these branches is a depiction.

| Control/context                        | Destination                                                         |
| -------------------------------------- | ------------------------------------------------------------------- |
| Matched styles: All filter             | Excluded styles, `viewer-design/canvas/evidence/styles/excluded`    |
| Excluded styles: Changes filter        | Matched styles, `viewer-design/canvas/evidence/styles`              |
| Excluded styles: Details row           | Evidence in Browse, `viewer-design/canvas/evidence/unchanged`       |
| Changed page: Browse tab               | The page's Browse tab, `viewer-design/canvas/evidence/page/inspect` |
| Changed page's Browse tab: Changes tab | The changed page, `viewer-design/canvas/evidence/page`              |

Matched, Unresolved and Unnamed show only their changed screen in Changes. The
linked Excluded and Matched states show the same comparison details, with both
the matched and the excluded evidence, as the
[shell contract](./mokly-css-evidence-shell.md) defines. Mode destinations
without an owning mockup remain depictions, and these states add no tag
transitions. The Action branch of the [component
designs](./mokly-component-design.md#component-pages) is a branch of its own.
The Affected screens of `viewer-design/canvas/components/usage` open Welcome,
`viewer-design/canvas/components/affected`, and Details,
`viewer-design/canvas/components/affected/details`, in Side by side. Their comparison
details link the changed Action to `viewer-design/canvas/components/compare/current`,
as the comparison details of `viewer-design/canvas/components/affected/direct` do.

Tag interactions are restricted to Welcome's search states:
`viewer-design/canvas/overview`, which enters no tag, and `viewer-design/canvas/search/tags`
with its saved variants.

| Action                                 | Destination                                                                                                                                        |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Open picker with no query              | `viewer-design/canvas/search/tags`                                                                                                                 |
| Open picker with forms selected        | `viewer-design/canvas/search/tags/forms-picker`                                                                                                    |
| Open picker with onboarding selected   | `viewer-design/canvas/search/tags/onboarding-picker`                                                                                               |
| Close picker, or Fit on an open picker | Matching closed state: `viewer-design/canvas/overview`, `viewer-design/canvas/search/tags/forms`, or `viewer-design/canvas/search/tags/onboarding` |
| Select an inactive forms chip          | `viewer-design/canvas/search/tags/forms`                                                                                                           |
| Select an inactive onboarding chip     | `viewer-design/canvas/search/tags/onboarding`                                                                                                      |
| Select the active chip again           | `viewer-design/canvas/overview` with its empty query                                                                                               |

The query, chips, filtered rows, and picker visibility must agree. Selection
closes the picker; opening it must not invent a query. Use the same mapping for
the Tags chips of the Browse tab in Welcome's search states. A filtered state
keeps its query: its Changes filter, its Inspect and Changes tabs, and Zoom in
are depictions, because no artboard shows the query with them. Other subjects,
other branches, and comparison states keep non-link tag depictions. Search
typing stays a depicted input, not a form that submits or a link that pretends
to implement search.

## Related Docs

- [Design mockup links](./mokly-design-links.md)
- [Design mockup navigation links](./mokly-design-links-navigation.md)
