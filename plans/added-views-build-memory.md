# Build Memory When Many Views Are Added

Status: Active. On branch `calummoore/build-memory-when-most-views-are-added-i4cl`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says.

A `mokly build` with Changes whose base has no Mokly configuration treats every
head view as added. On Conductive #709 (`fa86dd8b1` against `1b50a5d43~1`,
1,746 entries and 6,868 views), the core reaches 5.8 GiB on `mokly-build-v11`.
A 6.8 GB unit OOM-kills the build. A research run of this branch on 2026-12-07
measured the cause on `main` at `dd92c9bca`, with allocation counts of a real
build:

- The consumer of the view pass keeps a rule observation for every rule of
  every stylesheet of each added view until the closing comparison. That is
  498 KB for each added screen view and 56 KB for each added component view,
  2,073 MB in total. Only 16% of those rules give a rule record.
- The closing builds 857,564 affected-consumer evidence items for 278 impacted
  components. Each item copies the consumer's entry address with its complete
  wire props: 413 MB, plus 848 MB of addresses as JSON. The step grew the core
  from 3.92 to 5.68 GiB in 4.5 s, before a watchdog stopped it.
- Move pairing renders every added entry one at a time, also when no removed
  entry can pair with it. That took 310 s on the research machine. The timing
  log of the performance orchestrator shows 195.5 s on E2B, against 2.6 s for
  a normal #709 build.
- The build keeps three copies of the 822,108 rule records, 166 MB each.

The performance orchestrator answered the research report for Cal on
2026-12-07: item 1 A, item 2 A, item 3 A, and item 5 A, in one pull request,
with the milestones in the order 3 A, 5 A, 1 A, 2 A. None of the chosen
options changes a protocol rule. Item 4, the CSS analysis on one consumer
thread: A, in a later branch after 1 A and 2 A merge, with its own
measurement. `plans/follow-ups/consumer-thread-css-analysis.md` records it,
with an option B that its fresh check found after the answer. The rejected
options, with their reasons from the report:

- Item 1, the observations. B, a spill to the private stage: same end-of-pass
  peak as A, with disk that grows with the views and a protocol change. C,
  component views first: a protocol change of the stream order and Large
  effort. D, no rule records for added views: changes the output and three
  protocol pages. E, an evidence budget that makes Changes unavailable: a new
  rejection.
- Item 2, the affected records. B, compact records in `build` only: changes
  the single review result of `mokly-comparison.md`. C, no affected consumers
  for an added component: changes the output and two protocol pages.
- Item 3, move pairing. B, parallel signatures: Medium effort, kept as the
  wider fix. C, a buffer of move-pairing renders: saves little for a large
  pull request.
- Item 5, the record copies. B, one shared copy for every reader, and C, shared
  strings: Medium effort for less gain than A in `build`.

The performance orchestrator fixed these bars on 2026-12-07, before any data:

- Local proof: byte-identical output against `main`, with an empty
  `diff -r --no-dereference` and an equal manifest of every path (type, mode,
  size, and SHA-256), for #709 with `--base 9d94cdcc`, #709 with the one-week
  base `d4af7873d`, and `examples/basic` with and without Changes. Standard
  error equal byte for byte, apart from one React warning, as decision 2
  below says. Standard output equal after masking durations only. The
  branch's all-added build finishes on the research machine under
  the unit limits (`MemoryMax=6800M`, `MemorySwapMax=1500M`), with four
  sidecars and no local move guard, and reports its peak and the core RSS at
  the end of the pass and in the closing. The measurement counts on the
  branch: observations at the last view, rule records, affected evidence
  items, and their bytes.
- The official check on E2B, which the performance orchestrator runs on the
  final source SHA. O1: #709 with `--base 9d94cdcc`, 6 alternating untimed
  pairs: equal output digest in 6 of 6, mean time at most 1.0% slower than
  `main`, peak use at most 2% higher on the mean, and lowest MemAvailable at
  most 200 MiB lower than `main` in each pair. O2: the all-added build, 3
  alternating untimed pairs: equal output digest in 3 of 3, lowest
  MemAvailable at least 1,024 MiB and swap use under 100 MiB in every branch
  run, and a mean time not slower than `main`. The performance orchestrator
  merges after green CI when O1 and O2 pass.

Decision 2, on 2026-12-07: the performance orchestrator changed the standard
error bar of the local proof for Cal, with option A. It chose after the
`main` baselines of Milestone 8 and before any branch data. Milestone 8 holds
the rule. The evidence of the two `main` runs of each build:

- #709 with `--base d4af7873d`: standard error held only React's warning
  pair "React does not recognize the `originX` prop on a DOM element", and
  the same for `originY`. One run printed the pair 4 times, the other 5
  times. Everything else was equal.
- #709 with `--base 9d94cdcc`: the same pair, 3 times in each run.
- React prints each development warning once in each process. Mokly
  forwards that output once for each sidecar process, and the number of
  processes changes between runs.
  [The follow-up item on repeated consumer output](follow-ups/consumer-stderr-repeats-per-sidecar.md)
  records the same pair on #709. The branch core can also change the number
  of processes as a correct result.

The rejected options:

- B, compare only the set of distinct lines: it also ignores the count and
  the order of Mokly's own messages.
- C, rerun each build until both cores print the same count: each run takes
  about 3 minutes, and the check can fail on every rerun when the process
  count differs.
- D, keep the bar unchanged: the check fails at random for both cores.

The options check of the decision ran after the answer. It kept A and added
two options, which the performance orchestrator received:

- E, split standard error by source with a wrapper around Node, and compare
  the forwarded lines only as a set: Medium effort. It gives the same
  verdicts as A on these four builds, because the `main` runs forward no
  other consumer line. It is the wider fix of the class, and this proof does
  not need it.
- F, fix the product first with option A of the follow-up item above, so
  that each distinct consumer line prints once: Medium effort. It changes
  the terminal output, needs Cal's answer on that item, and delays this
  memory fix by one pull request.

Out of scope: item 4, the head-only view pass of WS 599
(`plans/head-only-builds-view-pass.md` on branch
`calummoore/build-head-only-builds-in-the-view-pass-a4qm`), Serve memory
beyond what the shared code changes, and the per-view usage and validation
facts, which `mokly-export.md` accepts. This branch does not edit the files
that the WS 599 plan changes, `crates/mokly-compare/README.md` included,
whose text stays true after this change.

Contract owners. No requirement changes, so no protocol page changes:

- [CSS attribution membership](../docs/protocol/mokly-css-attribution-membership.md):
  a selector with no match gives no record, and a stylesheet whose changed
  rules all match nothing gives one `excluded` record.
- [CSS attribution rules](../docs/protocol/mokly-css-attribution-rules.md):
  rule identity and the matching of an added view.
- [Component comparison schema](../docs/protocol/mokly-component-review.md):
  the affected-consumer record and its evidence.
- [Comparison](../docs/protocol/mokly-comparison.md): the review result v8,
  which stays in memory and which no host writes.
- [Moves](../docs/protocol/mokly-moves.md): a pair joins one removed and one
  added entry of the same kind.
- [Build view pass](../docs/protocol/mokly-build-pass.md).
- The READMEs of [mokly-css](../crates/mokly-css/README.md) and
  [mokly-model](../crates/mokly-model/README.md).

## Design

Each design call below is my call of 2026-12-07. None passes the decision test
of the `decisions-and-findings` skill: a rule on `main`, the behaviour of
`main`, or the answer of 2026-12-07 settles each one.

### Move pairing renders only entries that can pair

- `identical()` in `crates/mokly-compare/src/moves.rs` computes the signature
  of an added entry only when an unblocked removed entry of the same kind and
  the same role exists. The role is whether the entry is a variant, the key
  that its hash groups already use. It computes the signature of a removed
  entry only when an unblocked added entry of the same kind and role exists.
  My call: this is the exact set that `identical()` can pair, so no pair, no
  ambiguity diagnostic, and no later pass changes.
- The guard runs in each iteration of the identical pass, with the candidates
  of that iteration. `move_similarity::apply` keeps its own guard.
- A signature that the guard skips can no longer fail move pairing. My call:
  `move_similarity::apply` already asks for no evidence when no candidate
  exists, so the evidence of an entry that cannot pair is not part of the
  contract. The view pass reads every view, so a composition failure of such
  a view still fails there: in the head validation for a head view, and in
  the base validation of the unpaired base views for a removed entry. Only
  the step that reports the failure changes. A resource read that only move
  pairing made for such an entry no longer runs.

### The build keeps one copy of the rule records

- `Engine::run_view_pass` in `crates/mokly-compare/src/build_comparison.rs`
  clears the per-view rule records of the review result, also of the variants
  under a parent, after `finish_comparison` returns. Only `build` and
  `publish` run the view pass, so Serve keeps its records.
- My call: the entry details read the records from the classification
  (`crates/mokly-compare/src/projection_detail.rs:30-37`), and no step of
  `build` reads `ReviewView.rules`. The review result stays in memory and no
  host writes it, under `mokly-comparison.md`, so the output does not change.
  The evidence schema of `mokly-css-attribution-membership.md` places each
  record in the `rules` list of a review view. `finish_comparison` still
  fills that list, and only the build drops it after the closing.

### Observations keep only what the closing reads

- Prune at the source. `attribution::observe_owned` in
  `crates/mokly-css/src/attribution.rs` keeps a selector only when it is
  unresolved or has a match, and a rule only when it keeps a selector. When a
  call keeps no rule but its matching had at least one changed rule, it keeps
  one marker rule with the stylesheet, an empty identity, and no selectors.
  `attribution_records::reduce` already counts every rule's stylesheet as
  examined and gives an examined stylesheet with no record one `excluded`
  record. My call: a marker rule needs no new field on `PageObservation` and
  no change of the reducers. Its doc comment states the meaning.
- Keep one match proof for each distinct containment chain, input chain, and
  trusted owner of a selector. `ContainmentPath` gets an identity accessor for
  its shared link. My call: every reader of a match proof, `own_root`, `kept`,
  `owner`, and `changes_owner`, gives the same answer for equal chains, and
  `reduce` collects the owners into a set. The trusted owner is the owner of
  the call, the same for every proof of one call, so the key holds only the
  identities of the region link and the input link. When both sides use one
  tree, the before and the after match of one element share one chain, so
  they keep one proof.
- Share the strings. `RuleObservation.stylesheet` becomes an `Arc<str>` made
  once for each view and stylesheet. `RuleObservation.identity` becomes an
  `Arc<RuleIdentity>`, and `OwnPageMatches` keys on it. The consumer interns
  each identity in one interner for each comparison, keyed by value, so equal
  rules of every view share one copy. My call: interning in `mokly-compare`
  shares the copies even when the 16 MiB resource memo evicts a diff, and it
  does not change the serialized form of `RuleChange`. The route is made
  once for each observation call, so a view keeps one copy for each owner
  and each document context that observes the stylesheet. The consumer
  interns the rules of each view after `observation::merge`, so no signature
  of `mokly-css` changes, and the interner ends with the view stream.
- `rule_weight::rules` keeps charging each view for the identity text that it
  references, and each rule pays for the full allocation of its route and
  its identity. My call: the reuse charge of Serve stays an upper bound of
  the real memory, so the 32 MiB reuse bound holds. The
  [kept view charge item](follow-ups/kept-view-charge-misses-new-fields.md)
  keeps its class, and this change adds no field that the charge misses.
- `SelectorProof.selector` stays a `String`. My call: after the prune, about
  5 KB of selector text remains for each added screen view.

### Affected records share addresses and instance strings

- `ComponentUsageContext.entry` in `crates/mokly-model/src/review_affected.rs`
  becomes an `Arc<ReviewEntryAddress>`, and the fields `component_id` and
  `instance_key` of `AffectedInstance` become `Arc<str>`. `mokly-model`
  enables the `rc` feature of `serde`, as `mokly-render` and `mokly-sidecar`
  do. The JSON stays the same. ts-rs maps `Arc<T>` to `T` and `Arc<str>` to
  `string`, and neither type is exported to TypeScript, so
  `cargo xtask generate-types` writes no change.
- `UsageView.entry` and the strings `key` and `component_id` of `InstanceLink`
  in `crates/mokly-compare/src/comparison_views.rs` become the same shared
  types. `affected::collect` clones the shared values into each evidence item.
  The consumer and `reuse_usage` build them once for each view.
- My call: the details read only the consumer path, the side, the context
  kind, the context entry path, the view axes, the last instance, and the
  chain length of each item
  (`crates/mokly-compare/src/projection_reference.rs:45-75`,
  `crates/mokly-compare/src/projection_affected.rs:23-115`), and
  `review_order::normalize` keys the evidence by its serialized chain, so
  shared values change no record and no order.

### Implementation and checks

- The orchestrator of this workspace delegates each product milestone to the
  `non-ui implementor` action of the `models` skill and the README edits to
  the `docs implementor` action. No implementor session starts before the
  performance orchestrator sends "go", because the shared Codex login is at
  its rate limit.
- Each product milestone adds its red tests first. A new signature or a new
  type first gets a body or a value that gives the old behaviour, so that the
  test compiles and fails on an assertion. After the fix, the implementor
  breaks the change on purpose, sees each test fail, and restores it. The
  failing outputs go under `.context/added-views-build-memory/red/`.
- The measurements of this plan run as systemd user units with
  `MemoryMax=6800M` and `MemorySwapMax=1500M`, one at a time, with the
  scripts under `.context/build-memory-added-views/`.

## Milestone 1: Documentation and protocol

Depends on: none

No requirement changes. The protocol pages already state each rule that this
change keeps.

- [x] Check each contract owner above against the design. No gap needs a
      decision.
- [x] Record item 4 as `plans/follow-ups/consumer-thread-css-analysis.md`.

## Milestone 2: Move pairing renders only entries that can pair

Depends on: 1

- [x] Red tests in `crates/mokly-compare/src/_tests_/move_guard_tests.rs`,
      because `moves_tests.rs` would pass 300 lines, with a `MoveEvidence`
      double that counts the signature calls:
  - [x] `an_added_entry_with_no_removed_candidate_renders_no_signature`: a
        base with "home" and a head with "home" and "new" pair nothing and ask
        for no signature.
  - [x] `entries_of_different_kinds_render_no_signature`: a removed page and
        an added screen pair nothing and ask for no signature on either side.
  - [x] `a_component_parent_with_only_removed_variants_renders_no_signature`:
        an added component parent and a removed component variant ask for no
        signature.
- [x] Add the guard to `identical()` in `crates/mokly-compare/src/moves.rs`.
- [x] Update `a_nonmatching_declaration_blocks_every_later_signal` in
      `moves_tests.rs`. Its double expected a signature of the removed entry,
      which now has no partner, so it now expects no evidence call.
- [x] Break each condition of the guard on purpose, see a new test fail each
      time, and restore it.
- [x] Run `cargo nextest run -p mokly-compare`.

Evidence: `.context/added-views-build-memory/red/milestone-2-before.txt` and
`.context/added-views-build-memory/red/milestone-2-break.txt`.

## Milestone 3: The build keeps one copy of the rule records

Depends on: 2

- [x] Red test in `crates/mokly-compare/tests/build_pass_tests.rs`:
      `a_build_pass_keeps_rule_records_only_in_the_classification`. A
      fixture whose stylesheet change gives a view rule records. After
      `compare_pass`, a classification document holds the records, and every
      review view, also under a parent, holds none.
- [x] Clear the review's per-view records after `finish_comparison` in
      `Engine::run_view_pass`.
- [x] Break the change on purpose, see the test fail, and restore it.
- [x] Run `cargo nextest run -p mokly-compare` and `cargo nextest run -p mokly-cli`.
      The CSS engine tests, which read the review of `compare_prepared`, keep
      their records.

Evidence: `.context/added-views-build-memory/red/milestone-3-before.txt` and
`.context/added-views-build-memory/red/milestone-3-break.txt`.

## Milestone 4: Observations keep only matched or unresolved selectors

Depends on: 3

- [x] Red tests in `crates/mokly-css/src/_tests_/attribution_prune_tests.rs`,
      because `attribution_tests.rs` would pass 300 lines:
  - [x] `observe_keeps_only_matched_or_unresolved_selectors`: an added
        stylesheet with a rule that matches an element through one of its two
        selectors, a rule that matches none, and an unresolved rule keeps two
        rule observations: the matched selector and the unresolved one.
  - [x] `a_stylesheet_whose_changed_rules_match_nothing_keeps_one_marker`:
        `observe` keeps one marker rule, and `attribute` gives the page one
        `excluded` record with an empty selector and the entry owner.
  - [x] `an_unresolved_whole_sheet_keeps_its_unresolved_record`, also when a
        marker of the same route merges with it.
- [x] Prune in `observe_owned` and keep the marker rule. Document the marker
      on `RuleObservation`.
- [x] Break each condition of the prune and of the marker on purpose, see a
      test fail each time, and restore them.
- [x] Run `cargo nextest run -p mokly-css -p mokly-compare -p mokly-render`.

Evidence: `.context/added-views-build-memory/red/milestone-4-before.txt` and
`.context/added-views-build-memory/red/milestone-4-break.txt`.

## Milestone 5: One match proof for each distinct chain

Depends on: 4

- [x] Red test in `crates/mokly-css/src/_tests_/attribution_prune_tests.rs`:
      `observe_keeps_one_proof_for_each_distinct_chain`. A selector that
      matches three elements in one component region keeps one proof, and
      one that matches elements in two regions keeps two. In an owned call,
      two elements in one region with different input chains keep two
      proofs.
- [x] Add the identity accessor to `ContainmentPath` and deduplicate the
      proofs in `observe_owned`.
- [x] Lower the proof and copy counts of three tests that use one tree for
      both sides from 2 to 1:
      `linked_and_inline_proof_share_storage_after_the_tree_is_released`,
      `attribution_consumes_observations_without_cloning_their_ancestry`,
      and `detached_inline_and_linked_proof_expose_the_same_physical_regions`.
- [x] Break each part of the deduplication on purpose, see the test fail each
      time, and restore it.
- [x] Run `cargo nextest run -p mokly-css -p mokly-compare -p mokly-render`.

Evidence: `.context/added-views-build-memory/red/milestone-5-before.txt` and
`.context/added-views-build-memory/red/milestone-5-break.txt`.

## Milestone 6: Observations share routes and identities

Depends on: 5

- [x] Change `RuleObservation.stylesheet` to `Arc<str>` and
      `RuleObservation.identity` to `Arc<RuleIdentity>`, with deep copies
      first, and move every user: `attribution.rs`, `attribution_records.rs`,
      `observation.rs`, `inline_attribution.rs`, `comparison_resources.rs`,
      `inline_styles.rs`, `owned_styles.rs`, `owned_style_instances.rs`,
      `comparison_consumer.rs`, `rule_weight.rs`, and their tests.
- [x] Red tests:
  - [x] `crates/mokly-css/src/_tests_/attribution_prune_tests.rs`:
        `the_rules_of_one_view_and_stylesheet_share_one_route`.
  - [x] A new `crates/mokly-compare/src/_tests_/identity_interning_tests.rs`:
        `two_views_of_one_changed_rule_share_one_identity`.
- [x] Make one route for each view and stylesheet, and intern the identities
      in one interner for each comparison.
- [x] Break the sharing on purpose, see each test fail, and restore it.
- [x] Run `cargo nextest run -p mokly-css -p mokly-compare -p mokly-render -p mokly-server`.
- [x] Update the attribution paragraphs of `crates/mokly-css/README.md`: what
      `observe` keeps, the marker rule, and the shared routes and
      identities. Action: `docs implementor`.

Evidence: `.context/added-views-build-memory/red/milestone-6-before.txt` and
`.context/added-views-build-memory/red/milestone-6-break.txt`.

## Milestone 7: Affected records share addresses and instance strings

Depends on: 6

- [x] Change the types with deep copies first: `ComponentUsageContext.entry`
      to `Arc<ReviewEntryAddress>`, `AffectedInstance` to `Arc<str>` fields,
      `UsageView.entry`, and the `key` and `component_id` of `InstanceLink`.
      Enable the `rc` feature of `serde` in `crates/mokly-model/Cargo.toml`.
      Move every user: `affected.rs`, `comparison_consumer.rs`,
      `reuse_usage.rs`, `projection_reference.rs`, and the projection tests.
      `review_order.rs` reads the path and the chain through the pointers.
- [x] Red test in a new `crates/mokly-compare/src/_tests_/affected_sharing_tests.rs`:
      `evidence_items_share_the_view_address_and_instance_strings`. One view
      with a nested impacted instance gives items whose context address is
      the usage view's allocation and whose chain strings are the usage
      links' allocations.
- [x] Share the values in `affected::collect`, the consumer, and
      `reuse_usage`.
- [x] Break the sharing on purpose, see the test fail, and restore it.
- [x] Run `cargo xtask generate-types` and check that it writes no change.
- [x] Run `cargo nextest run -p mokly-model -p mokly-compare -p mokly-server -p mokly-cli`.
- [x] Check `crates/mokly-model/README.md` against the changed types, and
      update it when a sentence is stale. Action: `docs implementor`.
      No sentence names the old field types, so the README needs no change.

Evidence: `.context/added-views-build-memory/red/milestone-7-before.txt` and
`.context/added-views-build-memory/red/milestone-7-break.txt`.

## Milestone 8: Local proof

Depends on: 7

Save every output, manifest, log, and count under
`.context/added-views-build-memory/proof/`, and name the files here.

- [x] Build the release cores of `main` and of the branch head, and run both
      with one build of the workspace packages, because this change touches
      no package:
  - [x] `main` at `49a233706`.
  - [x] The branch head.
- [x] Run each build below twice with the `main` core first, and compare the
      two runs with the same method. When `main` differs from itself, report
      the difference to the performance orchestrator before the comparison
      with the branch.
- [x] Byte proof against `main`, each with an empty `diff -r --no-dereference`
      and an equal manifest of type, mode, size, and SHA-256 for every path:
  - [x] #709 at `fa86dd8b1` with `--base 9d94cdcc`.
  - [x] #709 with `--base d4af7873d`.
  - [x] `examples/basic` with `--no-changes`.
  - [x] `examples/basic` with `--base e7631becf`, the commit before #714
        changed it.
- [x] For the same four builds, standard error under decision 2:
  - Remove from both sides only the lines of React's warning "React does
    not recognize the `…` prop on a DOM element". Compare the rest byte for
    byte.
  - The set of distinct removed lines is equal between the two cores.
    Report the count of removed lines of each run.
  - Remove no other line. Another line that differs between the cores fails
    the bar, unless the same line also differed between the two `main`
    runs. Then report it to the performance orchestrator with that evidence
    before judging the bar.
- [x] For the same four builds, standard output equal after masking
      durations only.
- [x] The all-added build of #709 (`--base 641a12f43`) on the branch finishes
      under the unit limits with four sidecars and no local guard. Record its
      peak, the core RSS at the end of the pass, and the core RSS in the
      closing.
- [x] Apply the measurement patch to the branch locally and record the counts
      of the all-added build: observations at the last view, rule records,
      affected evidence items, and their bytes.
- [x] Send the proof of the proven head `04107ac42` to the performance
      orchestrator. The final source SHA for O1 and O2 follows in Milestone 9.

On 2026-12-08 the performance orchestrator chose, for Cal, that the local
proof runs on the head before the merge of `main`, against `main`
`49a233706`, and that O1 and O2 cover the merged SHA. The rejected option:
repeat the byte proofs after the merge against new `main` runs.

Evidence: `.context/added-views-build-memory/proof/m8-summary.md`, with the
results under `.context/added-views-build-memory/proof/results/`,
`all-added/`, and `all-added-measure/`, and the logs
`.context/added-views-build-memory/logs/m8-baselines-2.log` and
`m8-branch.log`.

## Milestone 9: Verification, commit, review, and pull request

Depends on: 8

- [x] Run `cargo xtask check --suite repository`, then the complete gate
      `cargo xtask check`, or the remote run of
      `docs/protocol/remote-verification.md` when a local tool is missing.
- [x] Merge `origin/main` with the `git-merge` skill. Compute
      `git diff <main>...<head> -- <runtime files> | git patch-id --stable` on
      the proven head `04107ac42` and on the merged head, with one pathspec
      that leaves out `_tests_/`, `tests/`, `plans/`, `docs/`, Markdown, and
      `.test.ts` files. Send both values to the performance orchestrator
      before the push. When they differ, report it first.
- [x] Commit with Conventional Commits and push the branch.
- [x] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings, then
      apply the fix rule: fix the `fix now` findings, record follow-up items
      under `plans/follow-ups/` for the rest, re-review once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.
- [ ] Send the final source SHA to the performance orchestrator for O1 and
      O2, after the review fixes.

Gate, 2026-12-08: the complete gate `cargo xtask check` ran locally, because
`BLACKSMITH_ORG_TOKEN` is unset. It passed `repository` (3,646 Rust tests with 2
skipped, and the doc tests) and `viewer` (4,382 Node tests) at `abd7e60f3`. In
`browser`, a disk guard stopped it when free disk fell under 14 GiB, the disk
rule of this workspace. Then `--suite browser` passed alone (926 specs) at `abd7e60f3`, and
`--suite cloud-fixtures` passed at `05f848951` (16 fixture files match, 6
dogfood tests). `05f848951` adds tests only. The next suite,
`cloud-toolchain-pins`, cannot pass on this computer, because `terraform` and
`helm` are missing, and the cloud builds need more disk than the rule leaves.
The remote run cannot start, because the Blacksmith CLI is missing and the org
has no Blacksmith secret. The CI of the pull request runs every suite. The
first gate run failed in one test only because the `PATH` of its unit had no
`rustdoc`. The later runs add `/usr/local/cargo/bin`.

Merge, 2026-12-08: `fe87c55d9` merges `main` `678f5c307`. The runtime patch-id
is `1d31bb9a212ffe8dba3addca36d49ba1bd66e9c7` on the proven head `04107ac42` and
on the merged head. The performance orchestrator got both values before the
push.

Review, 2026-12-08: round 1 on `abd7e60f3` gave two Low test findings. `05f848951`
fixes both. Their wider fixes, one problem outside the scope, and the kept
option B of item 3 are follow-up items in `fe8d648d6`. Round 2 on `fe8d648d6`:
one Low test finding, an interner for each entry pair, which `a96b68f01` fixes. Its wider fix, the interner in the resource memo, is a follow-up item in `37fbc58c3`.

Evidence: `.context/added-views-build-memory/logs/m9-gate2.log`, `m9-browser.log`,
`m9-fixtures.log`, `m9-orch-fixes.log`, and `m9-orch-fixes2.log`, the review folder
`.context/reviews/calummoore/build-memory-when-most-views-are-added-i4cl/`, and the
item checks under `.context/added-views-build-memory/item-checks/`.
