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
- The rules of the local screens have logic tests under `src/_tests_/local/`.
  `start-rule.test.ts` covers the start of `/dashboard` and of `/local`, also
  with repositories that list no checkout, and the checkout that a repository
  opens. `add-flow.test.ts` covers what each folder read and each add leads
  to, with the cause of a refused add. `host-view.test.ts` covers the words of
  the pill and of a Local row, also the Stopped row of another checkout, and
  the name and folder of a checkout. `local-rows.test.ts` covers the rows of
  the Local group and of Repositories.
  `src/_tests_/navigation/last-checkout.test.ts` covers the last checkout and
  the last checkout of each repository, until a project opens.
- The local screens are mounted in a DOM with a double of the bridge and of
  the session read. `src/_tests_/screens/local/local-page.ts` puts the page at
  an address, answers the root layout's reads, and mounts the local route.
  `src/_tests_/screens/viewer/app-page.ts` puts the page on the app's origin
  before any product module loads. `first-run-page.ts` puts the page at
  `/local` for the next two files. `local-first-run.test.ts` covers `/local`:
  the first run, the way to `/dashboard`, and the folders that do not add.
  `local-add-steps.test.ts` covers the steps of an add: one history entry for
  each step, Back and Forward between two entries that keep the router's id,
  a step that stays on its entry after the router writes its own state over
  it, the Config path of each folder's step, the step that an add from
  another page enters by its address, and a step's address from an earlier
  page load, which shows what `/local` shows with no step.
  `configuration-step.test.ts` covers the configuration step: the exact found
  path and the trimmed typed text that **Open** sends, and the field error of
  a path that the checkout does not track. `local-viewer.test.ts` covers the pill,
  the stage and **Try again**, the switcher with the Enter keys of its Current
  row, Repositories, More, and **Sign in** at a second checkout, which keeps
  the window's verifier and returns to that checkout.
  `src/_tests_/screens/app/desktop-home.test.ts` covers the start of
  `/dashboard` in the desktop app.
  `src/_tests_/screens/viewer/projects-add-repository.test.ts` proves that
  only the desktop app's Projects offers **Add repository**, and that its add
  asks the router to push the address that names its step. It reads the
  address that its stand-in of the router recorded, so it does not prove what
  the real router does with it. The case of `local-add-steps.test.ts` with an
  earlier page load proves that an old step's address names no step.
