# Two decoders read tagged component props

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-08, from the branch `calummoore/sidecar-cheaper-instance-props-i3ej`, review round 2, the split-off wider fix of finding 3, "Hand-written tag visitors repeat a derived enum".
- **Location:** `crates/mokly-sidecar/src/draft_props.rs` and `crates/mokly-sidecar/src/draft_props_values.rs`, the one-pass decoder. `crates/mokly-sidecar/src/usage.rs:57`, the `deserialize_with` attribute on `InstanceDraft.props`. `crates/mokly-sidecar/src/lib.rs:26-27`, the two `mod` lines. `crates/mokly-sidecar/README.md:668-671`, which describes and links `draft_props.rs`. `crates/mokly-model/src/wire_props.rs:62-78`, the derived `Deserialize` of `ComponentWireValue`.
- **Reason:** The branch that added the one-pass decoder kept the derived `Deserialize` of `ComponentWireValue` out of its scope, because the public record readers use it, so one decoder for every reader needs a branch of its own.

- **Source:** Review.
- **Category:** Code structure.

- **Terms:**
  - **Tagged props:** prop values that carry a tag in a JSON array, such as `["string","x"]` or `["null"]`, with the Rust type `ComponentWireValue` in `crates/mokly-model/src/wire_props.rs`.
  - **Derived untagged decode:** the serde-generated `Deserialize` of `ComponentWireValue`, which buffers each value into serde's generic tree and then tries each variant.
  - **One-pass decoder:** the serde code in `draft_props.rs` and `draft_props_values.rs`, which reads each tagged value straight from the input.
- **Background:**
  - The sidecar returns the props of each rendered instance as tagged props in an `InstanceDraft`. The core reads that one field with the one-pass decoder, through `#[serde(deserialize_with = "crate::draft_props::deserialize")]` at `crates/mokly-sidecar/src/usage.rs:57`.
  - Every other reader of tagged props uses the derived untagged decode, for example `ComponentInstanceRecord.props` at `crates/mokly-model/src/usage.rs:73`, `DetailInstanceRecord.props` at `crates/mokly-model/src/public_detail_file.rs:117`, and `crates/mokly-model/src/snapshot_records.rs:54`. The model readers decode from a parsed `serde_json::Value`, at `crates/mokly-model/src/readers.rs:165` and `:170`.
  - The one-pass decoder reads each tag with a derived `Tag` enum (`draft_props.rs:29-47`), which accepts the tag name or a map with one entry whose value is null, as the derived tag enums `NullTag` to `ObjectTag` in `wire_props.rs` do. It repeats the other rules of the derived decode by hand: the element count and the element types of each tag, the array and pair visitors, and the error text "data did not match any variant of untagged enum ComponentWireValue" (`draft_props_values.rs:35-213` and `draft_props.rs:12-27`).
  - A review compared the two decoders on 600,000 generated inputs, on the streaming, the `serde_json::Value`, and the buffered paths, and found no difference in accept or reject, in values, or in the final error text.
  - On a 76 KB payload, the streaming decode took 1,677 µs to 1,753 µs with the derived decode and 262 µs to 271 µs with the one-pass decoder. Nobody measured the `serde_json::Value` path of the model readers.
  - No `mkc-` crate depends on `mokly-model` or `mokly-sidecar` today; `crates/mkc-publications/Cargo.toml:18` depends only on `mokly-content-types`. The cloud mockup build runs the workspace `mokly build` (`apps/mockups/package.json:12-13`), so it runs the one-pass decoder. After the tasks of `plans/follow-ups/receiver-read-model-validation.md` or `plans/follow-ups/cloud-contract-types-use-mokly-model.md`, the cloud API reads uploads with the `mokly-model` readers, so option A then changes code that the cloud runs on every upload.
  - The sidecar tests of the one-pass decoder live in `crates/mokly-sidecar/src/_tests_/wire_props_decode_tests.rs`, declared at `crates/mokly-sidecar/src/wire.rs:217-218`, so they stay when the two decoder files go.
- **Problem:** One type has two decoders. The rule sets of `wire_props.rs:62-78` and `draft_props_values.rs:35-77` are kept in step by hand, and the readers other than the sidecar client keep the buffered decode.
- **Impact if no action:** A later change of the tag rules must edit both decoders, and nothing finds a drift between them. Each new reader of tagged props picks one of the two.
- **Root question:** How does Mokly decode tagged props with one decoder for every reader?
- **Options:**
  - **A.** Move the one-pass decoder into a hand-written `Deserialize` of `ComponentWireValue` in `mokly-model`, which keeps the derived `Serialize` and the generated TypeScript. Remove the `deserialize_with` attribute, the two sidecar files, and their two `mod` lines, and update `crates/mokly-sidecar/README.md:668-671`, whose link would otherwise break `tests/markdown_links.test.ts`. Keep each accepted form, each value, and the final error text of each path, and keep the tests of `wire_props_decode_tests.rs` passing. Effort: Medium.
  - **B.** Keep two decoders, and add a property test that compares them on generated inputs. A test for the class needs the user's approval, and the workspace has no `proptest` dependency. Effort: Medium.
  - **C.** Change nothing. Effort: Small.
- **Left out:** A new wire format, such as serde's adjacently tagged form, changes the bytes of every record and the published contract, so it fails the goal.
- **Wider fix:** A. One decoder removes the class: no second set of rules can drift.
- **Previous examples:** `crates/mokly-sidecar/src/wire_decode.rs`, in the same crate: `Frame::deserialize` at lines 108-135 decodes `Event` by hand, while `Event` keeps its derived `Deserialize` at `crates/mokly-sidecar/src/wire.rs:73-75`, and line 103 copies the untagged error text of `Response`. `plans/follow-ups/receiver-buffered-decode-lint.md` records the same class for the cloud receiver: decodes of tagged JSON through serde's buffered tree.
- **Related:**
  - `plans/follow-ups/receiver-buffered-decode-lint.md`: the same class in `crates/mkc-mokly-contract`. Neither fix covers the other.
  - `plans/follow-ups/receiver-read-model-validation.md` and `plans/follow-ups/cloud-contract-types-use-mokly-model.md`: each would make the cloud API decode tagged props with the `mokly-model` readers, so option A then changes code that the cloud runs on every upload.
  - [rust-readers-accept-position-cycles.md](./rust-readers-accept-position-cycles.md): the same class in another crate. The Rust readers and the viewer's decoder of a detail file disagree on which cycles of record positions they refuse. That item names this one as a previous example. The two fixes share no code. Neither item waits for the other.
  - [story-recorded-props-value-kinds.md](./story-recorded-props-value-kinds.md): the same tag rules. Its option C adds kinds to the tagged values, which both decoders here implement. The branch that lands second applies the new kinds in the decoder that remains. Neither item waits for the other.
- **Recommendation:** A. It keeps every result and the generated types and leaves one set of rules to keep. The speed gain is measured on the streaming path only.
- **Action:** `fix after merge, apply A`, because it changes the derived `Deserialize` of `ComponentWireValue`, which the branch that found it kept out of its scope.
