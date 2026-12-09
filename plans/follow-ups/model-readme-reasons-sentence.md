# Model README ties the reasons rule to before

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from the check of finding 7 of round 1 of the review
  of branch `calummoore/smaller-json-milestone-7-family-files-jxf1`, which
  found it outside the scope.
- **Location:** `crates/mokly-model/README.md:117-122`.
- **Reason:** The sentence is on `origin/main`, and the README fix of the
  branch that found it changed only another sentence of the same paragraph.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **`reasons`:** the classification reasons of an entry in a detail file,
    which say why Changes includes the entry.
  - **`before`:** the base side of a ready current screen or component in a
    detail file. It holds the base path, the title, the saved props and, on a
    component, the supplied slots.
- **Background:**
  - `crates/mokly-model/README.md:106-126` says what detail validation checks.
    It is part of the paragraph at lines 62-126. Its sentences that start
    "Detail validation checks" are at lines 94 and 106.
    Lines 117-120 describe the optional `reasons` of each entry, and they link
    the entry details contract. Lines 120-121 then say that a view's `state`
    and `ignoredIds` travel with its `resourceEvidence`. They also say that
    `before` names the base side of a ready current screen or component.
  - Line 122 follows: "Ready included entries carry it even when their usage
    workspace is unavailable." Its "it" refers to `before`, the field of the
    sentence before it.
  - The contract gives that rule for `reasons`.
    `docs/protocol/mokly-entry-details.md:83-86` says that ready included
    current and removed entries carry `reasons`. It also says that reasons
    are independent of the workspace and remain available before usage is
    proven.
  - Only a ready current screen or component that has a base side carries
    `before`, under `docs/protocol/mokly-entry-details.md:73-76`. So an added
    entry, a page or a document carries `reasons` and no `before`.
  - The code agrees with the contract.
    `crates/mokly-model/src/detail_context.rs:143-150` requires `reasons`
    exactly on ready included entries. Lines 151-156 require `before` exactly
    on ready current screens and components whose change is not `added`.
  - On 2026-12-02 commit `af84622d8` changed the `reasons` sentence of the
    same paragraph, so that it links the entry details contract. It left the
    sentence of line 122 as it was. `origin/main` has the same sentence, at line 85.
- **Problem:** The sentence at line 122 gives the workspace rule of `reasons`
  as a rule of `before`. As written, it says that every ready included entry
  carries `before`, which is false for added entries, pages and documents.
- **Impact if no action:** A reader of the crate documentation can expect
  `before` on entries that never carry it, or miss that `reasons` stays
  without a workspace.
- **Root question:** What should the model README say about the entries that
  carry `reasons`, so that it stays true?
- **Options:**
  - **A.** Name `reasons` in the sentence, and move it directly after the
    `reasons` sentence. It then reads: "Ready included entries carry
    `reasons` even when their usage workspace is unavailable." Effort: Small.
  - **B.** Delete the sentence. The linked section of the entry details
    contract already holds the rule, so the README keeps one link and no
    copy. Effort: Small.
  - **C.** Replace the sentence with the checks that the crate runs. Detail
    validation requires `reasons` exactly on ready included entries, with
    `ContractViolation::DetailReasonsPresence`. It requires `before` exactly
    on ready current screens and components whose change is not `added`, with
    `ContractViolation::DetailComparison`. Effort: Small.
- **Left out:** A test or a lint of the README wording. The `testing` skill
  gives doc prose no test, and a lint is a new gate that needs the user.
- **Wider fix:** None. The one-home rule of the `documentation` skill already
  covers the class: each fact lives in one place, and other docs link to it.
  B applies it.
- **Previous examples:** Commit `af84622d8` corrected the "detail-root
  `reasons`" wording in the same paragraph and in
  `crates/mokly-static/README.md`. Both sentences still described the
  per-entry file.
- **Related:**
  - [record-position-text-rule.md](./record-position-text-rule.md): the same
    paragraph. Its option D rewords the position sentence at
    `crates/mokly-model/README.md:113-116`, in the paragraph at lines 62-126,
    whose lines 117-122 this item edits. Make both
    edits in one pass when both apply. The options do not conflict.
  - [model-readme-passes-300-lines.md](./model-readme-passes-300-lines.md): the same file. It splits `crates/mokly-model/README.md` and moves the paragraph at lines 62-126 into a sibling page. The branch that lands second moves the edited sentence or updates the citation. Neither item waits for the other.
  - [receiver-read-model-validation.md](./receiver-read-model-validation.md): a weak link, the same file. That post-merge task cites the context rules and the receiver example of `crates/mokly-model/README.md`, beside the lines that this item rewords. Neither item waits for the other.
- **Recommendation:** B. It removes the wrong copy, and the linked contract
  keeps the rule in one place. A later contract change then cannot make the
  README wrong again.
- **Action:** fix after merge, apply B, because the sentence is on
  `origin/main`, outside the README lines that the branch that found it
  changed.
