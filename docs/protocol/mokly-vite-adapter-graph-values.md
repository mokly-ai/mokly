# Vite Adapter Values Across Graphs

Status: A module that a Vite plugin generates, a virtual module, and a file that the export parser rejects have no declaring keys yet, so their values match their entry only in their own graph. The plugin-generated declaring exports item (`plans/follow-ups/vite-plugin-generated-declaring-exports.md`) gives them keys.

This page continues the
[Vite adapter folder graph rules](./mokly-vite-adapter-folder-graphs.md). It
defines how the copies of a registered value in two or more graphs match one
catalogue entry.

## One Entry For Each Value

A registered value is a definition that Mokly registers, or the `component`
of a stories meta. Each copy of a registered value, in each graph that loads
its module, matches the same catalogue entry. A value matches its entry by a
key: a declaring module, an export name, and a member path.

- The declaring module is the module whose own code binds the export. A file
  that only re-exports the value is not its declaring module. The defining
  module of a definition is the module whose code creates the definition.
- A file that Vite evaluates with a query, such as `?compact`, is another
  module than the same file without the query. Each such variant is its own
  declaring and defining module, so its values have their own keys. Its
  definitions keep the file as their source path, and the
  [module graph](./mokly-vite-adapter.md#module-graph) counts the file.
- The `component` of a stories meta can come from an installed package that
  Node loads. Each installed module that exports it, also inside an exported
  object, gives it a key. Node gives every graph the same copy of an installed
  module. So the component matches in each graph whose installed modules
  export that copy, also when they export it under another name. The installed
  copies of two versions of one package are two modules.
- The member path lists the own data properties that lead from the export to
  the value, at most three, such as `Close` for `Icons.Close`, or
  `meta.input.component` for the CSF Factories story `Primary`. Mokly reads
  no getter to find it.
- A value can have several keys, for example when two declaring modules
  export it. A copy matches its entry when any of its keys is also a key of
  the copy that Mokly registered. A copy of a definition also needs the same
  defining module as the registered copy, so the two files of a split stay
  two components, also when a third module exports both under one key.
- When the keys of a copy match several registered values, the copy takes the
  only one whose keys lead to no other value in the graph of the copy. When
  no value or more than one value passes this test, the copy takes the first
  match: a match of the value itself before a match of its inner `memo` or
  `forwardRef` type, then the first key in sorted order.

Each lookup that ties a value to its entry uses these keys: the `Component`
wrapper of a registered component, each definition reference in metadata or
in a link, at describe time and at render time, and the `component` of a
stories meta. For a `component`, the keys apply the
[use relation](./mokly-story-component-uses.md#story-components): a key of
the `component`, or of a component in its wrapper chain, leads to the
rendered type, or a key of the `component` leads to a component in the
wrapper chain of the rendered type. So `forwardRef(X)` does not match the
`component` `memo(X)`. A lookup reads the exports that the graph of the copy
has at the time of the lookup. So a key also counts when a story loader first
imports its declaring module, or when later code adds the own data property
that the key names. Each render uses the copy of its own graph, as each
Storybook does. The [style collection](./mokly-sidecar.md#style-collection)
of a render reads the style libraries of its own graph.

A value has no key when no export leads to it through own data properties,
for example a value from a cache or from a call at render time. Such a value
matches its entry only in the graph that registered it. Two files that one
import gives in two graphs are two modules, so their values are two
components with different keys.

Decision: the keys tie the copies of one value in every graph, so a wrapper,
a link, or a story component of another graph keeps its entry. Any key that
two copies share ties them, because a declaring module that only some graphs
load can come first in sorted order, and a match through only the first key
then fails. Rejected: a match by object, which fails across graphs, a match by
title, because two values can share a title, a key from the first module that
exports a value, because an import cycle then gives two keys, and an authoring
field for an explicit identity. Decision: a registered value whose keys lead
to no other value wins over the first match. The first match alone was
rejected, because one export can lead to another definition in each graph and
so tie a copy to the wrong entry. Decision: a member path has at most three
properties, which is the smallest depth that reaches the `component` of a meta
in every story form that Mokly reads. One or two properties were rejected,
because they miss the `component` of a CSF Factories meta.

## Related Docs

- [Vite adapter folder graphs](./mokly-vite-adapter-folder-graphs.md) and
  [graph splits](./mokly-vite-adapter-graph-splits.md)
- [Registered components](./mokly-components.md) and
  [entry modules](./mokly-entry-modules.md)
- [Story component uses](./mokly-story-component-uses.md)
