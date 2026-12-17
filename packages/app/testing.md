# Testing

This is the testing guide for the [App package](./README.md).

- The logic suite is every `*.test.ts` under `src/_tests_`, at any depth, run
  with `node:test` through `tsx`; a test file mirrors the path of its subject.
  It covers the shared Rust/TypeScript `returnTo` fixture, the error decoder,
  its data parsers and form copy, session and CSRF handling, the settings
  registry and its two URL forms, the viewer selection and address grammar,
  and the contracts this package shares with the repository: the reason union
  and the parsed data reasons against the OpenAPI document, the icon
  vocabulary against the catalogue's, the desktop origin against the shared
  fixture and the OAuth scheme address against the desktop shell's own
  check, one import group per module, the no-shared-selector rule between
  `public/app.css` and the catalogue stylesheets, and every `symbol()` a
  listed protocol doc names. The screens that only the desktop shell draws are
  rendered in Node, because no browser test can load the shell's origin, and
  so is each place that draws the write-failure fragment, with its writes
  refused. The desktop connect screen is also mounted in a DOM, where a press
  refuses only the request of the control that sent it.
- The [local mode](./local-mode.md) tests run in the same suite, with a double
  of the desktop bridge. They cover the local path grammar, the bridge check,
  the local store's order of reads and host events, the project match and its
  bounded reads, the match states, and the local route: its not-found cases,
  its panel list, its one `open` call with no API read, a new viewer for a new
  serve origin, and the version failure until serve reports another origin.
  The workspace layout test shows not-found for an address under `/local`
  before a workspace screen renders. A DOM test
  mounts the `local` catalogue kind on a fake serve. It proves that the
  viewer reads serve with no credentials and addresses the frame at the serve
  origin.
