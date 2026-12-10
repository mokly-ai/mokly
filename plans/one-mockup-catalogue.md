# One mockup catalogue

Status: Active. [PR #791](https://github.com/mokly-ai/mokly/pull/791) is open
as a draft on branch `calummoore/merge-mockups-into-single-mokly-clhp`. The
pull request that completes the work deletes this plan, as the `plans` skill
says.

Before this work, the repository had two Mokly catalogues. The cloud catalogue
used the root `mokly.config.json`, with its sources in `docs/mockups`. The Mokly
catalogue used `examples/basic/mokly.config.json`. It held the Browse design mockups
under `examples/basic/specs/design` and the demo screens under
`examples/basic/specs/example`. The hosted viewer showed only the cloud mockups.

This change makes the root `mokly.config.json` the one catalogue of every
product design. It has two [parts](../docs/protocol/mokly-configuration-parts.md):
the cloud mockups in `docs/mockups` and the Mokly design mockups, which move
to `docs/design`. The example catalogue keeps only the demo screens, and
Mokly's product tests keep using it. No setup is copied between configs. The
change does not cover the React Native Web resets that reach the documents of
another part, which
[a follow-up item](./follow-ups/style-registry-resets-cross-parts.md) records.

## Decisions

The item numbers are those of the discussion in the workspace "merge mockups
into single mokly".

- **1. One catalogue: E, parts as the unit of setup (2026-12-03, Cal).** A
  configuration lists parts, and each part has its own base folder, roots,
  renderer, PostCSS module, stylesheet rules, and Storybook folder. Pull
  request #789 built it. Rejected: a third config with a renderer that routes
  by path, A; a root config with copied rules and a renderer that routes by
  path, B; a config that includes other config files, C; override fields on
  each root, D.
- **Root config and tests (2026-12-10, Cal).** The root config is not the
  config of Mokly's product tests. Rejected: one config with a flag that
  selects a part for the tests, F of item 7.
- **9. Where the design mockups live: C (2026-12-10, Cal).** They move out of
  the example catalogue into their own folder, with no config of their own.
  The root config is their only config, so nothing is copied. Rejected:
  keep them in `examples/basic`, A; their own folder with their own config,
  which the root config would copy, B. Cal noted that the cloud frontends can
  become MIT, under the plan of the workspace "cloud logic closed source".
- **10. The folder: A, `docs/design/` (2026-12-10, Cal).** It is MIT, beside
  the cloud mockups. Rejected: `packages/ui/mockups/`, B; one mockups home
  under `docs/mockups/`, C, which waits for the licence change of the cloud
  frontends.
- **11. Tests of the design mockups (2026-12-10, Cal).** "We shouldn't be testing the
  mockups. We can test components that get used in mockups, but we
  shouldn't be testing mockups." A test whose subject is a design mockup
  goes. A component that a mockup uses gets its test in its own package. This
  answer is the approval to delete the mockup tests that Milestone 2 lists.
  Rejected: the tests build the whole root config, A; a `--part` flag, B; a
  small test config that copies the design setup, C.
- **12. The cloud mockup tests: A, keep them (2026-12-10, Cal).** Decision 11
  covers only the Mokly design mockups. The cloud mockup tests stay as they
  are. Rejected: in a separate branch, delete the content tests and move the
  app and component tests, B; B and keep the tooling tests on fixtures, C,
  which the options check of 2026-12-10 recommended; move the content rules
  into the `--strict` build, D. Decision 13, how the app stays in step with
  its mockups, closed with this answer, because the app parity tests stay.
- **14. The pull request preview: A, the root config (2026-12-10, Cal).** The
  preview shows the combined catalogue of every product design. Rejected:
  keep the example config, which shows only the demo screens, B; two
  previews, one for each config, C.
- **2. Demo screens in the combined catalogue: B, no (2026-12-10, Cal).** The
  combined catalogue holds only product designs. Rejected: a third part that
  copies the example setup, A.
- **7. Keeping a copied setup correct: closed (2026-12-10, Cal).** Decision 2
  leaves nothing to copy.

## Design calls

These calls are mine, made on 2026-12-10.

- The design mockups keep their entry paths, such as `design/canvas/overview`.
  Their root uses `path: "design"`. About 100 links in the mockups name these
  paths, and no path collides with a cloud entry.
- The design part gets its own renderer, from the design half of
  `examples/basic/renderer.tsx`: `DesignRenderedScheme` and `LibraryHost`. The
  example renderer keeps the Firna theme for the demo screens.
- The design part keeps the two stylesheet rules of the design mockups. The
  example config keeps only its `example/*` rules.
- `npm run mockups:serve` serves the combined catalogue, so it is the command
  for design work. `npm run dev` keeps serving the example catalogue.
- The preview workflow builds the root config, so a pull request preview
  shows every product design.
- Each test of Mokly behaviour that uses the design mockups only as input
  moves to a fixture under `tests/fixtures/` or to the demo screens. It
  keeps its assertions. A check of a `@mokly/ui` component moves to the
  browser harness of the package components, because the package's own tests
  run under happy-dom, which does no layout.
- The tests change before the move, so that each milestone ends green.
  Milestone 2 can add a test config of the demo screens for that time.
  Milestone 3 deletes it, so that no setup stays copied. This call dates from
  2026-12-10.
- A test whose only expected value is a design artboard, such as
  `document_typography`, keeps its assertions with the expected values
  written into the test.

The docs implementor of Milestone 1 made these calls on 2026-12-10:

- The root of the design part is `docs/design/specs/`, the default root
  folder of a part. The `design*.css` files, `design-library/`,
  `design-fonts/`, and the design renderer sit beside it. The docs name this
  layout, so that Milestone 3 has one target.
- The design protocol pages name entry paths, such as `design/canvas`, and
  link the repository layout, not a source folder. Their text then holds
  before and after the move, and they need no status line.
- The CI workflow page says that the attribution matrix runs when the matrix
  test, an input of the matrix, or its workflow changes. The rule holds for
  the design mockups now and for the new fixture after Milestone 2.
- `dependency-maintenance-choices.md` names a strict build of the example
  catalogue in place of the deleted design catalogue test, because the demo
  screens bundle `@firna/ui` through the same alias.

Contract owners:

- [Repository layout](../docs/protocol/repository-layout.md).
- [Mockup tooling](../docs/protocol/cloud/mockup-tooling.md).
- The design mockup pages, such as
  [component design inventory](../docs/protocol/mokly-component-design-inventory.md).
- The [example README](../examples/basic/README.md) and the
  [cloud mockups README](../docs/mockups/README.md).

Replaced ways:

- The design mockups in the example catalogue → the design part of the root
  config. Consumers: the example config and renderer, the tests and helpers
  that Milestone 2 lists, `.github/workflows/design-attribution.yml`,
  `.github/workflows/preview.yml`, `AGENTS.md`, `CLAUDE.md`, the protocol
  pages and READMEs that name the paths, `examples/basic/notes.md`,
  `tsconfig.json`, `eslint.config.js`, and the follow-up items that name the
  paths. Moved in Milestones 2 and 3. Deleted
  in Milestone 3.

## Milestone 1: Documentation and protocol

Depends on: none

State the new layout and the rule for mockup tests before the move.

- [x] Add `docs/design/` to `docs/protocol/repository-layout.md`, as an MIT
      path, and say that the root config is the catalogue of every product
      design.
- [x] Update `docs/protocol/cloud/mockup-tooling.md`: the root config has a
      cloud part and a design part.
- [x] Update each protocol page that names `examples/basic/specs/design` or
      its styles.
- [x] Update `AGENTS.md` and `CLAUDE.md`: the design mockups live in
      `docs/design`, and they get no tests, as decision 11 says. The cloud
      mockup tests stay, as decision 12 says.
- [x] Write `docs/design/README.md`, and update `examples/basic/README.md`.

## Milestone 2: Tests stop using the design mockups

Depends on: none

The tests change first, while the design mockups are still in the example
catalogue, so that every milestone ends green. The class of each test comes
from a read of every test on 2026-12-10, saved in
`.context/merge-catalogues/design-tests.md`. That file is not in the
repository, so each TODO below names its files.

- [x] Delete the tests whose subject is a design mockup, under decision 11,
      with their helpers and frozen inventories:
  - [x] The browser specs and cases `comparison_design`, `component_design`,
        `component_design_inspection`, `component_design_selection`,
        `component_controls`, `component_evidence`, `component_workspace`,
        `design_canvas_cases`, `design_highlight`, `design_library`,
        `design_library_mobile`, `design_portable`, `design_scroll_together`,
        and `design_stylesheet_evidence`.
  - [x] `tests/design_catalogue.test.ts`, `tests/design_appearance.test.ts`,
        `tests/design_boundaries.test.ts`, and the `tests/helpers/design_*`
        and `served_design.ts` helpers that only they use.
  - [x] `tests/fixtures/design/` and `tests/fixtures/design-library/`, and
        the design browser helpers that only the deleted tests use. Keep
        `design_fixture.ts` and `design_test_helpers.ts`, which
        `example_links` uses.
- [x] Before each deletion, move each check of Mokly behaviour that a deleted
      file holds to a test on the demo screens, with its assertions: the
      owner chains, the per-render stylesheet links, and the documents
      without scripts of `design_catalogue.test.ts`; the portable links
      without JavaScript and the resources in the output of
      `design_portable_cases.ts` and `design_library_cases.ts`; and the
      native controls in a sandboxed frame of `component_workspace_cases.ts`.
- [x] Move each test of Mokly behaviour that uses the design mockups as
      input to the demo screens, with its assertions. Add the demo entries
      that a test needs, such as a light-only entry, an optional prop, or a
      nested component with its own stylesheet:
  - [x] `component_design_navigation`, `design_appearance_toggle`,
        `design_library_props`, `design_library_runtime` and
        `static_design_library_runtime`, `design_links` and
        `static_design_links`, `shell_example_components`, and
        `shell_props_delivery`.
  - [x] `comparison_outside_evidence` and `comparison_page_evidence` keep
        their own fixture and drop only the steps that compare with a design
        artboard.
  - [x] `document_typography` writes its expected values into the test.
  - [x] `client_entry_wording`, `client_page_evidence`,
        `client_stylesheet_evidence_markup`, and `viewer_controls_copy`
        write the expected copy into the test.
  - [x] `crates/mokly-cli/tests/design_behaviour/own_props.rs` uses the
        demo Action or Toolbar.
  - [x] The `reference_tests.rs` fixture `reference-documents.json` uses a
        short synthetic README.
  - [x] The release smoke opens a small `.tsx` demo screen in place of
        `design/canvas/overview`.
- [x] Move the design attribution matrix,
      `crates/mokly-cli/tests/design_attribution_tests.rs` and
      `design_support/`, to a new small fixture under `tests/fixtures/` with a
      nested component chain, route-scoped shared sheets, a declared
      component sheet, a CSS `@import`, and a stylesheet that JavaScript
      imports. Update `.github/workflows/design-attribution.yml`.
- [x] Move the component checks to the browser harness of `@mokly/ui`
      components, such as `tests/browser/shell_styles_page.ts`: the
      ComparisonPanes stacks of `design_comparison_stacks`,
      `design_component_stacks`, and `design_behaviour/stacks.rs`, and the
      TopBar and TagPicker layout of `design_top_bar`.
- [x] Update the static-delivery job, `playwright.delivery.config.ts`, and
      `scripts/verification/static-delivery.mjs` for the moved specs.
- [x] Update the test weights and the timing data that name removed tests,
      and `crates/mokly-cli/tests/README.md` and `tests/browser/README.md`.
- [x] Run the targeted tests of each moved test, and
      `cargo xtask check --suite repository`.

## Milestone 3: Move the design mockups

Depends on: 1, 2

- [x] Move `examples/basic/specs/design`, the `design*.css` files,
      `design-library/`, and `design-fonts/` to `docs/design/`, with
      `git mv`. Keep each relative import that reaches `packages/` working.
- [x] Split `examples/basic/renderer.tsx` into a design renderer under
      `docs/design/` and the example renderer.
- [x] Add the design part to the root config, and remove the design rules
      from the example config.
- [x] Delete `tests/fixtures/example-catalogue.json` and its demo renderer
      copy, and point their readers at `examples/basic/mokly.config.json`,
      which then holds only the demo screens. Milestone 2 adds that config
      only so that the tests can build the demo screens alone while the
      design mockups are still in the example config.
- [x] Make `.github/workflows/preview.yml` build the root config.
- [x] Move the section "Design Catalogue Notes" of `examples/basic/notes.md`
      to `docs/design/`.
- [x] Add `docs/design` to the `include` of `tsconfig.json` and to the files
      of the `mokly/no-artifact-path-literals` rule in `eslint.config.js`.
      Both cover only `examples/**` now.
- [x] Point the links of `docs/design/README.md` and of the moved READMEs at
      the moved files. Update the paths of the moved files in
      `plans/follow-ups/`.
- [x] Run a strict build of the root config and of the example config.
      Compare the design documents with a build from `main`.

## Milestone 4: Verification, commit, review, and pull request

Depends on: every other milestone

- [x] Run the targeted tests, the mockup checks, and the complete gate named
      in `AGENTS.md`.
- [x] Commit with Conventional Commits and push the branch.
- [x] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [x] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Mark the pull request as ready. Its description gives the decisions
      and the design calls of this plan with their dates, a permalink to
      this plan, and the follow-up items that the change adds.
