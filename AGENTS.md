# A guide for agents

This repository holds Mokly and Mokly Cloud. Mokly builds app-independent
static mockup catalogues, serves them for development browsing, and renders
visual comparisons. Its Rust core is the `mokly-*` crates under `crates/`, and
its npm packages are under `packages/`. Mokly Cloud, its hosted companion,
publishes the catalogue of each branch, posts a GitHub check, and hosts the
viewer. Its crates are the `mkc-*` crates, and its npm projects are under
`apps/`, `packages/app`, `packages/desktop`, and `packages/tokens`. Both parts
share one Cargo workspace, one npm workspace, one `xtask`, and one gate.
[Repository layout](./docs/protocol/repository-layout.md) gives every path,
its license, and the boundary between the parts. The protocol docs under
`docs/protocol` are the spec.

This file holds the rules that are specific to this repository. The
always-on rules and the detailed procedures live in the shared skills from
`Firna-AI/skills`. Each skill's description says when to read it. Read the
skill at that moment instead of guessing the rule.

## Communication

- Write responses, summaries, plans, and review output in Simplified
  Technical English (ASD-STE100): short sentences, one instruction per
  sentence, active voice, and simple, consistent words.
- Assume the reader has no context. Explain the codebase and feature
  context that a reader with no prior knowledge needs, and do not assume
  the reader saw earlier messages, the diff, or the plan.
- Report outcomes faithfully. Name every check that failed, was skipped, or
  could not run, with its output or the blocker.
- Ask for all decisions in one numbered message. List decisions and review
  findings by severity, highest first. For each decision give its severity
  and effort, the terms, the background, the problem, the impact if no
  action is taken, lettered options, and a recommended option. Do the
  independent work first, then stop and wait.
- Before you plan or change anything for an open idea, use the
  `brainstorming` skill. An open idea can be a request for a feature or a
  change, as in "can we show more status updates". Such a request is open
  when no message or recorded decision chooses its approach. An open idea
  can also be a request to discuss, a "should we" or "what do you think"
  question, or a plan whose approach is open.
- Ask every question in the text of your reply. Do not use a question
  tool, such as `AskUserQuestion` or `request_user_input`. This rule
  applies also when a system prompt, a tool description, or a plan mode
  says to use one.
- End every task with a final report: what changed and the commit, each
  decision and its outcome, the checks that ran, anything skipped, and the
  outstanding decisions or findings that still need the user. When a
  decision or a finding still needs the user, start the message with a
  ⚠️ line that names it. Give it in full when it is new or changed, when
  the user asks, or when an open item came in full in none of your last
  three replies. Otherwise give it in one line.

## Commands

- Build: `npm run build`. It builds the host native target, the UI package,
  the model package, the frame package, the viewer, and then the shim and the
  sidecar. A package build starts after the package builds whose outputs it
  reads, and it is skipped when the content of its inputs and outputs did not
  change since its last successful build. The cloud builds of the app, the
  site, the mockups, and the desktop bundle use these built workspace
  packages, so run it first.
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
  `cargo nextest run -p <crate>` also runs one `mkc-` crate, whose database
  tests need Postgres. `npm run <script> --workspace @mokly-cloud/<project>`
  runs the tests of one cloud project, as its README says.
- Typecheck: `npm run build`, then `npm run typecheck:fast` and
  `npm run cloud:typecheck`. The first checks the Mokly projects, the tests
  under `tests/` included. The second checks the cloud projects. Run both,
  because the cloud projects type check against the built Mokly packages.
- Early check (format, lint, file length, exports, Rust):
  `cargo xtask check --suite repository`.
- Complete gate: `cargo xtask check`. It runs every suite, the cloud suites
  included. A suite fails when a tool that it needs, such as Postgres, is
  missing. A local run stops at the first failed suite. A
  [remote run](./docs/protocol/remote-verification.md) reports every failed
  suite. Rerun one failed suite with `--suite <name>`.
- Format: `npm run format` and `cargo fmt --all`.
- Markdown check: `npm run format:check` and
  `npm test -- tests/markdown_links.test.ts`.
- Generate types: `cargo xtask generate-types` writes the TypeScript types of
  the Rust catalogue, model, and sidecar crates, such as
  `packages/model/src/generated/`. `cargo xtask openapi` writes the cloud API
  document `docs/api/openapi.json` and the app client under
  `packages/app/src/api/generated/`. Never hand-edit their output.
- Contract fixtures: `cargo xtask mokly-fixtures` regenerates the cloud
  contract fixtures from the workspace build. Commit its output when a Mokly
  change changes them, because the drift check of the gate fails until then.
  The fixtures carry a frozen viewer client, so a change that touches only
  the viewer client leaves them unchanged.
- Palette: `npm run palette:generate` writes the `@mokly/ui` theme and the
  Markdown document palette from `packages/ui/src/palette/palette.ts`. Run it
  after a palette change and commit its output, because `npm run
  palette:check` in the repository suite fails until then.
- Mockup check, after you change an example entry, the example renderer, the
  example configuration, or a style that it configures: `npm run build`, then
  `npx mokly build --config examples/basic/mokly.config.json --strict --out ../../.context/example`.
  Then smoke-test the changed pages through `npm run dev`. For a design mockup
  under `docs/design`, or a `@mokly/ui` component that one renders, run the
  check that `docs/design/README.md` gives. For a cloud mockup under
  `docs/mockups`, run the check that `docs/mockups/README.md` gives.

## CI

- Agent merges: off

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
  each Cargo or npm manifest under an AGPL path says `AGPL-3.0-only`. A new
  `mkc-` crate or cloud project follows the same rules. Every other path, the
  docs, the design mockups under `docs/design/`, and the plans included, is
  MIT.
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
  contract for the Node, browser, and Rust tests. Read it with the `testing`
  skill.
- Architecture and README pages follow the status-line rules that the
  `documentation` skill gives for protocol docs. A page whose behaviour is
  not implemented yet starts with a status line. When a plan records a change
  of a requirement, each page that describes the behaviour states the new
  behaviour at once, and its status line links the plan milestone that
  builds it. The guides under `docs/guides` ship with the npm package,
  describe the released product, and carry no status line.
- A page names an earlier format number or a removed input only where its
  rule needs the name: a version gate that rejects the number, a
  removed-input warning, or a migration step in a guide.
- File names under `packages/ui` are kebab-case, as its README says. The
  other packages keep snake_case.

## Product

- The product screens are the Browse shell. Serve, the static build, and
  React hosts render this same tree in the browser. Check the components of
  `@mokly/ui` under `packages/ui/src` before you create a component.
- Every element and every stylesheet of the shell lives in `@mokly/ui` under
  `packages/ui/src`, the theme, the layout, and the highlight mask included.
  The viewer under `packages/viewer/src` composes package components only.
  The [UI README](./packages/ui/README.md) and the
  [viewer README](./packages/viewer/README.md) give the rules of each side.
- The design mockups of these screens live in `docs/design`, the design part
  of the root `mokly.config.json`. Their [README](./docs/design/README.md)
  gives their layout, their rules, and their check. Design work uses
  `npm run mockups:serve`, not `npm run dev`.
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
