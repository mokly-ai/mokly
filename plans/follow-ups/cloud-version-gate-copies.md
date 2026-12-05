# Cloud pages repeat the receiver version gates

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from finding 86 of round 2 of the implementation
  review of the branch `calummoore/comparison-copies-by-reference-nvrk`,
  "Cloud compatibility leaves out the ownership gate": the wider fix that the
  branch split off, and two problems outside the scope of its check.
  Updated on 2026-12-04, from branch
  `calummoore/element-inspection-core-answers-m25-g9kh`, pull request #715,
  with the copies that the change of the index gate to 10 left wrong.
- **Location:** `docs/protocol/cloud/publication-upload.md:53-63`,
  `docs/protocol/cloud/mokly-artifact-compatibility.md:115-133`,
  `docs/protocol/cloud/publication-ingest-lifecycle.md:126-127`,
  `docs/protocol/cloud/publication-upload-exchange.md:27-28`,
  `docs/protocol/cloud/repository-typescript.md:45-46`,
  `docs/protocol/cloud/cloud-build-runner.md:140-141`,
  `docs/protocol/cloud/publication-review.md:26-28`,
  `docs/protocol/mokly-format-versions.md:93-94`,
  `plans/follow-ups/unsupported-version-message-blames-service.md:14`, and
  `plans/follow-ups/hosted-upload-reuse-check.md:36-37` and lines 65-66.
- **Reason:** The fix edits protocol pages and follow-up items that the
  branch that found the problem does not change.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Version gate:** a check of the Mokly Cloud receiver that answers HTTP
    426 `upload-unsupported-version` to an artifact version that it does not
    accept.
  - **Ownership marker:** the `.mokly-export-artifact` file with the paths,
    sizes, and digests that the receiver uses to validate an upload.
- **Background:**
  - The receiver runs three version gates: upload envelope 3, ownership
    marker 3, and catalogue index 10. Each other version gets HTTP 426.
    `crates/mkc-mokly-contract/src/bundle_validation.rs:24-27` reads the
    envelope and the marker, `crates/mkc-mokly-contract/src/inventory.rs:59-61`
    gates the marker at schema 3, and
    `crates/mkc-mokly-contract/src/index.rs:28-36` gates the index at 10.
    `crates/mkc-mokly-contract/src/_tests_/inventory_tests.rs:73` tests the
    marker gate.
  - `docs/protocol/cloud/publication-upload.md:53-63` holds the full gate
    list: the three versions, the HTTP 426 outcome, and the refused earlier
    versions. It links `docs/protocol/cloud/mokly-artifact-compatibility.md`
    only for the decision on the producer version floor.
  - Five other cloud protocol pages restate the accepted versions:
    - `mokly-artifact-compatibility.md:115-122` restates the gate rule. On
      2026-12-02 the review of the branch above removed the gate count from
      its decision paragraph, at `:124-130`. The layout rule at `:131-133`
      says that a layout change keeps every version gate of the page.
    - `publication-ingest-lifecycle.md:126-127`: build uploads require the
      same 0.25.0 artifacts as project uploads.
    - `publication-upload-exchange.md:27-28`: cloud builds use the same
      contract with their attempt token.
    - `repository-typescript.md:45-46`: the runner fallback and its minimum
      version.
    - `cloud-build-runner.md:140-141`: "`MIN_MOKLY_VERSION` is 0.25.0, the
      first release that writes upload envelope 3 with catalogue index 10,
      the only versions the receiver accepts." It leaves out the marker 3
      gate. `MIN_MOKLY_VERSION` is in
      `crates/mkc-build-sandbox/src/versions.rs:6`.
  - `plans/follow-ups/unsupported-version-message-blames-service.md:14`
    says that Mokly Cloud reads upload envelope 3 and catalogue index 10 only
    and answers 426 to any other version. It also leaves out the marker 3
    gate.
  - Commit `a52bb078a` of 2026-12-02 raised the index gate from 9 to 10, and
    it changed only line 54 of the gate list. These copies are wrong or
    were not counted above:
    - `publication-upload.md:60-61`, in the gate list itself, refuses
      "indexes 8 and earlier", so it leaves out index 9.
    - `publication-review.md:26-28` accepts "the integer 9 only".
      `plans/follow-ups/cloud-compatibility-stale-version-claims.md`
      corrects it.
    - `docs/protocol/mokly-format-versions.md:93-94` says that Mokly Cloud
      reads upload metadata v3 and catalogue v10. It leaves out the marker
      3 gate.
    - `plans/follow-ups/hosted-upload-reuse-check.md:36-37` and lines 65-66
      say that the receiver reads and accepts index version 9 only.
  - Release 0.14.0 shipped ownership marker 3 with upload envelope 2, in
    `packages/mokly/CHANGELOG.md:984`. So each producer that writes envelope
    3 also writes marker 3, and the marker gate refuses no extra producer.
    The floor of `MIN_MOKLY_VERSION` stays right, but the words "the only
    versions" are wrong.
- **Problem:** Seven protocol pages and two follow-up items restate the
  version gates of the receiver. Three copies leave out the marker 3 gate.
  Three are still written for index 9: two accept it, and the gate list
  does not refuse it. A later gate change must find and edit every copy.
- **Impact if no action:** A reader can treat the marker version as free,
  although an unsupported marker version returns HTTP 426. The next gate
  change can leave a copy wrong.
- **Root question:** How do the cloud pages name the version gates of the
  receiver, so that they agree with the gates that it runs, now and when a
  gate changes?
- **Options:**
  - **A.** Correct each wrong copy, and keep the other copies. Add the
    marker gate to `cloud-build-runner.md:140-141`,
    `docs/protocol/mokly-format-versions.md:93-94`, and line 14 of
    `unsupported-version-message-blames-service.md`. Add index 9 to the
    refused versions of `publication-upload.md:60-61`. Correct index 9 to 10
    in `hosted-upload-reuse-check.md`. Effort: Small.
  - **B.** Keep the one gate list in `publication-upload.md:53-63`, and add
    index 9 to its refused versions. Replace the restated rule at
    `mokly-artifact-compatibility.md:115-122` with a link to that list, and
    keep its object-root sentence, because no other page states it for the
    envelope and the index. Let the other pages link the same list, and let
    each keep its local fact, such as the 0.25.0 artifacts of build uploads
    or the reason for `MIN_MOKLY_VERSION`. Correct the follow-up items as in
    A. Cost: seven pages, most of them outside the diff of the branch above,
    and two items. A reader of the Version Boundary section of the
    compatibility page follows one more link. Effort: Small.
- **Left out:**
  - Remove the marker gate. It breaks the marker contract of
    `docs/protocol/cloud/publication-upload-validation.md:98-99`, which
    stays.
  - A "gated" column in the Version Boundary table of
    `mokly-artifact-compatibility.md:95-106`. It adds another copy of the
    list.
  - A test that compares the pages. The repository rules forbid a test that
    asserts the words of a protocol page.
- **Wider fix:** B. The `documentation` skill already says that each fact
  lives in one place, but seven pages still copy the gate list. B puts that
  rule into effect for the gates, so a later gate change edits one list, and
  no other page counts the gates.
- **Previous examples:** Until 2026-12-02 the decision paragraph of
  `mokly-artifact-compatibility.md` called the envelope and index gates the
  only version gates, and a new sentence of the branch above said "both".
- **Related:**
  - `plans/follow-ups/unsupported-version-message-blames-service.md`: A and B
    here correct line 14 of that item. Its own question, the 426 message,
    does not wait for this item.
  - `plans/follow-ups/upload-plan-index-version-status.md`: the same cause, a
    list of the version gates that leaves out one gate. There, the rejection
    table at `docs/protocol/mokly-upload-validation.md:22` names the 426 of
    the envelope and the marker, but not of the index. Neither item waits for
    the other.
  - `plans/follow-ups/receiver-read-model-validation.md`: the same gates. That task adds the lenient readers to the receiver after its version gate. An index with `schemaVersion` written as `10.0` passes the receiver's probe, and the shared gate of `crates/mokly-model` rejects it with `ReadError::Version`. That task answers every rejection of the content check with HTTP 400 `upload-invalid-bundle`, whatever the reader error. So only the receiver's own version gates answer HTTP 426. The gate list of the cloud pages then stays the same, and neither item waits for the other.
  - `plans/follow-ups/cloud-compatibility-stale-version-claims.md`: the same cause and a shared wider fix. That item corrects `docs/protocol/cloud/publication-review.md:26-28`, the copy that still names version 9, and it states the spelling rule of the gates. Its option B links that page to the gate list of B here. Both B options add index 9 to the refused versions of the list, so the change that lands second finds it done. Neither item waits for the other.
  - `plans/follow-ups/hosted-upload-reuse-check.md`: the same cause. Its lines 36-37 and 65-66 still give index 9 as the only index that the receiver accepts, and A and B here correct them. Neither item waits for the other.
- **Recommendation:** B. One list keeps every page true when a gate changes,
  at the cost of A.
- **Action:** fix after merge, apply B, because it edits protocol pages and
  follow-up items outside the diff of the branch that found it.
