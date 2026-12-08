# Usage check re-encodes props to compare keys

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-08, from the branch `calummoore/sidecar-cheaper-instance-props-i3ej`, review round 2, outside the scope.
- **Location:** `crates/mokly-model/src/usage_context.rs:57-60`, in `validate_with`.
- **Reason:** `usage_context.rs` is outside the diff of the branch that found it, and that branch kept to an agreed list of files.

- **Source:** Review.
- **Category:** Performance.

- **Terms:**
  - **Props key:** the SHA-256 digest of the canonical tagged props of one instance. Since entry detail 5, a detail file record stores no `propsKey`, at `crates/mokly-model/src/public_detail_file.rs:105-117`. The file readers only compute it, and only the in-memory check compares it with the record, at `crates/mokly-model/src/usage_context.rs:58`.
  - **Tagged props:** prop values that carry a tag in a JSON array, such as `["number","1"]`, with the Rust type `ComponentWireProps` in `crates/mokly-model/src/wire_props.rs`.
- **Background:**
  - `usage_context::validate_with` checks the usage records of one in-memory `CatalogueUsage` against an index. `detail_context::validate_with` at `crates/mokly-model/src/detail_context.rs:75` calls it for each view of an in-memory `EntryDetail`.
  - No production code runs these in-memory checks today. Only tests call them, for example `crates/mokly-server/tests/http/usage_evidence_tests.rs:92` and `crates/mokly-server/tests/http/live_tests.rs:36`.
  - The detail file checks do not call them. `readers::detail` and `readers::detail_lenient` compute the props key of each table record once with `material::decode_keyed`, at `crates/mokly-model/src/detail_records.rs:132`. `FamilyValidation` and `detail_context::read` check a read file with `crates/mokly-model/src/detail_view_check.rs`, which decodes the props of each table record once more for the schema check, at line 23, and computes no key. So step 3 of the task in `plans/follow-ups/receiver-read-model-validation.md` does not run this check.
  - For each instance, `validate_with` decodes the tagged props with `usage_props` at `usage_context.rs:57`, which calls `wire_decode::decode` (`crates/mokly-model/src/wire_decode.rs:49`, with the canonical checks at lines 97-156) and fails the record with `UsageProps` at `crates/mokly-model/src/detail_validation.rs:102-107`. Then it computes `material::props_key(&props)` at `usage_context.rs:58`, which encodes the decoded props back into tagged props and hashes them, and a different key fails the record with `UsageKey`.
  - `material::decode_keyed(&ComponentWireProps) -> Result<(Props, String), WireError>` at `crates/mokly-model/src/material.rs:30` decodes the tagged props and hashes the same tagged props without the second encode. For every tagged value that the decode accepts, both keys are equal, because the decode rejects every number or object-key spelling that the encode does not write. The fragment check of the core, `crates/mokly-html/src/fragment_validation.rs:53`, already uses it.
  - The in-memory detail check `detail_validation::validate` decodes the same props earlier, at `crates/mokly-model/src/detail_validation.rs:28`, so `detail_context::validate` decodes each props value a second time.
  - The tests: Under `crates/mokly-model/src/_tests_/`, `public_detail_contract_tests.rs:171-179` and `reader_lenient_tests.rs:225-232` get `UsageProps` from the file read, through `detail_records.rs:132`. `usage_story_marker_tests.rs:43-57` gets it from the schema check, and `usage_story_marker_tests.rs:80-87` covers `UsageKey`. No test reaches the decode error of `usage_context.rs:57`.
  - `usage_context.rs:57-58` is the last place in product code that decodes tagged props and then calls `props_key`. The two other product callers of `props_key`, `crates/mokly-html/src/components.rs:116` and `crates/mokly-graph/src/fragments.rs:51`, hash props that they did not decode. Tests also decode and then encode, at `crates/mokly-model/tests/detail_files/family.rs:96` and `crates/mokly-model/src/_tests_/usage_context_tests.rs:39`.
- **Problem:** `usage_context.rs:57-60` encodes the decoded props of each instance again only to hash them, after `detail_validation::validate` already decoded the same props once.
- **Impact if no action:** Only test runs pay the extra work. The planned receiver check reads files and does not run it. A later product caller of the in-memory checks would pay one extra encode, and one extra decode, for each instance.
- **Root question:** How does the usage check verify the props of each instance and their key without work that gives no new result?
- **Options:**
  - **A.** Call `material::decode_keyed` in place of `wire_decode::decode` and `material::props_key`. A decode error still gives `UsageProps`, and a different key still gives `UsageKey`, in the same order. Add a test whose props fail the decode and carry the key of those tagged props, and assert `UsageProps`, as the fragment check's test `fragment_records_reject_props_that_fail_the_decode_with_their_own_key` does. Effort: Small.
  - **B.** Do A, and also carry the props that `detail_validation.rs:28` decodes into the context check, so that each props value is decoded once. This changes the interface between the detail checks and the context checks. Effort: Medium.
  - **C.** Change nothing. Effort: Small.
- **Left out:** A key function that hashes the tagged props without the decode stays out, because a record whose props fail the decode must still fail with `UsageProps`.
- **Wider fix:** None. After A, no product code decodes tagged props and then encodes them again to hash them, and `decode_keyed` already is the shared shortcut.
- **Previous examples:** The fragment check in `crates/mokly-html/src/fragment_validation.rs` made the same change in the branch that added this item.
- **Related:**
  - `plans/follow-ups/receiver-read-model-validation.md`: its task runs the file checks of `FamilyValidation` on uploads, not this in-memory check, so the saving does not land there.
  - `plans/follow-ups/story-recorded-props-value-kinds.md`: the same line. Its Location names the `props_key` call at `usage_context.rs:58`, which option A here replaces. The digest stays the same, so the fixes do not conflict.
  - [rust-unused-public-items-check.md](./rust-unused-public-items-check.md): the same class. The in-memory checks that this item names are `pub fn` of product modules that only tests call from outside, and option B there reports such items. Neither item waits for the other.
  - [detail-contract-error-helper-copies.md](./detail-contract-error-helper-copies.md): a weak link, the same file at other lines. Its options replace the helper `detail_context::invalid`, which `crates/mokly-model/src/usage_context.rs` imports. Neither item waits for the other.
- **Recommendation:** A. It removes the second encode, keeps every result and error, and adds the missing test, with a small change. B saves one more decode but changes an interface, which pays off only once uploads run the check.
- **Action:** `fix after merge, apply A`, because `usage_context.rs` is outside the diff of the branch that found it.
