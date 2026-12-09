# Cloud pages repeat the receiver version gates

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from finding 86 of round 2 of the implementation
  review of the branch `calummoore/comparison-copies-by-reference-nvrk`,
  "Cloud compatibility leaves out the ownership gate": the wider fix that the
  branch split off, and two problems outside the scope of its check.
- **Location:** `docs/protocol/cloud/publication-upload.md`,
  `docs/protocol/cloud/mokly-artifact-compatibility.md`, and
  `docs/protocol/cloud/cloud-build-runner.md`.
- **Reason:** The wider fix has its own scope. The index 11 merge already
  updates the copies that would otherwise disagree with the receiver.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Version gate:** a check of the Mokly Cloud receiver that answers HTTP
    426 `upload-unsupported-version` to an artifact version that it does not
    accept.
  - **Ownership marker:** the `.mokly-export-artifact` file with the paths,
    sizes, and digests that the receiver uses to validate an upload.
- **Background:**
  - On 2026-12-02 the review of pull request #667 found duplicate descriptions of the
    receiver's envelope 3, marker 3 and index 10 gates. Two copies omitted
    marker 3: the build runner page and the unsupported-version message item.
  - The index 11 merge, the merge of `main` with pull request #667 into the
    branch `calummoore/json-optimisation-plan-4bg8` on 2026-12-02, corrects the two copies and uses links from ingestion,
    the exchange and the TypeScript guide. The compatibility page and upload
    page still each list envelope 3, marker 3 and index 11 and the HTTP 426
    outcome. The compatibility page separately owns object-root checking and
    the decision to use artifact versions as the boundary.
  - Release 0.14.0 shipped ownership marker 3 with upload envelope 2. Each
    producer that writes envelope 3 already writes marker 3.
  - The sandbox floor stays at 0.25.0 until an index 11 release ships.
    The receiver refuses the index 10 from 0.25.0 even when that CLI meets
    the runner floor.
- **Problem:** Two protocol pages still repeat the same receiver version
  gates: envelope 3, marker 3, index 11 and HTTP 426, at
  `docs/protocol/cloud/publication-upload.md:53-59` and
  `docs/protocol/cloud/mokly-artifact-compatibility.md:110-112`.
- **Impact if no action:** A later format change must update both copies.
- **Root question:** Where does the receiver state its version gates?

- **Options:**
  - **A.** Keep both copies with the corrected marker rule. Effort: Small.
  - **B.** State the version gates once in `publication-upload.md` and
    link to that section from `mokly-artifact-compatibility.md`. Keep the
    object-root check and producer compatibility decision there. Other
    pages link to the gate where needed. Effort: Small.
- **Left out:**
  - Remove the marker gate. It breaks the marker contract of
    `docs/protocol/cloud/publication-upload-validation.md:98-99`, which
    stays.
  - A "gated" column in the Version Boundary table of
    `mokly-artifact-compatibility.md:89-99`. It adds another copy of the
    list.
  - A test that compares the pages. The repository rules forbid a test that
    asserts the words of a protocol page.
- **Wider fix:** B. The `documentation` skill already says that each fact
  lives in one place, and two pages still copy the gate list. B puts that
  rule into effect for the gates, so a later gate change edits one list, and
  no other page counts the gates.
- **Previous examples:** Until 2026-12-02 the decision paragraph of
  `mokly-artifact-compatibility.md` called the envelope and index gates the
  only version gates, and a new sentence of the branch above said "both".
- **Related:**
  - `plans/follow-ups/unsupported-version-message-blames-service.md`: the merge corrected its marker gate. Its own question, the 426 message,
    does not wait for this item.
  - `plans/follow-ups/upload-plan-index-version-status.md`: the same cause, a
    list of the version gates that leaves out one gate. There, the rejection
    table at `docs/protocol/mokly-upload-validation.md:22` names the 426 of
    the envelope and the marker, but not of the index. Neither item waits for
    the other.
  - [receiver-read-model-validation.md](./receiver-read-model-validation.md):
    the same page. Its step 9 removes the status line of
    `docs/protocol/cloud/mokly-artifact-compatibility.md`, and B here moves
    the version gate statement of its section Version Boundary. The branch
    that lands second keeps the change of the other. Neither item waits for
    the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    the same class. It records four crate READMEs that copy the receiver's
    version numbers in five places, and their fix links the page that states the version
    gates, which B here chooses. It also records text problems of this item
    that a later branch fixes. Neither item waits for the other.
- **Recommendation:** B. One list keeps every page true when a gate changes,
  at the cost of A.
- **Action:** fix after merge, apply B, because the remaining duplicate is
  wider cleanup from the review that found the old marker omission.
