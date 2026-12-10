# A guide for agents

This repository holds Mokly and Mokly Cloud. Mokly builds app-independent
static mockup catalogues, serves them for development browsing, and renders
visual comparisons. Mokly Cloud, its hosted companion, publishes the
catalogue of each branch, posts a GitHub check, and hosts the viewer. Both
parts share one Cargo workspace, one npm workspace, one `xtask`, and one gate.
[Repository layout](./docs/protocol/repository-layout.md) defines their
paths, their licenses, and the boundary between them.

The Mokly Rust core is the `mokly-*` crates under `crates/`. The
`@mokly/mokly` package, which holds the `mokly` shim, the render sidecar, and
the authoring API, is under `packages/mokly`. The `@mokly/viewer` React viewer
is under `packages/viewer`. The `@mokly/ui` shared UI package, every element
and every stylesheet of the shell, is under `packages/ui`. The `@mokly/model`
package, the catalogue rules and generated types that the frame package and
the viewer share, is under `packages/model`. The `@mokly/frame` package, the
frame adapters and the frame probe script that runs inside published pages, is
under `packages/frame`. The example catalogue, whose demo screens Mokly's
product tests use, is under `examples/basic`, the design mockups of the Browse
shell are under `docs/design`, the tooling tests and browser specs are under
`tests/`, the viewer tests are under `packages/viewer/tests`, the UI, model,
and frame package tests are under `packages/ui/tests`, `packages/model/tests`,
and `packages/frame/tests`, and the Rust verification task runner is under
`xtask/`. The protocol docs under `docs/protocol` are the spec.

The cloud Rust crates are the `mkc-*` crates under `crates/`. The Expo app,
the Electron desktop shell, and the cloud design tokens are under
`packages/app`, `packages/desktop`, and `packages/tokens`. The other cloud npm
projects are under `apps/`: the Astro site, the Cloudflare origin router, and
the mockup tooling. The cloud mockups are under `docs/mockups`, the cloud
protocol docs are under `docs/protocol/cloud`, the runbooks are under
`docs/ops`, and the infrastructure is under `infra/`. The root
`mokly.config.json` is the one catalogue of every product design: its cloud
part holds the cloud mockups, and its design part holds the design mockups.

This file holds the rules that are specific to this repository. The
always-on rules and the detailed procedures live in the shared skills from
`Firna-AI/skills`. Read the skill at the named moment instead of guessing
the rule. Rules for one application, package, or feature live in the
`README.md`, doc, or protocol doc next to the code they describe. The cloud
rules for the API types and the OpenAPI generation, `rpc-error`, the
migrations, `@firna/ui`, the Expo app, the desktop shell, the sandbox
catalogue origin, the settings dialog, and product copy live in the cloud
README files and in the cloud protocol docs under `docs/protocol/cloud`.

## Shared skills

- `finish-work`: before you say work is complete, and before you commit.
- `plans`: before you create, edit, or tick a plan under `plans/`.
- `implementation-review`: after you push, before you run or apply a
  review.
- `deterministic-tests`: when a test flakes, or when a test would assert
  elapsed time.
- `git-commit`: before and after you commit, and when you open a pull
  request.
- `git-merge`: before you merge or rebase, and after each merge commit.
- `documentation`: before you edit a `README.md`, a doc, or a protocol doc.
- `rust`: before you edit Rust under `crates/` or `xtask/`.
- `shared-types`: before you change data shared by Rust and TypeScript.
- `databases`: before you touch migrations, Diesel, or the store crates.
- `mockups`: before you create or change an entry of the example catalogue
  under `examples/basic`, a design mockup under `docs/design`, or a cloud
  mockup under `docs/mockups`.
- `product-ui`: before you implement or change a user-facing screen or
  copy.

## Communication

- Write responses, summaries, plans, and review output in Simplified
  Technical English (ASD-STE100): short sentences, one instruction per
  sentence, active voice, and simple, consistent words.
- Assume the reader has no context. Explain the codebase and feature
  context that a reader with no prior knowledge needs, and do not assume
  the reader saw earlier messages, the diff, or the plan.
- Report outcomes faithfully. Name every check that failed, was skipped, or
  could not run, with its output or the blocker.
- Ask for all decisions in one numbered message. For each decision give
  its severity and effort, the context, the impact if no action is taken,
  lettered options, and a recommended option. Do the independent work
  first, then stop and wait.
- End every task with a final report: what changed and the commit, each
  decision and its outcome, the checks that ran, anything skipped, and the
  outstanding decisions or review items that still need the user.

## Commands

- Build: `npm run build`. It builds the host native target, the UI package,
  the model package, the frame package, the viewer, and then the shim and the
  sidecar. A package build starts after the package builds whose outputs it
  reads, and it is skipped when the content of its inputs and outputs did not
  change since its last successful build. The cloud builds of the app, the site, the mockups,
  and the desktop bundle use these built workspace packages, so run it first.
- Dev server: `npm run dev` serves the example catalogue with watching. It
  runs `npm ci` and `npm run build` first when the install or the build is
  missing or out of date with `package-lock.json`. It does not rebuild after
  a source change, so run `npm run build` first.
- Cloud dev stack: `npm run dev:cloud` builds, then starts Postgres when
  none answers, the API, the catalogue server, and the app on `:8081`. The
  [local servers guide](./docs/development/cloud.md#local-servers) says
  more.
- Targeted tests: `npm test -- <file> --test-name-pattern=<regex>` for the
  Node test files under `tests/`, `packages/viewer/tests/`,
  `packages/ui/tests/`, `packages/model/tests/`, and `packages/frame/tests/`,
  `cargo nextest run -p <crate>` for one crate (`cargo test --doc -p <crate>`
  for its doc tests), and
  `npm run test:browser -- <spec> -g "<name>"` for browser specs. The npm
  commands build first. The
  [developer test commands](./docs/protocol/developer-test-commands.md)
  hold the full rules, including the raw commands that test the last build.
  `cargo nextest run -p <crate>` also runs one `mkc-` crate, whose database tests
  need Postgres. `npm run <script> --workspace @mokly-cloud/<project>` runs
  the tests of one cloud project, as its README says.
- Early check (format, lint, file length, exports, Rust):
  `cargo xtask check --suite repository`.
- Complete gate: `cargo xtask check`. It runs every suite, the cloud suites
  included. A suite fails when a tool that it needs, such as Postgres, is
  missing. A local run stops at the first failed suite. A
  [remote run](./docs/protocol/remote-verification.md) reports every failed
  suite. Rerun one failed suite with `--suite <name>`.
- Contract fixtures: `cargo xtask mokly-fixtures` regenerates the cloud
  contract fixtures from the workspace build. Commit its output when a Mokly
  change changes them, because the drift check of the gate fails until then.
  The fixtures carry a frozen viewer client, so a change that touches only
  the viewer client leaves them unchanged.
- Palette: `npm run palette:generate` writes the `@mokly/ui` theme and the
  Markdown document palette from `packages/ui/src/palette/palette.ts`. Run it
  after a palette change and commit its output, because `npm run
  palette:check` in the repository suite fails until then.
- Format: `npm run format` and `cargo fmt --all`.
- Markdown check: `npm run format:check` and
  `npm test -- tests/markdown_links.test.ts`.
- Mockup check, after you change an example entry, the example renderer, the
  example configuration, or a style that it configures: `npm run build`, then
  `npx mokly build --config examples/basic/mokly.config.json --strict --out ../../.context/example`.
  Then smoke-test the changed pages through `npm run dev`. For a design mockup
  under `docs/design`, or a `@mokly/ui` component that one renders, run the
  check that `docs/design/README.md` gives. For a cloud mockup under
  `docs/mockups`, run the check that `docs/mockups/README.md` gives.

## Repository rules

- Mokly never depends on the cloud. No `mokly-*` crate depends on an `mkc-`
  crate, and no Mokly package imports a cloud npm project under `apps/`,
  `packages/app`, `packages/desktop`, or `packages/tokens`. A
  Repository-suite check enforces both rules. The cloud may depend on Mokly,
  and it uses the workspace `@mokly/*` packages and `mokly-*` crates directly,
  not published releases.
- Every cloud crate has the `mkc-` prefix. `LICENSE` is MIT and names the
  AGPL paths: `apps/`, `packages/app/`, `packages/desktop/`,
  `packages/tokens/`, the `mkc-` crates, `docs/mockups/`, `infra/`, and
  `scripts/cloud/`. `LICENSES/AGPL-3.0-only.txt` holds the AGPL-3.0 text, and
  each Cargo or npm manifest under an AGPL path says `AGPL-3.0-only`. A new `mkc-` crate or
  cloud project follows the same rules. Every other path, the docs, the
  design mockups under `docs/design/`, and the plans included, is MIT.
- The repository gate caps changed TypeScript and JavaScript files at 300
  lines and protocol Markdown at 250 lines. The exact reviewed caps in
  `xtask/protocol-document-caps.json` and the generated files that the audit
  excludes by path are the only exceptions. Fetch `origin/main` before you
  run `cargo xtask source-file-length-lint`.
- `cargo xtask rust-file-length-lint` caps Rust files under `xtask/` and
  `crates/` at 300 lines. Every run audits every Rust file there. There is
  no override.
- `tests/markdown_links.test.ts` checks the local links and anchors in
  `AGENTS.md`, `docs/`, `plans/`, every `README.md`, and the Markdown files
  under the AGPL paths.
- Never commit build output. `mokly-static/` and every `--out` directory
  stay ignored by Git. Commit the authored specs, configuration, components,
  and CSS under `examples/basic/` and `docs/design/`.
- Do not write angle-bracket placeholders such as `<path>` in commit
  messages or pull request descriptions. Write `{path}` instead. Release
  Please copies changelog text into the release PR body and parses that
  body as HTML, so an unclosed tag stops the release. Code spans do not
  help, because the parser does not read Markdown. See
  [release recovery](./docs/protocol/npm-release-management.md#release-recovery).
- [CI test timing](./docs/protocol/ci-test-timing.md) holds the timing
  contract for the Node, browser, and Rust tests. Read it with the
  `deterministic-tests` skill.
- A protocol, architecture, or README page whose behaviour is not
  implemented yet starts with a status line. The `documentation` skill says
  what the line links and when it goes. The guides under `docs/guides` ship
  with the npm package, describe the released product, and carry no status
  line.
- When a plan records a change of a requirement, each protocol,
  architecture, or README page that describes the behaviour states the new
  behaviour at once. It does not wait for the milestone that changes the
  code. The status line of the page links the plan milestone that builds the
  change. A change of a requirement still waits for the user's answer, as
  the `documentation` skill says.
- A page names an earlier format number or a removed input only where its
  rule needs the name: a version gate that rejects the number, a
  removed-input warning, or a migration step in a guide.
- No test asserts the words of a protocol page. Tests check the code against
  its own behaviour. Guide tests compare parsed guide tables with the code.
- Files under `packages/ui` use kebab-case names, such as `top-bar.tsx`,
  which exports `TopBar`. A lint checks the rule only for the JavaScript and
  TypeScript files under `packages/ui/src` and `packages/ui/tests` and for the
  directories that hold them. The other packages keep snake_case.

## Product

- The product screens are the Browse shell. Serve, the static build, and
  React hosts render this same tree in the browser. Check the components of
  `@mokly/ui` under `packages/ui/src` before you create a component.
- Every element and every stylesheet of the shell lives in `@mokly/ui` under
  `packages/ui/src`, the theme, the layout, and the highlight mask included.
  A package component takes props in and sends callbacks out. It has no
  store, no fetch, and no history, and it never reads a frame's document.
- A viewer file composes package components only. A container under
  `packages/viewer/src` reads the store, the contexts, and the frames, and it
  passes props and callbacks to package components. It never moves the store
  down.
- A local ESLint rule under `scripts/eslint/` rejects every intrinsic JSX
  element, such as `<div>`, in `packages/viewer/src`. The viewer then renders
  only package components, fragments, providers, and portals. The rule's
  exemption list names the viewer files whose markup has not moved to the
  package yet.
- The design mockups of these screens live in `docs/design`, the design part
  of the root `mokly.config.json`. Its [README](./docs/design/README.md)
  gives their layout and their check. Design work uses
  `npm run mockups:serve`, not `npm run dev`. Build the design mockups from
  the shared design components in
  `docs/design/specs/library`. Each shared component's own styles live in
  `docs/design/design-library`. For a shared component that `@mokly/ui`
  provides, the view imports the package component and the sheet imports the
  package stylesheets of the component and of each package component that it
  renders, each by its repository path under `packages/ui/src`. Shared,
  layout, and global design styles stay in the mixed `docs/design/design*.css`
  files.
- The design mockups get no tests. A component that a design mockup renders
  gets its test with its package, or in the browser harness of the package
  components when the check needs layout. The cloud mockups under
  `docs/mockups` keep their tests.
- The cloud product screens live in the Expo app under `packages/app`, which
  hosts the workspace `@mokly/viewer`. The marketing site lives in
  `apps/site`. Their README files name the shared UI library to check first
  and the rules for their screens.

## Review focus

- App independence, generated-output safety, server and watcher lifecycle,
  comparison behaviour, and protocol alignment.
- The end-state rule: a page describes the intended behaviour only, with the
  status line of the repository rules while that behaviour is not
  implemented. The intended behaviour includes each change of a requirement
  that a plan records.
- The boundary and the license scope of the
  [repository layout](./docs/protocol/repository-layout.md): Mokly never
  depends on the cloud, and every cloud path keeps its AGPL license.
- The cloud consumers of a changed Mokly package, crate, or artifact, because
  every push to `main` deploys the cloud with that change.
- Publication files served from any origin other than the sandbox catalogue
  origin, and cloud chrome outside the viewer's slots or a reimplemented
  Browse, Changes, or catalogue tree.
- A change that adds a crate with native code or a `-sys` crate, or that
  changes a build host: check the shared-library list of each binary against
  the platform set of
  [Native Runtime Floors](./docs/protocol/npm-release.md#native-runtime-floors),
  and check that the change records the call.
- API error reasons that differ between the code,
  `docs/protocol/cloud/rest-api.md`, and the OpenAPI document. Migration
  safety: each new `down.sql` reverses its `up.sql`, and no merged migration
  changes.
- Cloud user-facing text and mockups, checked against
  `docs/protocol/cloud/product-copy.md`. Treat unnecessary explanation,
  repetition, and text that does not help the user act as contract
  violations, not style preferences.

## Status

- This project is not in production. Breaking changes are acceptable when
  they improve correctness, architecture, or product quality.
