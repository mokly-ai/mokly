# Catalogue sync tests build each sync by hand

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-08, from `calummoore/agents-panel-m19-usage-pools-and-overage-s8ao`, the wider fix of round 4 review finding 655.
- **Location:** `crates/mkc-billing-stripe/src/bin/stripe-catalogue/stripe_catalogue/_tests_/archive_support.rs:17-31` (`archiver`) and `:52-56` (`fixed_run_ids`), `crates/mkc-billing-stripe/src/bin/stripe-catalogue/stripe_catalogue/_tests_/sync_tests.rs:59-65`, `:115-121`, `:160-166`, `:191-197` (hand-built syncs) and `:207-211` (a copy of `fixed_run_ids`), `crates/mkc-billing-stripe/src/bin/stripe-catalogue/stripe_catalogue/_tests_/terms_tests.rs:73-79` and `:103-109` (hand-built syncs), and `crates/mkc-billing-stripe/src/bin/stripe-catalogue/stripe_catalogue/_tests_/mod.rs`.
- **Reason:** The fix edits `sync_tests.rs`, which the finding branch did not change, so it waits for its own small change.

- **Terms:**
  - **Catalogue sync:** the `stripe-catalogue` binary of `mkc-billing-stripe`, which creates or adopts the Stripe products, prices, and meter of the catalogue. `ProviderCatalogueSync` in `stripe_catalogue/sync.rs:36-40` runs it.
  - **Run ID mock:** a `unimock` mock of `RunIds` that gives a test one fixed run ID. `fixed_run_ids` builds it.
- **Background:**
  - `ProviderCatalogueSync` has three fields: `catalogue_provider`, `billing_provider`, and `run_ids`. A unit test builds it from one `Arc<Unimock>` that mocks both providers.
  - The archive tests share the builder `archiver(provider, now)` and the helper `fixed_run_ids` in `archive_support.rs`. `_tests_/mod.rs` declares that module, and both helpers are `pub(super)`.
  - The sync tests have no such builder. At commit `ebccb151c`, six sites build the sync by hand, each with the same seven lines. Four are tests in `sync_tests.rs`. Two are the helpers `assert_replaced` and `sync_with_meter` in `terms_tests.rs`, which three tests use.
  - At `ebccb151c`, `sync_tests.rs:207-211` and `terms_tests.rs:113-117` each hold a private copy of `fixed_run_ids`. The finding branch deletes the copy in `terms_tests.rs` and imports the shared helper there.
- **Problem:** The sync tests repeat the sync construction at six sites, and `sync_tests.rs` keeps its own copy of `fixed_run_ids` beside the shared one.
- **Impact if no action:** A new field of `ProviderCatalogueSync`, or a change of the run ID mock, needs an edit in each copy. Each new sync test adds one more copy.
- **Root question:** How do the catalogue sync unit tests build a sync and its run ID mock from one definition?
- **Options:**
  - **A.** Delete the copy of `fixed_run_ids` in `sync_tests.rs`, and import `archive_support::fixed_run_ids`. The six hand-built syncs stay. Effort: Small.
  - **B.** Move `fixed_run_ids` to `fixtures.rs`, beside `run()`, and import it in each test file. The six hand-built syncs stay. Effort: Small.
  - **C.** Rename `archive_support.rs` to one support module for the sync and archive tests, such as `support.rs`. Update `_tests_/mod.rs`, its module doc line, and the imports at `archive_chain_tests.rs:12`, `archive_retention_tests.rs:11`, and `archive_tests.rs:9`. Add `syncer(provider: Arc<Unimock>) -> ProviderCatalogueSync` beside `archiver`, which uses `fixed_run_ids`. Replace the six hand-built syncs with `syncer(provider)`, and delete the copy in `sync_tests.rs`. Effort: Small.
- **Left out:** A production constructor `ProviderCatalogueSync::new`, which `crates/mkc-billing-stripe/src/bin/stripe-catalogue/composition.rs:39` could also use. Each test would still pass the provider twice and the run ID mock, so C is better on every point for the tests.
- **Wider fix:** C. One builder and one run ID mock leave no copy to drift, also for each later sync test.
- **Previous examples:** The copy at `sync_tests.rs:207-211`, and the copy that commit `ebccb151c` added at `terms_tests.rs:113-117`.
- **Related:** `plans/follow-ups/catalogue-sync-order-test-gap.md`: the same file. Its option B adds a sync unit test beside the replacement test in `sync_tests.rs`. That test can use the `syncer` builder of option C here. Neither item waits for the other.
- **Recommendation:** C. It removes the copies of both the sync construction and the run ID mock, in the place where the archive tests already share theirs.
- **Action:** fix after merge, apply C, because it edits `sync_tests.rs`, which the finding branch did not change.
