# StrictMode runs a host detail source twice

- **Severity:** Low. **Likelihood:** Common. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-10-29, from PR #224, implementation review 2.
- **Location:** `packages/viewer/src/shell/data_store.ts:108` to line 112.
- **Reason:** The problem is older than PR #224 and lies outside its diff.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **`detail` source:** the host callback of the embedded `@mokly/viewer`,
    `(entryPath, snapshotId?)`. The viewer calls it for each detail that it
    does not hold. On 2026-12-01, before pull request #649, it asked for each entry by its
    path, as `entryDetailPath` at
    `packages/viewer/src/catalogue/delivery_paths.ts:30` showed. With entry detail version 5, it asks for each family file by the
    path of the family's parent.
  - **Family:** a parent entry and its variants. An entry without variants
    is a family of one.
  - **StrictMode:** the React development mode that mounts each component,
    unmounts it, and mounts it again, to find unsafe effects.
- **Background:**
  - `packages/viewer/docs/concepts/README.md:15` (the `detail` row of section "Catalogue sources") says that the viewer calls
    the `detail` source once for each entry that it does not hold.
  - In `packages/viewer/src/shell/data_store.ts`, the effect at lines
    108-111 requests the first-load details, and the effect at line 112
    aborts the loads when the component unmounts.
  - The data controller already owns the loads: `request` at
    `packages/viewer/src/shell/data_controller.ts:132` and `abortLoads` at
    line 201. Only the two effects start and abort them.
- **Problem:** Under StrictMode, the mount replay aborts the first-load
  details and then requests them again. So a host's `detail` callback runs
  twice for the same detail, unlike the concepts README.
- **Impact if no action:** A host in development sees each detail request
  twice. A host that counts, logs, or bills these calls gets wrong numbers.
- **Root question:** How does the viewer call the host's `detail` source
  once for each detail that it needs, also under StrictMode?
- **Options:**
  - **A.** Change nothing, and state in the concepts README that StrictMode
    can call the source twice. Effort: Small.
  - **B.** Keep a pending request across the StrictMode replay. Abort it only
    when the store really unmounts or the request changes, so that the
    replay reuses it. Effort: Small.
  - **C.** Start the first-load requests from the data controller when the
    store creates it, not from the effect, so that the StrictMode replay of
    the effects neither aborts nor repeats them. The controller starts each
    request once and shares its result. Effort: Medium.
- **Left out:** Turning off StrictMode checks for the viewer. Hosts own their
  React tree, so the viewer cannot choose that.
- **Wider fix:** C. One owner of each request removes repeats from
  every mount order.
- **Previous examples:** None found.
- **Recommendation:** C. One request owner preserves the documented single call
  through every mount order. The record first recommended B.
- **Action:** fix after merge, apply C, because the request ownership defect
  lies outside the viewer change that found it.
