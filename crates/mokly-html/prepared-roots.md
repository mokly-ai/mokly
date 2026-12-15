# mokly-html prepared roots and root requests

This page is part of the [`mokly-html` README](./README.md). It holds the
guidance on the own root that a Serve background view prepares before
composition. The first section covers the prepared root and the root request
builders that every path shares. The last sections cover the eligibility rule
and the trait defaults of a custom composer. The [Key Code](#key-code) list
names the entry points of these parts.

## Prepared roots

`Composer::prepare_root` prepares the own root of a Serve background view whose
lookup missed, before any tree work. `HtmlComposer` prepares only a screen, component, or
page without an HTML template or saved slot fragments. It requests that root
fragment once. An opaque `PreparedRoot` keeps the start state, the exact
`FragmentRequest`, and the one result, a fragment or an error, and no parsed
tree. `Composer::compose_prepared` starts from that state and gives the kept
result to the root call, so composition never requests that root again.
`compose` and `prepare_root` share one start builder. They and
`Composer::record_served` share one root request builder, so each path builds
the same request.

## Eligibility

`Composer::can_prepare_root` answers whether `prepare_root` can prepare one
entry. Serve asks it when the lookup of a background view misses, to decide
whether that miss prepares its own root and can hand off. It reads only the
prepared catalogue and the entry. It takes no
`ComposeRequest`, requests no fragment, and performs no IO. `HtmlComposer`
applies the same pure rule that `prepare_root` checks first. So `prepare_root`
prepares nothing for an entry that answers `false`.

## Trait defaults

The trait default of `can_prepare_root` answers `false`, so the misses of a
custom composer render without a prepared root and never hand off, unless it
overrides that method. The trait
default of `prepare_root` prepares nothing. The trait default of
`compose_prepared` returns an internal error, because only `HtmlComposer`
builds a `PreparedRoot`. `PreparedRoot::into_ready` returns a failed root's
composition error. `PreparedRoot::input_bytes` and `PreparedRoot::fragment`
give the capacities of the kept state for its charge.

## Key Code

- [`src/prepared_root.rs`](./src/prepared_root.rs) defines `PreparedRoot`,
  the opaque start state, root request, and single result of one prepared
  root.
- [`src/compose_start.rs`](./src/compose_start.rs) defines the crate-private
  `Start`, the start state that `compose` and `prepare_root` share. Its
  `Start::eligible` holds the one rule that `HtmlComposer::can_prepare_root`
  and `PreparedRoot::prepare` apply.
- [`src/root_context_weight.rs`](./src/root_context_weight.rs) computes the
  capacity charge of the start state and the request that a `PreparedRoot`
  keeps.
- [`src/root_inputs.rs`](./src/root_inputs.rs) and
  [`src/javascript_request.rs`](./src/javascript_request.rs) build the root
  inputs and the `FragmentRequest` once, for a fresh render, a prepared root,
  and a store-served record. A store-served record reads only the names of
  the saved slots, and it parses no saved slot HTML.
