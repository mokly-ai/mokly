# Config path detection

Status: Active. On branch `calummoore/determining-mock-path-mfid`, no pull
request yet. The pull request that completes the work deletes this plan, as
the `plans` skill says.

The **Choose a repository** step of cloud onboarding asks for a Config path:
the repository-relative path of the Mokly JSON configuration that cloud builds
pass to `mokly --config`. Today the app pre-fills the fixed value
`mokly.config.json` and never looks at the repository. A repository that keeps
its configuration elsewhere, such as `apps/web/mokly.config.json`, gets a wrong
default, and its first cloud build fails when the reader does not notice. The
local `mokly` CLI already searches upward for `mokly.config.json`; the cloud
form has no such step.

This change detects the configuration from the chosen repository. When the
reader picks a repository, the app asks the API for the paths of the files
named `mokly.config.json` on the head of the repository's default branch. The
API reads the repository's Git tree through the GitHub App, which already holds
Contents read. The form fills the field with the best match, offers the other
matches, and keeps `mokly.config.json` when nothing is found or the read fails.
The change does not cover the **Publish with the CLI** form, whose typed
repository the App may not be able to read, and it does not change the API
rule that a config path is a required input with no API default.

Contract owners:

- [Platform model](../docs/protocol/cloud/platform-model.md#projects-and-visibility),
  the config path rules.
- [GitHub App](../docs/protocol/cloud/github-app.md), the repository reads.
- [REST API](../docs/protocol/cloud/rest-api.md), the endpoint and its reasons.
- [Product accounts and roles](../docs/protocol/cloud/product-accounts-and-roles.md)
  and [account mockups](../docs/protocol/cloud/product-mockups-account.md), the
  form behaviour and its drawings.
- The READMEs of `crates/mkc-github-interface`, `crates/mkc-github`,
  `crates/mkc-github-double`, `crates/mkc-api`, `packages/app` and
  `docs/mockups`.

## Decisions

1. **Detect the config path from the repository.** Cal chose option A on
   2026-12-08 in this workspace's session: build detection on the **Choose a
   repository** form, with the protocol doc change. The alternatives were B,
   keep the fixed default and improve the build error that names the missing
   path, and C, do nothing now. Reason: the App can already read repository
   contents, and detection removes a likely first-build failure.

2. **Review answers for the offered row and the read.** Cal answered four
   review findings on 2026-12-09 in this workspace's session, "go with
   recommendations", and added that the form shows a loader while it loads
   the path.
   - **Account body rule, option F.** The alternatives were A, an exception
     in the Body rule only; B, full-width buttons; C, a free-text combobox;
     D, the other paths as hint text; E, a closed selector under the field;
     and G, a radio list. One rule in the Body item of
     `folio-chrome-account.md` and in the `design/button` rules of
     `shared-control-registrations.md` now covers a control that acts on one
     field or one fact, not on the step: it keeps its own width at `sm`, it
     is `secondary` when it offers a value and `quiet` when it repeats a
     read, and offers under a free-text field are not a Selection field. It
     also covers the install step's quiet **Try again**. Reason: it keeps the
     layout that the library allows and makes every page agree.
   - **Focus after a press, option B.** The alternatives were A, move focus
     to the field; C, one app rule for a pressed control that leaves the
     page; D, move focus to the line; and E, a combobox. The row keeps every
     detected path, and the path that the field holds shows as selected, so
     the pressed control stays and keeps focus. Reason: it works for the
     keyboard, a screen reader and touch, and opens no on-screen keyboard.
   - **Create project during the read, option A, with a loader.** The
     alternatives were B, a press waits for the answer; C, change nothing;
     and D, the API detects at creation. **Create project** is disabled while
     the read runs, and the field shows a loader. A failed read enables it
     with `mokly.config.json`. Reason: the reader sees the path before it is
     sent, as the step already does while its repository list refreshes.
   - **A late answer, option D.** The alternatives were A, focus counts as an
     edit; B, copy the slug rule only; and C, one shared model for automatic
     fields. An answer that comes while the field has focus waits, fills on
     blur when the reader did not type, and is dropped when the reader typed,
     on the focus rule of the slug fields. The row does not change shape when
     the fill lands. Reason: it reuses the tested slug rule.

## Design

Design calls, made by the orchestrator on 2026-12-08 unless noted:

- **Endpoint.** `GET /v1/github/repositories/{repositoryId}/config-paths`,
  operation `listConfigPaths`, tag `GitHub`, session authentication. The
  response is `ConfigPaths { paths: string[], complete: boolean }`. It is not
  paginated. Reason: a repository UUID is unique, project creation already
  takes `repositoryId` alone, and the list is short and bounded.
- **Authorization.** The repository must be active, in an active, connected
  installation bound to a workspace where the caller holds a role that may
  create a project. An unknown repository, an inactive one, or one in a
  workspace that the caller is not a member of answers `not-found`, so a
  guessed ID discloses nothing. A member whose role may not create a project
  gets `permission-denied`, the reason project creation gives that role. Reason: the only consumer is the
  project form, and a file list of a private repository discloses more than
  its name.
- **Reads.** The handler resolves the default branch's head with the existing
  `Repositories::branch` read. It then reads the tree of that commit with a new
  `Repositories::tree` read, `GET /repos/{owner}/{repo}/git/trees/{sha}?recursive=1`,
  with the installation token. The interface returns the blob paths and
  GitHub's `truncated` flag. Filtering stays in `mkc-api`. Reason: one tree
  call covers the whole repository; code search is not used, because its index
  can be late and it skips some repositories.
- **Match rule.** Keep a blob path whose last segment is exactly
  `mokly.config.json`, the name the local CLI searches for, that passes
  `mkc_domain::validation::config_path`, and that has no `node_modules`
  segment. Sort by segment count, then by byte order, so the root file comes
  first. Keep at most 20 paths.
- **Completeness.** `complete` is false when GitHub truncated the tree, when
  the tree response passes the client's response bound, or when the 20-path
  cap dropped a match. An unreadable tree from a too-large response is
  `{ paths: [], complete: false }`, not an error. A default branch that does
  not exist, as in an empty repository, is `{ paths: [], complete: true }`.
  Reason: the graceful-handling rule; the form then keeps its default.
- **Errors.** The handler uses the mappings that the GitHub errors already
  use in `crates/mkc-api/src/github/mapping.rs`: absent GitHub settings give
  `operation-unavailable`, a GitHub rate limit gives `rate-limited`, and a
  GitHub outage gives `unavailable`. A caller outside the workspace gets
  `not-found`, and a member whose role may not create a project gets
  `permission-denied`, as project creation does. Corrected on 2026-12-08 by
  the orchestrator after the docs implementor found that the first wording
  (`operation-unavailable` for every provider failure) disagreed with the
  existing mapping.
- **Form.** Only the **Choose a repository** form detects. Picking a repository
  starts the read. The field stays editable while the read runs, and it shows
  a loader; **Create project** is disabled until the read answers, as
  decision 2 chose on 2026-12-09. A result fills the field with its first
  path only when the reader has not edited the field since the last fill; a
  later repository change fills again under the same rule. An answer that
  comes while the field has focus waits, fills on blur when the reader did
  not type, and is dropped when the reader typed, on the focus rule of the
  slug fields (decision 2). With two or more paths, the form offers every
  path under the field, so one press puts a path in the field, as **Offered
  paths** draws it. No path, an incomplete empty result or a failed read
  keeps `mokly.config.json`, enables **Create project** and shows no message,
  because the repository may get its configuration later.
- **Loader.** Design call of the ui implementor, 2026-12-09. While the read
  runs, the `@firna/ui` **Spinner** sits in the Input's trailing
  `suffixIcon` slot, at the input's icon size. That slot is hidden from
  assistive technology, so an unseen "Finding config files" beside the
  spinner describes the field through `aria-describedby`; no visible text is
  added. The field holds `mokly.config.json` and offers nothing until the
  answer. The mockups draw it as
  `product/account/choose-repository/config-paths/loading`, the Loading
  variant of the sibling page, because the canonical page already draws five.
  Reason: the Input's own slot places the loader where the value will change,
  the Spinner is the library's indeterminate loader, and its name matches the
  step's "Finding an available address".
- **Offered paths.** Design calls of the ui implementor, 2026-12-08, changed
  on 2026-12-09 for decision 2. One line under the Config path field holds
  the muted text "Found:". A wrapping row under that line holds one small
  secondary **Button** for every detected path, in the order of the
  response, so a wrapped button lines up with the first. The button's label
  is the path, which is also its accessible name. The row is a group named by
  the "Found:" line; review finding 8 added the group on 2026-12-09. The
  button of the path that the field holds is pressed: it announces
  `aria-pressed="true"` and draws the check glyph before its label, the mark
  a chosen option carries in the open Repository list; the others announce
  `aria-pressed="false"`. A press on the pressed button does nothing. A press
  on another puts its path in the field and moves the pressed state to it,
  so the row keeps its buttons and the pressed control keeps focus. A field
  whose text equals no detected path, as after the reader types, shows no
  pressed button. The field, the line and the row form one block, as the
  Repository field and its "Don’t see it?" line do. With one detected path,
  the line is absent. While **Create project**'s write runs, Config path and
  the offered paths are disabled; review finding 10 corrected "read only" to
  this on 2026-12-09. The mockups draw the row on the sibling page
  `product/account/choose-repository/config-paths`, and a press on the third
  path as its `picked` variant; the canonical page draws one detected path,
  `apps/web/mokly.config.json`, and no line. Reasons: `@firna/ui` has no
  free-text combobox; the row reuses the registered Button and the existing
  field-note layout; "Also found:" no longer fits once the row holds the
  field's own path, and "Found:" names the buttons in one word; the package
  Button draws no lasting pressed look, `SegmentedControl` does not wrap long
  paths and is a radio group, and the check is the selected mark that the
  step already shows, so the registered Button draws it for `pressed`. The
  check makes the pressed button about one glyph wider; a row near a wrap
  point can rewrap when the selection moves, which keeps every button.
- **Fill details.** Design calls of the ui implementor, 2026-12-08, changed
  on 2026-12-09 for decision 2. A press on an offered path is a fill, not an
  edit, so the next repository change fills the field again; reason: the
  reader chose among detected paths, not a path of their own. Choosing
  another repository puts `mokly.config.json` back in an unedited field at
  once, drops the offered paths and shows the loader until that repository's
  read answers, with **Create project** disabled; reason: a path detected in
  the repository left behind must not be sent for the new one. Only the
  first answer for the chosen repository fills, and the read is not repeated
  when a settings write reads the workspace again; reason: a repeated answer
  would replace a path the reader pressed. A late answer that waits for blur
  shows its row at once, with no pressed button unless the field's text
  equals a detected path; the fill on blur only moves the pressed state. The
  mockups draw no separate page for it, because its row looks like the
  `picked` drawing with another path pressed or with none.
- **Form behaviour build.** Design calls of the ui implementor, 2026-12-10,
  for Milestone 5d. The slug fields' pure value layer, the automatic,
  focused and manual values, moved to one shared app module with neutral
  names, and the slug hook and Config path both use it; reason: decision 2
  chose the slug focus rule, and one tested model keeps the two fields equal
  without a copy. A found path is selected when the field's text, trimmed as
  the submit trims it, equals it; a press on the selected path changes
  nothing, also when the reader typed that path, which stays the reader's
  own. The app's `Action` draws the check glyph before the label of any
  pressed control without a glyph of its own, as the registered Button of
  the mockups does, and the app icon map gains `check` to match the
  catalogue's map. The app's text `Field` takes the name of a running read
  and draws the Spinner and its unseen name in the trailing slot, as the
  mockups' Input does. The read's wait sits in **Create project**'s
  `disabled` with the repository list's refresh, not in the write's
  `sendable`, whose change clears a shown refusal.
- **CLI form.** It keeps the fixed default `mokly.config.json`.
- **Project config in the mockups.** Design call of the orchestrator,
  2026-12-08. The project-created page and the project settings form show the
  detected path, `apps/web/mokly.config.json`, for the project that the
  repository step creates, so `flows/product-onboarding` shows one config path
  throughout. The drawings of a project that the CLI form creates, which
  cannot build (`product/account/project-created/empty` and
  `product/settings/project/no-builds`), keep `mokly.config.json`.
- **Too-large outcome.** Design call of the non-ui implementor, 2026-12-08.
  The GitHub interface error gains a typed `ResponseTooLarge`, which the
  transport returns for a response past 8 MiB in place of an internal error.
  The handler branches on it. Every other caller keeps its earlier outcome:
  `internal-error` in the API mapping, the internal path in the check adapter,
  and its own "response too large" text in the build mint reason. Reason: a
  caller cannot branch on an internal error without string matching or
  downcasting.
- **Tree read.** Design call of the non-ui implementor, 2026-12-08.
  `Repositories::tree(installation, repository, commit)` returns
  `Tree { paths, truncated }`: the blob paths in GitHub's order and GitHub's
  flag. The commit must be a 40- or 64-digit hexadecimal object ID, the rule
  that the check list already used, now shared. Reason: the interface returns
  only what detection needs, and filtering stays in `mkc-api`.
- **Role rule.** Design call of the non-ui implementor, 2026-12-08.
  `Role::can_create_project` in `mkc-domain` replaces the inline
  `role < Member` checks of project creation and the project slug suggestion,
  and config path detection uses it. Reason: the refusal follows the project
  creation rule, and one predicate keeps the three equal.
- **Check order and query.** Design call of the non-ui implementor,
  2026-12-08. One read transaction resolves the repository, its installation,
  the membership and the role, in that order. Every refusal before the role
  check is `not-found`. The GitHub reads run after the transaction with no
  second access check, because the operation writes nothing. Any query
  parameter returns `validation-failed`, as unknown parameters do on the other
  GitHub reads. The `paths` schema declares `maxItems: 20`.
- **Recorded tree.** Design call of the non-ui implementor, 2026-12-08,
  changed the same day at the orchestrator's request. The double answers only
  a `?recursive=1` read of the head commit that its branch reads report. It
  replays `tree.json`, which holds the three configurations that
  `product/account/choose-repository/config-paths` draws,
  `apps/web/mokly.config.json`, `packages/emails/mokly.config.json` and
  `packages/ui/mokly.config.json`, and a configuration under `node_modules`.
  `tree_paths` and `tree_truncated` seed a scenario. Its default `master` read
  still redirects. Milestone 4b adds the opt-in `serve --exact-branch-reads`.
- **Seeds.** Design call of the non-ui implementor, 2026-12-08. No seed was
  added. Reason: `npm run dev:cloud` runs the API without the GitHub settings
  and starts no double, and the preview seed creates a CLI project without
  GitHub, so neither reads the double. Every consumer of the double, such as
  the app browser suite, gets the recorded tree.

## Milestone 1: Mockups

Tags: mockup

Depends on: none

Draw the detection on the **Choose a repository** screen of the cloud
mockups under `docs/mockups`: the field filled with a detected nested path,
and the form that offers several detected paths. The `@firna/ui` 4.0.0 library
has no single-select combobox that also takes free text, so the offered paths
are drawn under the text field.

- [x] Update the canonical `product/account/choose-repository` page so the
      Config path holds a detected nested path.
- [x] Draw the several-paths situation: the field filled with the first path,
      the other paths offered under it.
- [x] Update the browser specs of the changed mockup pages.
- [x] Run the mockup checks from `docs/mockups/README.md`. Smoke-test the
      changed pages.
- [x] Update the design and the TODOs of this plan for each problem that the
      mockups show.
- [x] Found by the mockups: the `flows/product-onboarding` flow showed the
      repository step with `apps/web/mokly.config.json` and then
      `product/account/project-created` with `mokly.config.json`. Resolved by
      the design call **Project config in the mockups**.

## Milestone 2: Documentation and protocol

Depends on: 1

State the new requirements in the protocol docs, with a status line that links
the milestone that builds each one.

- [x] Update `docs/protocol/cloud/platform-model.md`: the app suggests a
      detected path on the repository form; the API still applies no default.
- [x] Update `docs/protocol/cloud/github-app.md` with the tree read and its
      Contents read use.
- [x] Update `docs/protocol/cloud/rest-api.md` with the endpoint, its
      authorization and its reasons.
- [x] Update `docs/protocol/cloud/product-accounts-and-roles.md` and
      `docs/protocol/cloud/product-mockups-account.md` with the form behaviour
      and the new drawings.
- [x] Update the external guide
      `apps/site/src/content/docs/cloud/connect-a-repository.md` (external
      docs).

## Milestone 3: GitHub tree read

Depends on: 2

Add the tree read to the GitHub interface, the client and the test double.

- [x] Add `Repositories::tree` and its types to `mkc-github-interface`.
- [x] Implement it in `mkc-github` with the installation token, the response
      bound and the existing error mapping.
- [x] Serve the trees route in `mkc-github-double`, with seedable entries.
- [x] Tests for the client and the double. Update the three crate READMEs.

## Milestone 4: Config paths endpoint

Depends on: 3

Add `listConfigPaths` to `mkc-api`.

- [x] Add the handler, the match rule, the completeness rule and the error
      mapping, with unit tests and an endpoint test against the double.
- [x] Add the OpenAPI contract and the operation. Run `cargo xtask openapi`
      and commit the document and the generated app types.
- [x] Seed detected paths for the dev stack and the preview seed where the
      repository step reads the double. Neither reads the double, so no seed
      was added; see the design call **Seeds**.
- [x] Update the `mkc-api` README. Narrow the status lines of milestone 4.

## Milestone 4b: Exact branch reads in the browser double

Depends on: 4

The app browser suite starts the recorded GitHub with `serve`, where a read
of the recorded default branch answers a redirect, so `listConfigPaths`
answers `internal-error` there. Design call by the orchestrator on
2026-12-08, from the Milestone 4 report: add an opt-in
`serve --exact-branch-reads` flag and pass it from the app browser suite, so
the Milestone 5 spec reaches the real API path and no default of the double
changes.

- [x] Add the opt-in `serve --exact-branch-reads` flag to
      `mkc-github-double`, with a test and a README line.
- [x] Pass it from `packages/app/src/_tests_/github-double.ts`, and check that
      the app browser specs that read branches, such as `build-api.spec.ts`,
      still pass.
- [x] Make the real build journey create its project before the fake
      runner's API starts. With exact branch reads, the project's setup build
      of `master` took the head that the journey publishes, and the journey
      opened that build instead of its own.
- [x] Make the recorded tree hold the three configurations that
      `product/account/choose-repository/config-paths` draws.

## Milestone 5: Repository form detection

Tags: ui

Depends on: 4b

Use the endpoint on the **Choose a repository** form, as the mockups draw it.

- [x] Read the config paths when a repository is chosen, and apply the fill
      rule of the design.
- [x] Offer the other paths as the mockup draws them.
- [x] Unit tests for the fill rule and a browser spec for the form. A failed
      read is covered by the unit tests only, because the browser specs do
      not stub the app's own API.
- [x] Update the `packages/app` README. Remove the status lines of this plan.

## Milestone 5b: Mockups for the review answers

Tags: mockup

Depends on: 5

Draw decision 2 on the repository step of the cloud mockups.

- [x] Draw the loader in Config path while the read runs, with **Create
      project** disabled.
- [x] Draw the offered row with every detected path and the selected state
      of the path that the field holds, with new words for its line.
- [x] Update the mockup specs, run the mockup checks of
      `docs/mockups/README.md`, and smoke-test the changed pages.
- [x] Update the design of this plan for each problem that the mockups show.

## Milestone 5c: Documentation for the review answers

Depends on: 5b

- [x] State the one rule of decision 2 in `folio-chrome-account.md` and
      `shared-control-registrations.md`.
- [x] State the loader, the disabled **Create project**, the selected path
      and the focus rule of a late answer in `product-accounts-and-roles.md`
      and the drawings in `product-mockups-account.md`, with a status line
      that links Milestone 5d.
- [x] Delete the four follow-up items that decision 2 answers, and update
      the Related lines of the items that link them.

## Milestone 5d: Form behaviour for the review answers

Tags: ui

Depends on: 5c

- [x] Show the loader and disable **Create project** while the read runs.
- [x] Keep every detected path in the row and show the field's path as
      selected.
- [x] Hold an answer that comes while the field has focus, on the focus
      rule of the slug fields.
- [x] Unit tests and browser checks for each rule, and the README. Remove
      the status lines of Milestone 5d.

## Milestone 6: Verification, commit, review, and pull request

Depends on: every other milestone

- [ ] Run the targeted tests and the complete gate named in `AGENTS.md`.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.

## Post-merge follow-up (non-blocking)

- [ ] Connect a real repository with a nested `mokly.config.json` on the
      deployed app, and check that the form fills its path.
