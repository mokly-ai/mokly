# Test runners repeat design screen lists and counts

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-19, from the branch
  `conductor/storybook-support-a-mockups`. It is the wider fix that the branch
  split off its review finding 7 about stale test lists. Finding 9 repeated
  finding 7. The orchestrator of the Storybook support plan approved
  recording the item on 2026-11-19. On 2026-11-28 the branch
  `calummoore/storybook-track-g-storybook-links-gkdf` updated its stale
  paths, lines, and counts. The Canvas redesign of 2026-11-24 and the count
  fix of that branch had made them stale. On 2026-12-03 the branch
  `calummoore/element-inspection-mockups-m16-a9kk` added option H, the
  blocked wider fix of finding 10 of its second review.
  On 2026-12-04 the branch
  `calummoore/process-answers-rules-references-matrix-lxlr` updated the
  facts about when the matrix runs, because the matrix workflow then started
  to run on pull requests. The same branch added the top bar line that #664
  left out, corrected the counts, and added option G, after the user chose
  that answer on 2026-12-04.
- **Location:**
  - `tests/fixtures/design/inventory.json:2`
  - `tests/fixtures/design/expectations.json:2`
  - `tests/helpers/design_catalogue_checks.ts:27`
  - `tests/helpers/design_expectations.ts:112`
  - `tests/fixtures/design/adoption.json`
  - `tests/fixtures/design-library/browser-inventory.json`
  - `tests/browser/design_catalogue.ts:13` and line 40
  - `crates/mokly-cli/tests/design_support/scopes.rs`, `check`, which
    compares the design screens with `inventory.json` and the saved variants
    with `sharedComponents`
  - `crates/mokly-cli/tests/design_support/matrix.rs:76`
  - `crates/mokly-cli/tests/design_support/snapshots/design_attribution_tests__design_support__matrix__top_bar_shared_rules.snap`
  - `crates/mokly-cli/tests/design_support/snapshots/design_attribution_tests__design_support__matrix__top_bar_implementation.snap`
  - `crates/mokly-cli/tests/design_support/shared.rs:87`,
    `crates/mokly-cli/tests/design_support/delivery.rs:95`, and
    `crates/mokly-cli/tests/design_support/matrix.rs:80-86`, the three callers
    that assert the two top bar snapshots, for option G
  - `tests/helpers/design_expectations.ts:116`, a pattern, and
    `tests/helpers/design_appearance_views.ts:17-21`, a list, which each name
    the three startup pages, for option G
  - `.github/workflows/design-attribution.yml:2-19`, the triggers, and
    `docs/protocol/ci-workflow.md:214-223`, where #705 applied option H
- **Reason:** D and G reach three test harnesses and serve every branch that
  adds a design screen, so one later branch does both for all.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Design entry:** a screen or a component of the example catalogue whose
    path starts with `design/`, written under `examples/basic/specs/design`.
  - **Variant parent:** the screen or component that a variant entry belongs
    to, in the catalogue field `variantOf`.
  - **Color schemes:** the schemes that an entry renders, light only or light
    and dark, in the catalogue field `colorSchemes`.
  - **Frozen list:** a committed list of expected design entries that a test
    compares with the built catalogue, so that an unplanned change fails.
- **Background:**
  - Mokly's example catalogue under `examples/basic` holds design mockups of
    Mokly's own screens. Its design library holds the shared mockup
    components, under `design/library/`.
  - The 90 saved variants are the library components that have a variant
    parent. The top bar is the library component
    `design/library/chrome/top-bar`.
  - The protocol docs list the approved design entries, for example
    `docs/protocol/mokly-component-design-inventory.md` and
    `docs/protocol/mokly-shell-design-inventory.md`. No test reads these
    docs, because `AGENTS.md` forbids a test that asserts the words of a
    protocol page.
  - Three test runners check the built catalogue: the Node test runner,
    Playwright, and `cargo test`. The Node checks and the Playwright specs
    each keep a list of the design entries. The Rust tests read the Node
    lists, and they keep their own snapshots.
  - The Node test file `tests/design_catalogue.test.ts` uses these inputs. The
    Viewer CI job runs it:
    - `tests/fixtures/design/inventory.json` holds the design screen paths in
      `screens`, now 155, all under `design/canvas/`. `inventoryViolations`
      in `tests/helpers/design_catalogue_checks.ts:27` compares the served
      design screens with them, path by path. The test "design screens match
      the frozen inventory in both viewports" runs it.
    - `inventory.json` also holds three reachability lists: `runtimeOnly`,
      `treeReached`, and `retries`. They name the screens that only a runtime
      transition or the catalogue tree reaches. They also name the failure
      states whose retry opens such a screen.
    - A `DUAL_SCHEME` pattern in `tests/helpers/design_expectations.ts:112`
      decides which entries render in both schemes. Every other design entry
      renders light only.
    - `sharedComponents` in `tests/fixtures/design/expectations.json` lists
      the saved variants of each of the 23 library components, in order. The
      test "shared components keep their pages, saved variants, and
      consumers" reads it.
    - `scopeViolations` in `design_catalogue_checks.ts` checks the route
      scopes of the shared stylesheets. The test "shared design stylesheets
      keep their route scopes" runs it. Since 2026-11-28 it pins no count.
  - The Playwright specs use one list:
    - `tests/fixtures/design-library/browser-inventory.json` holds a record for
      each design entry, now 268 records. Each record gives the kind of its
      entry, screen or component. It also gives the path, the color schemes,
      and the variant parent.
    - `designCatalogue` in `tests/browser/design_catalogue.ts` compares these
      records with the served catalogue at line 40. It runs in the setup of
      each spec.
    - The same records select the cases of the component design and design
      library specs, such as `tests/browser/component_design.spec.ts` and
      `tests/browser/design_library.spec.ts`. These specs run on the served
      catalogue and on the static build.
  - The Rust tests live under `crates/mokly-cli/tests`:
    - `check` in `design_support/scopes.rs` reads
      `tests/fixtures/design/inventory.json` with `include_str!`, and it
      compares the design screens with its `screens` list.
    - Since 2026-11-28 the same function compares the saved variant paths of
      the catalogue with the paths that `sharedComponents` gives. It pins no
      count.
    - Two `insta` snapshots in `design_support/snapshots/` list the design
      screens that draw the top bar. They hold lines such as
      `design/library/chrome/top-bar -> design/canvas/changes/current`. The
      two snapshots hold the same lines:
      - `design_attribution_tests__design_support__matrix__top_bar_shared_rules.snap`
      - `design_attribution_tests__design_support__matrix__top_bar_implementation.snap`
    - Each snapshot holds 152 design screens and 8 attribution fixtures.
      Every design screen draws the top bar, except the three startup pages
      `design/canvas/loading/catalogue`, its `failed` state, and its
      `version` state.
    - `design_support/matrix.rs:76` asserts each snapshot. The test asserts
      `top_bar_shared_rules` first, so a failure there hides the second
      snapshot. A third snapshot, `nested_tag_chip_implementation`, lists the
      consumers of the tag chip.
    - The workflow `.github/workflows/design-attribution.yml` runs
      `scopes.rs` and the snapshots. They run in the test
      `design_catalogue_attribution_acceptance_matrix`, with the
      `design-matrix` feature.
    - The workflow runs nightly on the default branch and on manual request.
      It also runs on each pull request that changes the design mockups, their
      styles and fixtures, the `@mokly/ui` sources, the matrix test, or the
      workflow. Its check is optional, because `Required CI` does not depend
      on it. The CI workflow and the complete gate only lint the test.
    - The history of the nightly runs on `main` shows how long a failure
      stays. `gh run list --workflow design-attribution.yml` lists the runs.
      Each line number below is a line of the code at that run.
      - The workflow failed on `main` every night from 2026-10-31 to
        2026-11-19. The run of 2026-10-31 stopped at a render error first:
        the README of the design library linked the deleted plan
        `plans/ui-package-shell-views.md`.
      - The 19 runs from 2026-11-01 to 2026-11-19 failed because the source
        text that the test edits had changed. The run of 2026-11-05, run
        42014966548, failed with `assertion failed: source.contains(needle)`
        at `crates/mokly-cli/tests/design_support/matrix.rs:98`. Commit
        `cdced5e96` (#361) repaired the edit needles on 2026-11-19, and the
        run of 2026-11-20 passed.
      - The workflow failed again from 2026-11-21 to 2026-11-23, because a
        count stood at 70 against a saved 69. The run of 2026-11-21, run
        44897265130, failed with `left: 70` and `right: 69` at
        `crates/mokly-cli/tests/design_support/scopes.rs:34`. The first
        example under **Previous examples** gives the cause. The run of
        2026-11-24 passed.
  - `tests/fixtures/design/adoption.json`, the adoption table, holds families
    and parts. A family is a group of design screens that one path pattern
    matches, now only `canvas`, `^design/canvas/`.
  - Each part names a shared component and the family screens that show it.
    A part can instead name the family screens that leave the component out.
    The test "each design view records the shared components of its family"
    reads the table.
  - The adoption table records what a screen shows. A list of entries with
    kinds, color schemes, and variant parents does not hold that fact.
  - The commands, from the repository root:
    - `npm test -- tests/design_catalogue.test.ts` runs the Node checks. The
      npm commands build first.
    - `npm run test:browser -- {spec}` runs one browser spec, such as
      `tests/browser/component_design.spec.ts`.
    - `cargo test -p mokly-cli --test design_behaviour_tests` runs the Rust
      design behaviour tests.
    - `cargo test -p mokly-cli --features design-matrix --test design_attribution_tests`
      runs the design attribution matrix.
    - The two Rust commands need `npm run build` first, because these tests
      render through the sidecar.
    - To update an `insta` snapshot, rerun its test with
      `INSTA_UPDATE=always`. Then read each changed `.snap` file, as
      `crates/mokly-html/README.md` says.
  - History of 2026-11-18 and 2026-11-19, before the Canvas redesign:
    - On 2026-11-18 the branch `conductor/storybook-support-a-mockups` added
      three design screens: `design/components/states/stories/story-failed`,
      `design/components/states/stories/story-failed-changes`, and
      `design/components/states/stories/storybook-link`.
    - The three screens needed edits in nine test files across three runners:
      `inventory.json`, `adoption.json`, `browser-inventory.json`,
      `design_catalogue_checks.ts`, `headings.rs`, `records.rs`, `scopes.rs`,
      and the two top bar snapshots.
    - Before the edits, every CI verification job failed:
      - The Repository job and the two Native jobs failed on the Rust count.
        The test `design_comparison_headings_agree_with_recorded_changes`
        panicked at `headings.rs:39` with `left: 56` and `right: 53`.
      - The Viewer job failed in the Node test "shared design stylesheets
        keep their route scopes" with `scopes pin 56, 20`.
      - The Static delivery job and the four Browser shards failed on the
        browser inventory equality. The file held 215 records, and the
        served catalogue had 218 design entries.
    - On 2026-11-19 a local run of the nightly test failed with
      `snapshot assertion for 'top_bar_shared_rules' failed in line 76`.
      That snapshot lacked the three new screens. The run stopped at the
      first failing snapshot.
  - The Canvas redesign of 2026-11-24, commit `6d4f4f6cf`, moved the design
    screens under `design/canvas/`. It removed
    `crates/mokly-cli/tests/design_behaviour/headings.rs`,
    `crates/mokly-cli/tests/design_behaviour/records.rs`,
    `tests/fixtures/design-library/screens.json`,
    `tests/browser/design_adoption.spec.ts`, and
    `tests/browser/design_library_inventory.ts`, with their counts and
    lists.
- **Problem:** The Node checks and the Playwright specs keep two separate
  lists of the design entries. The Rust tests read the Node lists, but they
  keep their own top bar snapshots. Each new, moved, or removed design screen
  must change these copies by hand.
- **Impact if no action:** Each branch that adds a design screen must find
  and edit the copies in three runners, and a missed copy fails CI. A missed
  top bar snapshot fails the optional matrix check of the pull request. That
  check does not block the merge, so the nightly run fails after a merge
  that ignores it.
- **Root question:** How does each test runner learn the approved design
  screens, so that it tests new screens and catches screens added or lost by
  mistake?
- **Options:** The letters follow the options of the review finding on the
  source branch. Its option B, a list for the Node and browser runners only,
  is under **Left out**. Its option C applied option A to the three new
  screens, and the branch chose C. Option F removed the copied counts that an
  equality already covers, and it needs no more work:
  - The Canvas redesign removed the screen counts.
  - On 2026-11-28 the Rust saved-variant count became an equality with
    `sharedComponents`, and the Node count went without a replacement.
  - **A.** Keep the copies, and update each one for every new screen. Effort:
    Small for each screen, repeated.
  - **D.** Keep one committed list of design entries, with the kind, the color
    schemes, and the variant parent of each. The Node checks, the browser
    setup, and the Rust tests read it. `scopes.rs` already reads the Node
    lists today. D deletes the browser inventory file. Effort: Medium.
    - D keeps the reachability lists of `inventory.json`, `sharedComponents`,
      and the `DUAL_SCHEME` pattern.
    - After D, a new screen still changes the list and some other files:
      - `adoption.json`, when the screen is an exception to one of its parts
      - the two top bar snapshots, when the screen draws the top bar
      - the reachability lists, when only a runtime transition or the
        catalogue tree reaches the screen
      - `DUAL_SCHEME`, when the screen renders both schemes and the pattern
        misses its path
  - **E.** D, and a command that writes the list from a build. The author then
    reviews each change of the list as a snapshot. The author reads each
    changed value and accepts it on its own. CI never writes the list. E adds
    one more script. Effort: Medium.
  - **G.** Derive the expected top bar list of the Rust matrix from the one
    approved screen list: each design screen, except the three startup pages
    that draw no top bar. The two top bar snapshots then keep no screen list
    of their own. Today `scopes.rs` reads the approved screens from `screens`
    of `tests/fixtures/design/inventory.json`, and after D it reads the one
    list of D. G needs one shared list of the three startup pages, which
    `tests/helpers/design_expectations.ts:116`, a pattern, and
    `tests/helpers/design_appearance_views.ts:17-21`, a list, each name today. G
    replaces live test expectations. The review of pull request #705 proposed
    it. Cal chose it on 2026-12-04 as the wider fix for the top bar lists.
    Effort: Medium.
  - **H.** Run `.github/workflows/design-attribution.yml` on each pull request
    that changes the design sources, the design fixtures, the matrix test, or
    the workflow. The design sources are `examples/basic/specs/design/`,
    `examples/basic/design*.css`, `examples/basic/design-library/`, and
    `packages/ui/src/`. The design fixtures are `tests/fixtures/design/` and
    `tests/fixtures/design-library/`. The matrix test lives in
    `crates/mokly-cli/tests/design_attribution_tests.rs` and
    `crates/mokly-cli/tests/design_support/`. The pull request check catches a
    missed snapshot before the merge. The workflow builds the workspace before
    the test. Its guards allow at least three times a typical run, so a typical
    run takes at most 30 minutes (`docs/protocol/ci-workflow.md:220-222`). A
    local run of the test on commit `bb430c1b7` took 5 minutes 13 seconds. H
    needed Cal's approval, because the CI contract ran the optional workflow
    only nightly and by hand. Cal chose H on 2026-12-04 to join D or E. #705
    applied H and updated the section "Design Attribution Matrix" of
    `docs/protocol/ci-workflow.md`. Effort: Small.
- **Left out:**
  - A list that the tests take from the live catalogue: it passes when a
    screen is lost.
  - A generated browser inventory: it needs a drift check, which is a new
    gate.
  - One list for the Node checks and the browser setup only, option B of the
    review finding. D does the same and also covers the Rust tests.
  - A list that the tests parse from the protocol docs: `AGENTS.md` forbids a
    test that asserts the words of a protocol page.
- **Wider fix:** D for the screen lists of the three runners, and G for the
  two top bar snapshots. One list that every runner reads removes the screen
  lists that go stale, and G removes the last hand-kept list of screens.
  H detects a missed snapshot earlier.
- **Previous examples:**
  - On 2026-11-20, commit `3e09c615` on `main` added the saved variant
    `design/library/preview/device-frame/failed`. It updated the Node count
    to 70 and the browser inventory. It did not update the saved-variant
    count in `crates/mokly-cli/tests/design_support/scopes.rs`, which kept
    the value 69. So the nightly test failed at its first scope check, until
    the branch `conductor/storybook-support-a-mockups` set the count to 70
    on 2026-11-23.
  - On 2026-11-28 the External link sample made the Node count 76, and the
    Rust count stayed 75. The branch
    `calummoore/storybook-track-g-storybook-links-gkdf` then removed both
    counts.
  - On 2026-12-03 the branch `calummoore/element-inspection-mockups-m16-a9kk`
    added 13 library variants and, by its commit `bb430c1b7`, 30 Canvas
    screens. Its Rust check still expected 75 saved variants, and the three
    matrix snapshots missed the new screens. So the on-demand matrix stopped
    before its first comparison. The merge of the primary branch at
    `8deeac0cd` brought the comparison of paths with `sharedComponents`, so
    the count went, but the three snapshots still needed the new screens.
    Commit `bb430c1b7` listed them. The two top bar snapshots gained 30
    lines. The tag chip snapshot gained 10 Browse states and lost 41
    screens that show Inspect, because the head with its Tags row moved to
    Browse. The matrix then passed 27 of 27 tests.
  - On 2026-12-03, #664 (commit `e7631becf`) added 7 design screens to
    `inventory.json`, but only 6 lines to each top bar snapshot. It left out
    `design/library/chrome/top-bar -> design/canvas/stories/storybook/changes-filter`,
    and it wrote the counts 114, 211, and 111 before it added that screen.
    The first pull request run of the matrix, on #705, failed on the
    snapshot `top_bar_shared_rules`. #705 added the line on 2026-12-04.
- **Related:**
  - [removal-branch-action-row-target.md](removal-branch-action-row-target.md):
    its option B adds entries to `tests/fixtures/design/inventory.json` and
    `tests/fixtures/design-library/browser-inventory.json` by hand, two of
    the copies that D replaces.
  - `plans/follow-ups/design-library-variant-single-list.md`: the same
    browser inventory and a shared fix. Its option B derives the library
    entries of the browser inventory from `sharedComponents`. D here derives
    the whole browser inventory from one list. Give the two changes one
    design.
  - `plans/follow-ups/design-views-draw-unregistered-links.md`: the same
    adoption table. Its options check the drawn shared link with no page
    list. A new screen that draws the link then needs no adoption edit for
    that rule.
  - `plans/follow-ups/design-helpers-copy-html-reads.md`: the same files.
    Its option C changes the class, text, and walk reads of
    `tests/helpers/design_appearance_views.ts` and the import of
    `withAncestors` in `tests/helpers/design_catalogue_checks.ts`. G here
    replaces the startup list at `design_appearance_views.ts:17-21`, and D
    here changes the inputs of `inventoryViolations` at
    `design_catalogue_checks.ts:27`. The changes touch other lines and do
    not conflict.
- **Recommendation:** D and G. D gives the three runners one list of design
  screens, and G, which Cal chose on 2026-12-04, derives the top bar lists
  from it.
- **Action:** fix after merge, apply D and G, because they reach three test
  harnesses and serve every branch that adds a design screen. Cal chose G on
  2026-12-04, and #705 applied H on the same day, so H needs no more work.
