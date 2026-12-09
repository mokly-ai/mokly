# Test-only items stay in Rust product files

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-11-18, from the branch `calummoore/mokly-stamp-early-exit`: the blocked wider fix of the first finding of its first review, and a problem that the check of that finding found outside the scope.
- **Location:** `crates/mokly-cli/src/serve_return.rs:28`, `:70`, and `:111`; `crates/mokly-compare/src/owned_style_instances.rs:212`; `crates/mokly-compare/src/owned_styles.rs:158`; `crates/mokly-css/src/containment.rs:21`; `crates/mokly-graph/src/requests.rs:14`, `:17`, `:62`, and `:94`; `crates/mokly-model/src/usage_schemas.rs:22`, `:62`, and `:109`; `crates/mokly-sidecar/src/pool_recipes.rs:155` (`Recipes::len`); `crates/mokly-sidecar/src/pool_releases.rs:3`, `:15`, `:35`, and `:52`. On the branches `calummoore/json-optimisation-plan-4bg8` and `calummoore/smaller-json-milestone-8-records-by-qmnl`: `crates/mokly-model/src/detail_records.rs:130-131`, `:196-205`; `crates/mokly-model/src/detail_keys.rs:98-99`, `:129-138`; `crates/mokly-model/src/usage_schemas.rs:73-74`, `:102-111`; `crates/mokly-model/src/detail_validation.rs:129-130`, `:140-148`.
- **Reason:** The fix that prevents new cases is a lint, and only the user can approve a new gate.

- **Source:** Review.
- **Category:** Repository rule.
- **Terms:**
  - **Product file:** a Rust source file under `crates/` or `xtask/` that is not in a `_tests_` folder or in a crate-root `tests` folder.
  - **Test-only item:** an item under `#[cfg(test)]` that is not the declaration of an external test module, such as a helper method, a counter field, an enum variant, a statement, or an inline `mod tests { … }`.
- **Background:**
  - The Rust testing rules of the shared skills say that test implementations live outside production source files. The only test code that a product file may hold is the declaration of an external test module, such as `#[cfg(test)] #[path = "_tests_/name_tests.rs"] mod name_tests;`.
  - The rule lives in the shared `rust` skill: in `SKILL.md` at lines 78-80, "Keep tests out of production files", and in `references/testing.md` at lines 3-6. Option C changes these lines.
  - The repository suite of `cargo xtask check` lists its checks in `repository_checks` at `xtask/src/check/commands.rs:119`. The lint of option B is added there.
  - On `main` at commit `4614c4a90`, eight product files hold test-only items. These are the files of the **Location** line, which gives their lines on 2026-12-08:
    - `serve_return.rs`: a `Barrier` notice variant, its match arm, and an `impl Wake` block.
    - `owned_style_instances.rs`: the method `counts`.
    - `owned_styles.rs`: the method `retained_counts`.
    - `containment.rs`: a call of `copy_tests::record()` inside a `Clone` implementation.
    - `requests.rs`: the trait methods `len` and `is_empty`, an implementation of `len`, and an `impl Request` block.
    - `usage_schemas.rs`: a `compilations` counter field, its initial value, and the block that counts.
    - `pool_recipes.rs`: the method `len`.
    - `pool_releases.rs`: an import, a `Barrier` notice variant, its match arm, and the method `synchronize_releases`.
  - The branch `calummoore/mokly-stamp-early-exit` first left its reference method `InputStamp::current` under `#[cfg(test)]` in `crates/mokly-render/src/input_stamp.rs`, and its review found it. The branch then moved the method, unchanged, into the test module `crates/mokly-render/src/_tests_/stamp_reference.rs`, as an inherent `impl InputStamp` block. A test module that `input_stamp.rs` declares can call the private functions of `input_stamp.rs`, and an inherent method needs no import, so the tests that call it stayed unchanged.
  - Later cases, on branches that are not on `main` yet. They reach `main` with the branch `calummoore/json-optimisation-plan-4bg8`, which holds the smaller catalogue JSON work. Each is a `thread_local!` counter under `#[cfg(test)]`, a `#[cfg(test)]` statement inside product logic that counts, and a `#[cfg(test)]` accessor that a test reads:
    - The branch `calummoore/json-optimisation-plan-4bg8`, commit `412ab3ff5` of 2026-12-02: `SCHEMA_COMPILATIONS` and `schema_compilations` in `crates/mokly-model/src/detail_validation.rs`, at lines 129-130 and 140-148.
    - The branch `calummoore/smaller-json-milestone-8-records-by-qmnl`, which follows that pattern: `PROPS_DECODES` and `props_decodes` in `crates/mokly-model/src/detail_records.rs`, at lines 130-131 and 196-205. `KEY_COMPUTATIONS` and `key_computations` in `crates/mokly-model/src/detail_keys.rs`, at lines 98-99 and 129-138. `SCHEMA_VALIDATIONS` and `schema_validations` in `crates/mokly-model/src/usage_schemas.rs`, at lines 73-74 and 102-111.
    - The tests `a_view_that_names_one_record_many_times_reads_that_one_record` and `a_family_check_validates_the_schema_of_each_table_record_once` in `crates/mokly-model/src/_tests_/detail_read_tests.rs`, at lines 39 and 75, read the three counters of that branch. The change of that branch asked for a test that a read checks each table record once.
  - A scan of the working tree on 2026-12-08 finds 24 product files with a `#[cfg(test)]` item that does not declare an external test module. The scan reads each `.rs` file under `crates/` and `xtask/` outside `_tests_` and `tests` folders. It counts a file with a `#[cfg(test)]` or `#[cfg(any(test, ...))]` item that is not a `mod name;` declaration. The files beyond those above are:
    - `crates/mokly-model/src/bounded_json.rs:57`, an inline `mod tests { … }`, `crates/mokly-server/src/revision_file.rs:42`, `crates/mokly-static/src/stage_writer.rs:150`, `crates/mkc-catalogue-server/src/cache.rs:122` and `xtask/src/check/runner.rs:61`.
    - `crates/mkc-billing-stripe/src/transport.rs`, `crates/mokly-compare/src/comparison_capture.rs`, `crates/mokly-compare/src/pass_read_state.rs`, `crates/mokly-platform/src/processes/tree.rs`, where line 57 is `#[cfg(any(test, feature = "mock"))]`, `crates/mokly-render/src/stylesheet_closures.rs`, `crates/mokly-render/src/stylesheets.rs`, `crates/mokly-server/src/background.rs` and `crates/mokly-server/src/background_batch.rs`.
  - No lint checks the rule.
- **Problem:** On 2026-12-08, 24 product files hold test-only code against the Rust testing rule, and nothing stops a new case. The branch above shows that a new case can appear in a normal change.
- **Impact if no action:** Product files keep test hooks and test helpers that the product never runs. New changes copy the pattern, so each later cleanup grows.
- **Root question:** How does the codebase keep test-only code out of Rust product files?
- **Options:**
  - **A.** Move the test-only items out of the product files, one file at a time. A helper method moves into an inherent `impl` block in a test module, as `stamp_reference.rs` does. A test hook inside product logic, such as a notice variant, a counter field, or a call in `Clone`, needs a test seam behind a trait instead. Keep every assertion of the tests that use them. Effort: Medium.
  - **B.** Apply A, then add an `xtask` lint that rejects a test-only item in a product file. The lint runs in the repository suite. It adds a gate, so it needs the user. Effort: Medium.
  - **C.** Allow small test-only helpers in product files, and change the Rust testing rule of the shared skills to say so. The change is in the shared skills, outside this repository. Effort: Small.
- **Left out:** Change nothing, because the code then breaks a rule that stays.
- **Wider fix:** B. The lint catches each new case. No structural fix was found, because a `#[cfg(test)]` attribute can go on any item.
- **Previous examples:** The eight files of the **Location** line, and the first commit of the branch `calummoore/mokly-stamp-early-exit`, `11569c997`, which this clone does not hold. That branch merged by squash as #341, commit `7e81903a8`. Later, the four counters of the branches `calummoore/json-optimisation-plan-4bg8` and `calummoore/smaller-json-milestone-8-records-by-qmnl` in the **Background**.
- **Related:**
  - [blob-publication-files-query-unused.md](./blob-publication-files-query-unused.md):
    a shared wider fix. Option D of that item is a lint of the same kind, for a
    product trait method that only tests call.
  - [rust-unused-public-items-check.md](./rust-unused-public-items-check.md):
    a neighbouring class. Its option B reports a public product item that
    only test code calls, such as `ViewInstance::to_record`. One `xtask`
    check can hold both rules. Neither item waits for the other.
  - [test-only-detail-expansion.md](./test-only-detail-expansion.md): the same rule. Under its recommended option, `crates/mokly-model/src/detail_expansion.rs` stays, a product file under the Terms here that only tests and the `test-support` feature compile. The lint of B here must accept or reject that module. Neither item waits for the other.
  - [entry-detail-test-only-deserialize.md](./entry-detail-test-only-deserialize.md): the same rule. Its option C puts a `cfg_attr` for tests on four types of `crates/mokly-model/src/public_detail.rs`, which the lint of B here must accept or reject. Neither item waits for the other.
  - [viewer-material-key-test-only.md](./viewer-material-key-test-only.md): the same rule for TypeScript. That item removes a viewer module that only tests import, `packages/viewer/src/data/material_key.ts`. Neither item waits for the other.
  - [mokly-production-expect-rule.md](./mokly-production-expect-rule.md): the same code. Its **Background** counts the `unwrap` calls at `crates/mokly-sidecar/src/pool_releases.rs:57-60` and `crates/mokly-cli/src/serve_return.rs:115-116`, inside `synchronize_releases` and the test-only `impl Wake`, which A here moves out of the product files. Its option D is a Clippy lint over product files, a check of the same kind as B here. Neither item waits for the other.
  - [finalized-artifact-mutation.md](./finalized-artifact-mutation.md): the same rule. Its option C adds a test-only constructor behind the `test-support` feature to the product file `crates/mokly-model/src/output/artifact.rs`, which the lint of B here must accept or reject. Neither item waits for the other.
  - [usage-slot-name-check-scans-declared-slots.md](./usage-slot-name-check-scans-declared-slots.md): the same struct. Its option A adds a set of slot names to `UsageSchemas`, whose test-only counter at `crates/mokly-model/src/usage_schemas.rs:22`, `:62` and `:109` the **Location** here names. Neither item waits for the other.
  - A weak link, the same files at other lines: [detail-contract-error-helper-copies.md](./detail-contract-error-helper-copies.md) (`detail_validation.rs:154`), [readers-build-checked-positions.md](./readers-build-checked-positions.md) (`detail_records.rs:76-92`), [story-recorded-props-value-kinds.md](./story-recorded-props-value-kinds.md) (`detail_records.rs:132`), [kept-view-charge-misses-new-fields.md](./kept-view-charge-misses-new-fields.md) and [one-sided-ignore-region-leaves-css-matching.md](./one-sided-ignore-region-leaves-css-matching.md) (`owned_styles.rs` and `owned_style_instances.rs`), and nine items whose **Location** names `crates/mokly-sidecar/src/pool_releases.rs` or `pool_recipes.rs`: [dispose-older-head-generations.md](./dispose-older-head-generations.md), [release-cleanup-replace-helper.md](./release-cleanup-replace-helper.md), [render-store-idle-work-owners.md](./render-store-idle-work-owners.md), [record-release-expect.md](./record-release-expect.md), [sidecar-maintenance-admission.md](./sidecar-maintenance-admission.md), [release-recipe-encode-under-pool-lock.md](./release-recipe-encode-under-pool-lock.md), [serve-edit-background-pass-split.md](./serve-edit-background-pass-split.md), [sidecar-idle-child-retention.md](./sidecar-idle-child-retention.md) and [serve-head-generation-preload.md](./serve-head-generation-preload.md). A here moves the test-only items of these files, and the branch that lands second updates its line numbers. Neither item waits for the other.
  - `plans/follow-ups/hot-cache-logs-each-eviction.md`: a weak link, the same `crates/mkc-catalogue-server/src/cache.rs`. That item changes the counter lines of the hot cache, beside the test-only accessors that this item names.
- **Recommendation:** B. It removes the present cases and stops new ones.
- **Action:** ask the user, because the lint adds a new gate, and only the user can approve a new gate.
