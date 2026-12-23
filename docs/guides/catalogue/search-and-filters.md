---
title: "Search and filters"
description: "Narrow the catalogue to the screens you mean."
section: "catalogue"
order: 2
---

## Search the tree

Press the search icon at the top of the catalogue, or press `⌘K`, `Ctrl+K` or
`/`, and type to narrow the navigation tree. Close the search, or press Escape
in it, to clear it and see the whole tree again. An entry matches when
the text you type appears, ignoring letter case, in its path, its title, one
of its tags, the name of the Storybook story that its page renders, or the
title of a folder that contains it. A matching variant keeps its parent's row
in the tree. Open the variant from the Browse tab's **Variants** list. A
folder hidden by its folder record stays out of the results. The
[navigation reference](/docs/reference/navigation/) links to the complete rule.

Outside Changes, `n` and Shift+N open the next and the previous entry that
the tree shows, as [Keyboard shortcuts](/docs/catalogue/keyboard-shortcuts/) explains.
Slash follows the Single-key shortcuts switch.

## Search by tag

A `tag:` term narrows the tree to the entries carrying that tag:

```text
tag:forms
```

You rarely type it: the field has a tag picker that enters the term for you,
and the tags that the Browse tab lists for an entry are chips that do the
same.

## All and Changes

Two filters sit above the tree. All is the whole catalogue. Changes is the
entries that changed or moved since the branch point your configuration names.
Shift+C switches between them.

Changes is calculated in the background. Until it is ready, the filter shows a
spinner rather than a count, and selecting it shows a loading tree without
moving the tabs. When the calculation cannot complete, the filter says so
explicitly instead of showing a zero, and a completed empty result shows zero.

## What survives a reload

Editing the search or the filter reveals the matches you are looking for.
While Changes is active, moving to another entry keeps the folders you
collapsed and opens only the path to where you arrived. Clearing the search
and the filter restores the disclosures you had before, except for the path to
the entry you navigated to. A breadcrumb that opens a folder in the tree
clears a search or Changes filter only when it would hide that folder.
