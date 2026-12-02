# Catalogue Tree

## Shape

`tree` is one tree for the whole catalogue. The viewer derives its two sections
from it: Components shows the nodes whose subtree contains an entry of kind
`component`, pruned to those entries; Specs shows the nodes whose subtree
contains an entry of any other kind, pruned likewise. A folder holding both
kinds therefore appears in both sections with different children.

A folder node carries its resolved [title](./mokly-folders.md#titles). Its
`index` is the path of its own page when the folder has one, of any kind. That
entry is also the folder's first child node, so the viewer renders it as the
first row under the [row rules](./mokly-folders.md#rows-and-clicks). A screen
or component that is its folder's only member, where the folder has no folder
record, has no folder node: its entry node takes the folder's place. An entry
node has `children` exactly when it is a screen or component with variants,
holding those variants in authored order. An entry node never holds a folder
member. Hidden folder nodes keep `hidden: true` and normal children. Every
current entry appears once in the tree. All/search hides these subtrees and
prunes empty ancestors; Changes keeps hidden ancestry and changed rows. Each
non-variant child names its immediate parent folder; deep root paths are
invalid. Removed records cannot carry `previousPath`.

## Order

Children of a folder node follow the [order rule](./mokly-folders.md#order).
A folder node carries `order` exactly when the folder record has one; the read
model's `treeOrder` carries the top-level record's `order`.

Each section keeps the tree's order of the children that it shows. A folder's
own page stays its first child, and variants keep their authored order. Every
reader of the read model derives the same sections.

Readers reject an `order` or `treeOrder` that is not an array of nonempty
strings, names one child twice, or holds a path rather than a slug.

## Related Docs

- [Public catalogue read model](./mokly-catalogue.md)
- [Folders](./mokly-folders.md)
- [Catalogue serialization](./mokly-catalogue-serialization.md)
- [Variant navigation and Changes](./mokly-variant-navigation.md)
