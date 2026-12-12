# Boundary With The Open-Source Protocol

This page is part of the [cloud protocol docs](./README.md): which contracts
the Mokly protocol docs own, and how a cloud page uses them.

## Ownership

The Mokly protocol docs under [`docs/protocol/`](../README.md) own the
contracts for the CLI and its configuration, the build output, the artifact
inventory, the `mokly-upload.json` envelope, the catalogue index and the entry
details, and the `@mokly/viewer` and `@mokly/ui` package APIs. Docs here link
to those contracts and never restate them as if they were owned here. When the
cloud needs a change to any of them, the change updates the Mokly contract
first, in the same change or an earlier one, as the
[repository boundary](../repository-layout.md#boundary) defines.
