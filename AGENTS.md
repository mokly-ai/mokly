# A guide for agents

This repository holds Mokly and the public parts of Mokly Cloud. Mokly builds app-independent
static mockup catalogues, serves them for development browsing, and renders
visual comparisons. Its Rust core is the `mokly-*` crates under `crates/`, and
its npm packages are under `packages/`. Mokly Cloud, its hosted companion,
publishes the catalogue of each branch, posts a GitHub check, and hosts the
viewer. Its public crates are the `mkc-*` crates of this repository, and its
npm projects are under `apps/`, `packages/app`, `packages/desktop`, and
`packages/tokens`. The cloud backend is closed source. The private
`mokly-ai/mokly-cloud` holds the server, the storage, the builds, and the
operations, and it builds on one pinned commit of this repository. This public
repository, `mokly-ai/mokly`, holds Mokly, the cloud frontends, and the public
API contract.
[Repository layout](./docs/protocol/repository-layout.md) gives the rules that
sort each path into a repository, the license of each path, and the boundary in
both directions. `scripts/split/public-paths.txt` lists every public path. The
protocol docs under `docs/protocol` are the spec.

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
- Cloud dev stack: the private checkout holds the local cloud stack of the
  API, the catalogue server, and the app. The private developer guide
  (`docs/development/cloud.md#local-servers`) gives its commands.
- Targeted tests: `npm test -- <file> --test-name-pattern=<regex>` for the
  Node test files under `tests/`, `packages/viewer/tests/`,
  `packages/ui/tests/`, `packages/model/tests/`, and `packages/frame/tests/`,
  `cargo nextest run -p <crate>` for one crate (`cargo test --doc -p <crate>`
  for its doc tests), and
  `npm run test:browser -- <spec> -g "<name>"` for browser specs. The npm
  commands build first. The
  [developer test commands](./docs/protocol/developer-test-commands.md)
  hold the full rules, including the raw commands that test the last build.
  `cargo nextest run -p <crate>` also runs one public `mkc-` crate. The
  private task runner guide (`crates/mkc-xtask/README.md`) gives the runs of
  the private `mkc-` crates, whose database tests need Postgres.
  `npm run <script> --workspace @mokly-cloud/<project>` runs the tests of one
  public cloud project, as its README says.
- Typecheck: `npm run build`, then `npm run typecheck:fast` and
  `npm run cloud:typecheck`. The first checks the Mokly projects, the tests
  under `tests/` included. The second checks the public cloud projects. Run
  both, because the cloud projects type check against the built Mokly
  packages. The private suites type check the private projects:
  `cloud-app-browser` the app browser tests, and `cloud-origin-router` the
  origin router.
- Early check (format, lint, file length, exports, Rust):
  `cargo xtask check --suite repository`.
- Complete gate: run it in CI, not locally. It takes about 10 minutes there,
  it also covers macOS and Windows, and it reports every failed suite.
  - Commit and push the branch. Then run
    `gh workflow run ci.yml --ref "$(git branch --show-current)"`.
  - Wait for the result with `scripts/ci-wait.sh` of the `finish-work` skill.
    A passed run of the last commit is the complete gate run of that skill.
  - Do not start a run when the branch has an open pull request. Each push
    already runs the same jobs there.
- Local gate: `cargo xtask check` runs every public suite, the public
  cloud suites included. Use it only when CI cannot run. A suite
  fails when a tool that it needs is missing. A local run stops at the first
  failed suite. A [remote run](./docs/protocol/remote-verification.md)
  cannot start, because no Testbox runner exists. Rerun one failed suite with `--suite <name>`.
  The private repository runs its own gate, `cargo mkc-xtask check`. The
  private task runner guide (`crates/mkc-xtask/README.md`) names its suites
  and commands, such as `cargo mkc-xtask migration-immutability` and
  `cargo mkc-xtask stripe-catalogue`.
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
  Repository-suite check enforces both rules. The cloud may depend on Mokly.
  The public cloud frontends use the workspace `@mokly/*` packages and
  `mokly-*` crates directly, not published releases. The private repository
  uses one pinned public commit.
- No public path depends on, imports, builds from, or reads a private path.
  `scripts/split/public-paths.txt` is the exact list of the public paths, one
  glob a line, and
  [Repository layout](./docs/protocol/repository-layout.md#directories) gives
  the rules of the sort. Every path that no glob matches is private, so a new
  public file needs a glob in that list in the same change. A new package, a
  new `mkc-` crate, a new folder under `apps/`, and a new page under
  `docs/protocol/cloud/`, `docs/architecture/`, or `docs/development/` stay
  private until a glob names them. A glob covers a prefix only when every file
  under it is public.
- Each new page states the requirements of one repository only. The rules
  that public code meets go on a public page. The rules that only the private
  server, its storage, its workers, or its operations meet go on a private
  page, which links the public page. A public file names a private page, a
  plan, or a follow-up item in plain text: the link text, then its path from
  the repository root in a code span, with the anchor, such as Magic links
  (`docs/protocol/cloud/auth-sessions-server.md#magic-links`).
- Every merge to `main` is public. A sensitive backend feature goes to the
  private `mokly-ai/mokly-cloud`, never to this repository.
- A change often needs work in both repositories. Before you plan or make a
  change, find what it needs in this repository and in the private
  `mokly-ai/mokly-cloud`. Check the private consumers of each public crate,
  package, contract, and page that the change touches, and the private half of
  a cloud feature. Open a pull request in each repository that needs a change.
  Each pull request gets its own workspace, so open the private pull request
  from a new workspace of `mokly-ai/mokly-cloud`, nested under the current
  workspace. The public pull request merges first, and the private pull
  request moves the pin past it. When you cannot reach the other repository,
  name the change that it needs in the final report.
- A public change needs a private half when the private build or the private
  tests fail at its commit, or when the change does not work without private
  code. Never merge such a public pull request alone. Merge it only when the
  private pull request is open, its CI passes with the pin at the head of the
  public pull request, and it needs no more work. Then merge the two pull
  requests one directly after the other: merge the public pull request, move
  the private pin to its merge commit, and merge the private pull request
  when its CI passes. A follow-up item can hold only a private half that the
  private build and the private tests do not need.
- When the private build fails at a public commit because another public
  change has no merged private half, do not work around it. Stop, and report
  the public pull request without its private half and the private branch
  that holds that half, if one exists. Wait until that private half merges.
- The follow-up items of both repositories live under `plans/follow-ups/` of
  the private `mokly-ai/mokly-cloud`. Each item names the repository that
  holds each path that it changes. An older item can name no repository. For
  such an item, `scripts/split/public-paths.txt` at the pin sorts its paths.
  `scripts/split/public-paths.txt` sorts a root file or `rules/` that both
  repositories keep as public only, so such a file can need a change in each
  repository. A public change merges first in `mokly-ai/mokly`, and its pull
  request names the item that it fixes in plain text. The private pull
  request that moves the pin past that change, or a later one, does the
  private half and deletes the item. A public branch records each new item in
  a pull request of the private repository, not under its own `plans/`.
- Every cloud crate has the `mkc-` prefix. The prefix decides neither the
  repository nor the license of a crate. The
  [license scope](./docs/protocol/repository-layout.md#license-scope) gives the
  license of each path, and `LICENSE` names the AGPL paths.
  `LICENSES/AGPL-3.0-only.txt` holds the AGPL-3.0 text, and each Cargo or npm
  manifest under an AGPL path says `AGPL-3.0-only`.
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
  depends on the cloud, no public path depends on a private path, each path
  keeps the license that the page gives it, and no sensitive backend feature
  merges into this repository.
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
