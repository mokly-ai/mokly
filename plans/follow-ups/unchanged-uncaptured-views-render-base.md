# Unchanged uncaptured views render their base again

- **Severity:** Medium. **Effort:** Large. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from branch `calummoore/conductive-compare-views-in-parallel-3fub`, option E of its decision on uncaptured views. The performance orchestrator chose option A and asked for option E as a follow-up item.
- **Location:** `crates/mokly-compare/src/comparison_preparation.rs:111`, `crates/mokly-compare/src/capture_collection.rs:71`, `crates/mokly-compare/src/capture_generation.rs:76`, and `crates/mokly-graph/src/session_render.rs:137`.
- **Reason:** It needs a new `mokly-graph` method and a new retained fact in the base capture, so it goes beyond the change that moved uncaptured views onto the comparison workers.

- **Terms:**
  - **Uncaptured view:** a paired view whose base input the base capture did not keep, because it did not fit the 256 MiB capture bound. Its documents and closures come from the side sources.
  - **Codec identity:** the 32-byte hash that `EncodedView::comparison_identity` and `EncodedView::encode_identified` compute over a document's bytes, tree, annotations, and retained metadata, in `crates/mokly-graph/src/document_codec.rs`.
  - **Equal-document path:** the preparation of a paired view that uses the head document for both sides, builds one matching tree, and skips the canonical and in-document style comparisons, in `Preparation::retained` and `comparison_documents::prepare`.
  - **Side bound:** the limit that lets at most half of the sidecar capacity read each side at one time on the comparison workers, so that the sidecar pool needs no root switch.
- **Background:** In `build` and `publish`, the comparison workers prepare each uncaptured view: they render the base document and the head document, then read both closures, under the side bound. A captured base view whose identity equals the head document's identity already takes the equal-document path, with no base render. The base capture computes the codec identity of every view that it encodes, also of each view that it then drops, in `crates/mokly-graph/src/collection_jobs.rs`, but it keeps the identity only of the views that it keeps.
- **Problem:** An uncaptured view whose base document equals its head document still renders the base document. On the Conductive pull request #709 catalogue (head `fa86dd8b1`, base `9d94cdcc`), each capture keeps 986 of 6,868 views, no view changed, and the comparison rendered 2,868 views on both sides. With the side bound, the phase took 145 s, against 441 s before the change. Half of its sidecar renders are base renders of views that turn out equal.
- **Impact if no action:** Each unchanged view beyond the capture bound costs one extra sidecar render in every pull request build with Changes.
- **Root question:** How does the comparison prove an uncaptured view equal to its base without a base render?
- **Options:**
  - **A.** Keep the base render of each uncaptured view. Effort: Small.
  - **B.** Let the base capture keep the 32-byte codec identity of each view that it drops, charged against its bound. A worker reads the head document of an uncaptured view and computes its identity. Equal identities send the view to the equal-document path. The base closure comes from a closure walk of that document on the base side, through a new `RenderGeneration` method in `mokly-graph`, so the base document never renders. The walk reads base sources, so it runs under the base side bound. A changed view keeps its base render. Effort: Large.
  - **C.** As B, but keep the base closure of each dropped view too, so that no base walk runs. The closure charge is most of the capture charge today, so the capture keeps fewer documents. Effort: Large.
- **Left out:** An equal document key as the proof, because on Conductive #709 the slow views have different document keys on the two sides although their output is equal. A disk store for the views that a capture drops, because `plans/follow-ups/head-capture-overflow-renders-twice.md` holds that choice.
- **Wider fix:** The disk-backed capture of `plans/follow-ups/head-capture-overflow-renders-twice.md` removes every second render, also this one.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: its disk-backed capture would make this item unnecessary.
  - `plans/follow-ups/base-captures-keep-unused-element-maps.md`: the same code. Its options B, D, and E take the element map out of the codec identity and out of the base capture, which frees room in the same 256 MiB bound. Options B and C here keep that identity for each dropped view and compare it with the identity of the head document, so both items must keep `EncodedView::encode_identified` and `EncodedView::comparison_identity` equal for equal documents. Either item can come first.
  - `plans/follow-ups/capture-restores-skip-cancel-check.md`: the same `crates/mokly-compare/src/capture_generation.rs`. Its options B and D add a cancellation check to the read methods of the capture, beside the retained fact that option B here adds. Neither item waits for the other.
- **Recommendation:** B. It removes half of the sidecar renders of the phase for unchanged views at a cost of 32 bytes for each dropped view.
- **Action:** fix after merge, apply B, because it needs a `mokly-graph` method and a new retained fact in the base capture, which need their own review.
