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
