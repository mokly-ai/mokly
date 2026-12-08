# Finalized output records remain mutable

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-11-18, from `calummoore/fu-typed-output-inventory-akh6`, an implementation concern outside the recorded finalizer-input migration. Rewritten on 2026-11-30, when the build began to stream its output to the stage.
- **Location:**
  - `Artifact` in `crates/mokly-model/src/output/artifact.rs:21-28`.
  - `StageWriter::write` and `StageWriter::finish`, which builds the `Artifact`, in `crates/mokly-static/src/stage_writer.rs:65-68` and `:101-127`.
  - `Prepared` and `Prepared::new` in `crates/mokly-publish/src/snapshot.rs:26-140`.
  - The two safety tests: `crates/mokly-static/tests/transaction_tests.rs:227` and `crates/mokly-publish/src/_tests_/snapshot_tests.rs:73`.
- **Reason:** The change that streams the output to the stage kept the public fields of `Artifact`, because closing them changes every reader and five test helpers. No current product caller changes the fields, so the work can wait for the user's choice.

- **Source:** Implementation.
- **Category:** Code structure.
- **Terms:**
  - **Artifact:** the result of a build in `mokly-model`: the output directory, the ownership entries, and the optional upload metadata.
  - **Ownership entries:** the path, size, and SHA-256 of each output file. The marker `.mokly-export-artifact` lists them.
  - **Upload metadata:** the envelope that `mokly publish` writes as `mokly-upload.json`, the manifest.
  - **Stage:** the private directory where the build writes each output file before it installs the output.
  - **Plan archive:** the first upload request body of `mokly publish`. It holds the manifest, the marker, and the index.
- **Background:**
  - `StageWriter::write` checks each output file's path, path collisions, and the 64 MiB file limit before it writes the file to the stage. `StageWriter::finish` writes the marker last, from the same entries that it returns in the `Artifact`. So a fresh `Artifact` always matches its marker and the installed files.
  - `Artifact` has public `directory`, `ownership`, and `metadata` fields. `Prepared` has public `directory`, `metadata`, and `ownership` fields, and `Exchange::publish` reads `prepared.ownership.files` (`crates/mokly-publish/src/exchange.rs:164`, `crates/mokly-publish/src/accounting.rs:59-65`).
  - The rule of `docs/protocol/mokly-publication.md` under "Consistent Publication Snapshot" makes `mokly publish` trust these records. It never reads the marker or the manifest back: their upload bytes come from the finalized data. It reads each other file back and checks its size and SHA-256 against its ownership entry (`crates/mokly-cli/src/publication/source.rs:35-39`). A mismatch fails with `upload-invalid-bundle`, and the error names the file.
  - The product readers of `Artifact` are `crates/mokly-cli/src/publication_runtime.rs:70`, `crates/mokly-cli/src/one_shot/output.rs:18-22`, and `crates/mokly-publish/src/snapshot.rs:44-48`.
  - Five test helpers build `Artifact` by struct literal: `crates/mokly-publish/tests/support/catalogue.rs:90`, `crates/mokly-publish/src/_tests_/support.rs:66`, `crates/mokly-cli/src/_tests_/publication_progress_tests.rs:75`, `crates/mokly-cli/src/publication/_tests_/support.rs:65`, and `crates/mokly-cli/src/_tests_/static_build/support.rs:64`.
- **Problem:** A caller can construct an `Artifact` or a `Prepared` directly, or change their fields after finalization. Their ownership entries or metadata can then disagree with the installed files. No current product caller does this. The upload limit test deliberately supplies oversized ownership entries.
- **Impact if no action:** A future caller can publish a marker or a manifest that describes other content. Publication then fails during preparation, Blob verification, or receiver validation, with an error that points at a file instead of at the caller.
- **Root question:** How should the finalized records of a build stay consistent with the files that it installed?
- **Options:**
  - **A.** Keep public fields and the current trust in callers from the same Mokly version. Keep the existing stage admission and upload checks. A future producer must keep the records consistent itself. Effort: Small.
  - **B.** Mark `Artifact` and `Prepared` as `#[non_exhaustive]`. This blocks struct literals outside their crates, but public fields still permit changes after finalization. The five test helpers need another constructor. Effort: Small.
  - **C.** Make the fields of `Artifact` and `Prepared` private and give read accessors. Move the three product readers, `Exchange`, accounting, and the five test helpers. Give tests a constructor behind the existing `test-support` feature of `crates/mokly-model/Cargo.toml`, which already exposes `canonical_view` to other crates' tests. Design that constructor so that product code cannot use it. Effort: Medium, because only one test needs a special route and the product readers are few.
- **Left out:** A filesystem check before installation or upload would repeat the stage writer's checks and the Blob checks. It would still leave callers free to change the records later. The user decision of 2026-11-03 says to check author and external input once, then trust typed output from the same Mokly version.
- **Wider fix:** C. Private records prevent changes after finalization for every future caller.
- **Previous examples:**
  - The earlier raw `Vec<File>` finalizer API allowed ordinary files to bypass shared admission.
  - The `Inventory` API that replaced it enforced admission and kept the finalized fields public.
  - `StageWriter::finish`, added on 2026-11-30, again returns an `Artifact` with public fields.
- **Related:**
  - `plans/follow-ups/verified-copy-error-side.md`: the same file, `crates/mokly-static/src/stage_writer.rs`.
  - `plans/follow-ups/asset-copies-retain-payloads.md`: it routes opaque assets, and the comparison public files that the embed scan does not parse, through the streaming write of the same stage writer, which records the ownership entries that `StageWriter::finish` returns. A file that the scan parses keeps one whole read and an ordinary write.
  - `plans/follow-ups/stage-entries-before-install.md`: its option B is the filesystem check before installation that **Left out** here rejects under the user decision of 2026-11-03. It checks the stage for unlisted entries, not the records. That item recommends its option C, one unnamed scratch file for the spill, and keeps B as an option that needs the user. Neither item waits for the other.
  - [gate-feature-unification-hides-test-features.md](./gate-feature-unification-hides-test-features.md): the same feature. Option C here adds a test constructor behind `test-support` of `mokly-model`, and that item records that the gate turns that feature on for every crate in one Cargo run. Neither item waits for the other.
- **Recommendation:** C. It keeps the records consistent through the type, and the `test-support` feature gives the tests a route without a product bypass.
- **Action:** ask the user, because C removes existing public field access and changes the test route of a safety test.

Keep these facts when the user decides:

- `untrusted_inventory_cannot_write_outside_its_stage` in `crates/mokly-static/tests/transaction_tests.rs:227` supplies `../escape` to `StageWriter::write`. It expects `Error::Portable` and checks that no file named `escape` exists beside the stage. Private fields do not affect this test.
- `file_count_and_regular_file_limits_fail_before_upload_preparation` in `crates/mokly-publish/src/_tests_/snapshot_tests.rs:73` supplies 60,000 ownership entries, which equals `FILE_COUNT_LIMIT`, then one entry of 67,108,865 bytes, which is `FILE_LIMIT` plus one. It expects `Error::TooLarge` from `Prepared::new`. Its oversized ownership-parser assertion must also stay. Under C, it needs the test constructor.
- Stage path admission and persisted ownership parsing remain required. This item records a separate API choice. The existing validation, hashing, tests, and resource limits still apply.
