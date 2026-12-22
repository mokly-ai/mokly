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
Welcome's modes open `app/viewer/changes/current`,
`app/viewer/changes/side-by-side`, `app/viewer/changes/overlay`,
`app/viewer/changes/difference` and `app/viewer/changes/swipe`. The
Action's Default variant opens `app/viewer/components/compare/current`,
`app/viewer/components/compare/side-by-side`,
`app/viewer/components/compare` for Overlay, and
`app/viewer/components/compare/difference`. In Side by side, the chip of the
compared frame opens its own artboard, and the other chips are depictions.
The Browse tab of a Changes artboard opens the same entry on the Browse tab:
Welcome's opens `app/viewer/overview`, and the Default variant's opens
`app/viewer/components/usage/browse`. Its Inspect tab opens the same entry
on Inspect where an artboard shows it: Welcome's opens
`app/viewer/layers/default`, the Default variant's in Current opens
`app/viewer/components/usage`, and the Default variant's in Overlay opens
`app/viewer/components/compare/props`, where Inspect shows the current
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
`app/viewer/changes/current` and Details
`app/viewer/outcomes/added/changes`. The ignored-only Welcome, in All, and
the empty Changes filter show the current version without compare modes. The
ignored-only Welcome keeps its evidence in the Browse tab, and the All filter
of the empty Changes filter opens `app/viewer/overview`.

Each comparison evidence design depicts a branch of its own. On the branch
whose changed stylesheet applies to Welcome, Matched styles and Excluded
styles open each other through the catalogue's filter, and each shows its own
compare mode: Matched in Side by side and Excluded in Current. Unresolved,
Unnamed, Excluded content only and Component with excluded styles open from
the catalogue tree. The changed page's two tabs open each other. Every other
row, tab and mode of these branches is a depiction.

| Control/context                        | Destination                                               |
| -------------------------------------- | --------------------------------------------------------- |
| Matched styles: All filter             | Excluded styles, `app/viewer/evidence/styles/excluded`    |
| Excluded styles: Changes filter        | Matched styles, `app/viewer/evidence/styles`              |
| Excluded styles: Details row           | Evidence in Browse, `app/viewer/evidence/unchanged`       |
| Changed page: Browse tab               | The page's Browse tab, `app/viewer/evidence/page/inspect` |
| Changed page's Browse tab: Changes tab | The changed page, `app/viewer/evidence/page`              |

Matched, Unresolved and Unnamed show only their changed screen in Changes. The
linked Excluded and Matched states show the same comparison details, with both
the matched and the excluded evidence, as the
[shell contract](./mokly-css-evidence-shell.md) defines. Mode destinations
without an owning mockup remain depictions, and these states add no tag
transitions. The Action branch of the [component
designs](./mokly-component-design.md#component-pages) is a branch of its own.
The Affected screens of `app/viewer/components/usage` open Welcome,
`app/viewer/components/affected`, and Details,
`app/viewer/components/affected/details`, in Side by side. Their comparison
details link the changed Action to `app/viewer/components/compare/current`,
as the comparison details of `app/viewer/components/affected/direct` do.

Tag interactions are restricted to Welcome's search states:
`app/viewer/overview`, `app/viewer/search/field` and its `closed` variant,
which enter no tag, and `app/viewer/search/tags` with its saved variants.

| Action                                 | Destination                                                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Open picker with no query              | `app/viewer/search/tags`                                                                                                 |
| Open picker with forms selected        | `app/viewer/search/tags/forms-picker`                                                                                    |
| Open picker with onboarding selected   | `app/viewer/search/tags/onboarding-picker`                                                                               |
| Close picker, or Fit on an open picker | Matching closed state: `app/viewer/search/field`, `app/viewer/search/tags/forms`, or `app/viewer/search/tags/onboarding` |
| Select an inactive forms chip          | `app/viewer/search/tags/forms`                                                                                           |
| Select an inactive onboarding chip     | `app/viewer/search/tags/onboarding`                                                                                      |
| Select the active chip again           | `app/viewer/search/field` with its empty query                                                                           |

The query, chips, filtered rows, and picker visibility must agree. Selection
closes the picker; opening it must not invent a query. Use the same mapping for
the Tags chips of the Browse tab in Welcome's search states. A filtered state
keeps its query, and an open search stays open: its Changes filter, its Inspect
and Changes tabs, Zoom in, and the close of its phone catalogue sheet are
depictions, because no artboard shows the search with them. Other subjects,
other branches, and comparison states keep non-link tag depictions. Search
typing stays a depicted input, not a form that submits or a link that pretends
to implement search.

## Related Docs

- [Design mockup links](./mokly-design-links.md)
- [Design mockup navigation links](./mokly-design-links-navigation.md)
