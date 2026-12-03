# Sidecar Fragment Markers And Slots

This page continues the [render sidecar contract](./mokly-sidecar.md). It
defines the comment markers that a fragment carries and the slot placeholders
that the sidecar renders for the slots of a JavaScript component.

## Markers In Fragments

A fragment carries the comment markers of the
[comparison contract](./mokly-comparison.md) for the component instances, slots, ignore regions, and `MockLink asChild`
controls it contains. `ReviewIgnore` writes an ignore pair; a
disabled `ReviewIgnoreScope` suppresses the pairs inside it, so no scope marker
exists. The `ignoreScope` state of the request is `enabled` or `disabled`; the
binary sends `enabled` for a component element outside every scope. The state
seeds the React scope context, so nesting across the boundary follows the
innermost scope, and the binary applies no outer scope to the fragment. A
fragment never emits `mokly-root`; the core attaches the root region of a
component page itself. Private `mokly-output` pairs locate adapter output
inside renderer wrappers and are consumed before serialization. The binary
reads markers into tree ownership, consumes the ignore and
`mokly-link` pairs, and writes the instance and slot pairs around the composed
regions under the [comparison contract](./mokly-comparison.md#markers).

## Slots For JavaScript Components

When an HTML screen passes slot content to a JavaScript component, the sidecar
renders each slot as the placeholder element
`<mokly-slot name="<slot>" token="<token>" ignore-scope="<state>"></mokly-slot>`
at the position the component renders its children, with the scope state at
that position, `enabled` or `disabled`. The binary replaces the placeholder
with the slot's HTML after the fragment returns, with the placeholder's state as
the innermost scope of that content. A placeholder that the component did not
render fails the screen with `html-slot`.
