# Story Component Uses

Status: A component that finds supplied content by identity, such as through a `Map` key, a `Set` member, or a value that two props share, does not find it yet, because Mokly copies the containers of the content. The content identity item (`plans/follow-ups/story-content-identity-keys.md`) decides how the content keeps its identity. A slot name that holds a control character other than NUL, tab, line feed, and form feed, or a Unicode noncharacter, stops the build. The slot marker item (`plans/follow-ups/slot-marker-free-text.md`) decides how the marker carries the name. A class component that reads its content outside `render`, such as in its constructor or in a later callback, renders that content outside its slot. The class initialization item (`plans/follow-ups/story-class-initialization-slots.md`) decides how each class phase gets the slots. Some components that a call returns at the top level of a repository-owned module do not keep their whole identity yet. These are a `forwardRef` component, a React class, a component that an installed package creates, and a function that the section [Rendering](#rendering) does not count as compiled. A static method of such a component gets Mokly's wrapper as `this`, so a static method that reads a private static field throws a `TypeError`. For such a function, `new X().constructor === X` is false, and `new` on such a class gives a React element, not an instance. A copy of the static fields of such a `forwardRef`, class, or installed `memo` component, such as an object spread or `hoist-non-react-statics`, misses them. A component that `require` loads under a capitalized name differs from the same component that an `import` loads. A subclass of such a class that Mokly does not compile, such as one that an installed package creates, does not render. An element of a factory component without a top-level name of its own, such as a destructured one, still has the type of a Mokly element when module-level JSX or a JSX runtime that copies the props creates it. The factory binding identity item (`plans/follow-ups/factory-binding-remaining-wrappers.md`) keeps the original object of these components.

This page continues the [instance contract](./mokly-instances.md). It defines
the uses of story components, how they render, and the slots that each use
records. The [instance id rules](./mokly-instance-ids.md) give the id of each
use, and the
[recorded props rules](./mokly-story-component-recorded-props.md) give its
props.

## Story Components

A story component is the `component` of the meta of a
[stories entry](./mokly-storybook.md#the-entry-and-its-variants), in every
[form of stories file](./mokly-storybook.md#stories-files) that Mokly reads. A
use of a story component is a rendered JSX element, in a module that Mokly
compiles with esbuild or under the [Vite adapter](./mokly-vite-adapter.md),
whose type is the component.

The wrapper chain of a component is the component and each component inside
it through `memo` and `forwardRef`, at any depth. Mokly reads a wrapper only
through its own data properties, and it stops at a proxy. An element is also
a use when the wrapper chain of its type holds the story component, or when
the wrapper chain of the story component holds its type. So `memo(Button)` is
a use of the story component `Button`, and `Body` is a use of the story
component `memo(forwardRef(Body))`. A sibling wrapper of the same inner
component is not a use, such as `forwardRef(X)` for the story component
`memo(X)`. The rule is the same in each graph and across
[folder graphs](./mokly-vite-adapter-graph-values.md#one-entry-for-each-value).
Decision: the lookup in one graph and the lookup across folder graphs apply
this one rule. A rule for each lookup was rejected, because a component could
then record a use from another folder graph and miss it in its own graph.

Each use is an instance of the stories entry under the
[instance contract](./mokly-instances.md#identity-and-scope), in the render
of a screen, a component, or a story. When the metas of several stories
entries name one component, its uses are instances of the entry whose path
sorts first in lexical order. A `defineComponent` wrapper keeps its own
instance rules, also when a meta names it. Decision: the first path gives
both sides of a comparison the same entry, and a wrapper already records its
own instance.

## Pages Of A Stories Entry

On the pages of a stories entry, a use of the entry's own story component is
not an instance. A use of another story component there is an instance, as in
a screen. Decision: such a page compares the component itself, and an
instance region would hide the component's own render edits from Changes.

## Compiled JSX Only

Mokly compiles the JSX of each repository module in development mode on both
compile paths. So each element reaches the
[JSX development shim](./mokly-sidecar.md#bundling) with its invocation
source. The shim records each use with its invocation source, and it gives
the invocation source and the `key` of an element to a `defineComponent`
wrapper under the [instance contract](./mokly-instances.md#optional-invocation-source).
Production JSX that a project's Vite plugin still emits for a repository
module reaches the same shim without invocation sources.

A repository module records uses when its JSX import source is React or an
installed JSX runtime, such as `@emotion/react`, on both compile paths. A
`@jsxImportSource` comment selects the import source. Under the
[Vite adapter](./mokly-vite-adapter.md), the setup can also select it, such as
with the `jsxImportSource` option of the Vite React plugin. The selected
runtime still creates each element and applies its styling.

An element from a `createElement` call is not a use, and neither is JSX that
an installed package ships compiled. JSX is a use also when its `key` follows a
spread, such as `<Card {...item} key={item.id} />`. Decision: only compiled JSX
gives uses, because the [JSX development shim](./mokly-sidecar.md#bundling)
sees it on both compile paths.

An element of these two kinds still becomes a use when another use receives
it as [content](#content) and Mokly [compiles](#rendering) its story component.
An element that records no use gets no instance region. So its output stays in
the comparison of the screen or the component that renders it.

An element whose type the selected runtime replaces, such as an element with
Emotion's `css` prop, records no use, also as content. Decision: such an
element records no use, because a record needs a third kind of Mokly element.
That kind waits for the user in the
replaced JSX types item (`plans/follow-ups/story-uses-with-replaced-jsx-types.md`).

## Explicit Refs

A use of a `forwardRef` component with an explicit `ref`, also inside `memo`,
records its instance and its slots as any other use does. The component
receives the `ref` unchanged. For a component that Mokly compiles, such a use
records nothing in two cases:

- Another use has the same `ref` value and equal props.
- Other code changes its props before it renders, such as with `cloneElement`.

The first answer for the props of such a use holds for the whole render,
also an answer that records nothing. An element of a class component with an
explicit `ref` records no use.

Decision: a use that Mokly cannot match to one invocation records nothing,
because a wrong instance is worse than a missing one. A missing instance keeps
its output in the comparison that contains it. A second answer in the same
render was rejected, because it would change the order of the render's hooks.

## Class Renders

Apart from an element with an explicit `ref`, a use of a class component that
Mokly compiles records its instance, whether the class supplies `render` as a
method, as a class field, or through its base class. When an instance already
has its own `render` accessor, or its own `render` that is neither
configurable nor writable, as its class fields initialize, Mokly leaves the
instance unchanged. Such an instance renders as in the product, and its use
records nothing. Decision: such a use records nothing, because Mokly cannot
replace that `render` without an error. A failed render was rejected, because
a screen that renders in the product would then fail.

## Rendering

A component that Mokly compiles keeps its own type, its static fields, and its
identity in every module, also as a use and as content. So a check such as
`child.type === Tab` holds as without Mokly. The component of a use receives
the caller's props. Each element in them keeps its type, its key, and its
props, except in the two cases below. No prop of Mokly's reaches the rendered
HTML.

Mokly compiles a component when a
[repository-owned module](./mokly-authoring.md#module-attribution-and-discovery)
defines it at its top level, under a name or as its default export, on both
compile paths. Workspace package sources count as repository-owned modules. A
top-level `let` or `var` binding, a value inside a TypeScript-only assertion
such as `as` or `satisfies`, and a top-level assignment to such a binding also
count, because the declaration keyword and type-only syntax must not change the
rendered result. Mokly also compiles a function that such a module creates
elsewhere, such as in a factory, when it holds JSX, a React call that creates
an element, or a hook call. Decision: any other function can belong to an
inline script, whose text must not change. Another form, such as a method, a class
field, an async function, or a factory's class or `forwardRef`, is not compiled.
Mokly runs installed packages as they ship, also when it bundles them.

Two kinds of element render through a Mokly element in their place:

- A supplied HTML element, and a supplied element of a component that Mokly
  does not compile, such as one from an installed package.
- Each use of a story component that Mokly does not compile.

The Mokly element has the same key and props, and a read of a static field on
its type reaches the original type. A component that checks the type of such
an element sees the Mokly element. Decision: a story component that Mokly does
not compile needs the Mokly element, because only a compiled component can
place the markers of its own output.

Decision: Mokly keeps the type of each component that it compiles. So a
parent that keeps only its `Tab` children, or clones them, renders as in the
product. A Mokly element around every use and every supplied element was
rejected, because such a parent then sees the Mokly element. One Mokly element
around the whole content was rejected, because it breaks components that read
their children, such as Radix `asChild` and `Children.toArray`. A render
through React's reconciler was rejected, because Mokly ships no private React
runtime under the [rendering boundary](./mokly-rendering.md#rendering-boundary).

## Content

The content of a use is each element in the value of one of its props, in
`children` or in another prop. The element is the whole value, or it is
inside an array, a plain object, a `Map`, or a `Set`. Each such element is an
implicit slot of the use.

The slot name is the prop name, a hyphen, and the element's `key`. An element
without a `key` uses its position in place of the key. The position is its
indexes and field names inside the value, joined with hyphens, or `0` for the
whole value. So `<Tabs><Tab key="a" /></Tabs>` gives the slot `children-a`,
and `item={{ icon: <Icon /> }}` gives `item-icon`. When two elements of one
use give one name, the later one takes the first free number from 2, such as
`children-a-2`.

A slot keeps its element in the caller's comparison, under the
[attribution rules](./mokly-component-changes.md#normalization-and-input-ownership).
A component that passes its content on to another use forwards the slot,
under the
[usage record rules](./mokly-component-usage-records.md#ownership-and-ordering).
Each prop value also stays in the use's
[recorded props](./mokly-story-component-recorded-props.md), with each element
in its canonical form and the text of the content in its order.

An implicit slot has no placement region when its element never renders, such
as when the component reads the element's props and renders their content
itself. In a view with such a slot, the use's region is
[transparent](./mokly-story-component-changes.md#transparent-regions) in the
caller's comparison.

Implicit slots belong only to the uses of a stories entry. Usage validation
still rejects an undeclared slot on an instance of every other component,
under the [usage record rules](./mokly-component-usage-records.md#validation).

Decision: each supplied element is its own slot. So every edit of the content
stays in the caller's comparison, and the component's own edits stay on its
page while its content renders in its slots. Two other rules were rejected: usage lists alone, and no instance region
for a use with content. With either, an edit of the component's own render
shows as a change of each screen that uses it. Text stays in the props,
because a slot around text changes what the component receives, such as for a
`typeof children === "string"` check.

## Content Without Slots

A stories entry can set the field
[`contentSlots`](./mokly-storybook-setup.md#globals-for-views) of its `mokly`
parameter to `false`. Each use that is an instance of the entry then gets no
implicit slots. Mokly puts no element around its content. So the component
receives each element of its content as the caller passed it. Each use keeps
its instance region and its usage record, so the component's page still lists
the screens that use it. In the caller's comparison, that region is
[transparent](./mokly-story-component-changes.md#transparent-regions).

The switch removes only the Mokly elements that the content slots of the
entry's own uses add. Two kinds of Mokly element from other story component
uses can still reach the component in its content, under the
[rendering rules](#rendering). Each kind has its own author action:

- A use of a story component that Mokly does not compile renders through its
  own Mokly element. To keep the child's type, make its story component one
  that Mokly compiles.
- A use whose stories entry keeps content slots puts a Mokly element around a
  supplied HTML element. It also puts one around a supplied element of a
  component that Mokly does not compile. Its component can pass that Mokly
  element on to a use of the entry. To keep the child's type, also set
  `contentSlots: false` on the stories entry of each component that passes it
  on.

Decision: the switch serves a component that a Mokly element in its content
breaks, such as one that keeps only its `a` children. A switch that stops the
record of each use was rejected, because the component's page then loses its
usage list.

## Recorded Props

Each use records its props under the
[story component recorded props rules](./mokly-story-component-recorded-props.md).
A use records every prop value without a failure, and each element in its
props records in its canonical form.

## Related Docs

- [Component instance identity](./mokly-instances.md)
- [Instance ids](./mokly-instance-ids.md)
- [Storybook stories](./mokly-storybook.md)
- [Storybook story setup](./mokly-storybook-setup.md)
- [Component change attribution](./mokly-component-changes.md)
- [Story component uses in Changes](./mokly-story-component-changes.md)
- [Story component recorded props](./mokly-story-component-recorded-props.md)
- [Component prop schema](./mokly-component-props.md)
