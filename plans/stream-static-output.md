# Stream static output to disk

Status: Active. On branch `calummoore/parallel-rendering-rpdj`, no pull
request yet. The pull request that completes the work deletes this plan, as
the `plans` skill says. The code milestones wait for the user's approval of
this plan.

`mokly build` and `mokly publish` render the head and the base, compare them,
and then assemble the static output. Assembly puts the bytes of every output
file into one in-memory `Inventory` before the transaction writes any file to
the private stage. The output holds every head view, every resource, every
public file, the viewer package, and both full sides of the comparison
generation. The inventory has a 64 MiB limit for one file and a 60,000 limit
for the file count, but no total limit. So peak memory grows with the size of
the catalogue. `publish` then keeps every file's bytes again in
`Prepared.blobs` until the upload ends. The cloud build sandbox runs
`mokly publish` (`crates/mkc-build-sandbox/src/publish.rs`), so this memory
also counts in Mokly Cloud builds.

This change writes each output file to the private stage as assembly makes
it. The build keeps only the path, the size, and the SHA-256 digest of each
file. `publish` reads each file back from the installed output when it
uploads it. The render order, the head and base captures, the `--strict`
rule, and the output format stay the same. This change does not render the
base and the head together, and it does not prepare the base early in
`build`. Those are later optimisations.

## Decisions

1. **How `build` keeps its memory bounded while it renders, compares, and
   writes.** Cal chose **E** on 2026-11-30: stream the output to the stage.
   The options were:
   - A. Change nothing.
   - B. Measure peak memory first, then choose.
   - C. Prepare the base while the head renders. This saves time, not
     memory.
   - D. Render each base and head pair in lockstep, compare it, write it, and
     drop it. This changes the `--strict` "before any write" rule, the order
     of failures, and the recorded decision against a reordered build.
   - E. Stream the output only. Assembly writes each file to the stage as it
     makes it and keeps only its path and digest. Publish reads the files
     back.

   Reason: the inventory is the only memory holder with no limit, and E
   changes no render order and no strict rule. Cal said that D and C can
   follow later.

2. **How `publish` gets the bytes of a file for its upload.** Cal chose
   **D with E** on 2026-11-30.
   - **Background:** Today `Prepared` keeps the bytes of every file, keyed by
     digest, and uploads the bytes that the receiver lists as missing.
     [Consistent publication snapshot](../docs/protocol/mokly-publication.md#consistent-publication-snapshot)
     says "Installed output is never read back". The receiver already rejects
     a Blob whose decoded bytes do not match its digest, with `400`
     ([upload exchange](../docs/protocol/mokly-upload-exchange.md)). The
     installed output is inside the private directory of the publication,
     outside the repository.
   - **Problem:** After this change, no process memory holds the bytes. The
     only copy is the installed output. A file there can change between the
     install and the upload, for example by another process.
   - **Root question:** How does `publish` upload exactly the bytes that the
     build finalized, without keeping all of them in memory?
   - **Options:**
     - **A.** Read each file from the installed output when its Blob starts,
       without following links. Check its size and digest against the
       ownership marker. A mismatch fails the publication with a new typed
       error that names the file. The rule "Installed output is never read
       back" becomes this read-and-check rule. Effort: Medium.
     - **B.** Read each file back the same way, but without the local check.
       The receiver rejects a changed file with `400`, so wrong bytes never
       publish. The user then sees the generic Blob rejection, not the file
       name. Effort: Medium.
     - **C.** Keep `publish` in memory. Assembly also keeps the bytes for a
       publication build. `build` gets the memory saving, and `publish` and
       the cloud builds do not. Effort: Small.
     - **D.** The behaviour of A, behind a seam. `Prepared` holds a
       `BlobSource` that the command supplies. It reads with the
       `mokly-static` reader that does not follow links. It checks the size
       and the digest against the in-memory ownership entries, not against
       the marker on disk. Its typed error names the path and covers a
       missing file, a link, a non-regular file, and a mismatch. The
       `Exchange` then still does no filesystem work, as its contract says.
       Effort: Medium.
     - **E.** An addition to A or D. Do not read the marker or the manifest
       back. Rebuild the marker from the in-memory ownership entries and the
       manifest from the upload metadata, with the same functions that wrote
       them. Read back only the index, with the same check. Reason: the
       marker is not one of its own entries, so a marker read from disk has
       no digest to check against. Effort: Small.
   - **Left out:**
     - Upload each file during assembly. The Plan request needs the
       ownership marker, which lists every digest, so no Blob can start
       before assembly ends.
     - Hash the whole output again before the Plan. It reads files that the
       receiver already has and still leaves a gap before each Blob.
     - Keep a file handle open for each file. The output can have 60,000
       files, more than common descriptor limits.
     - Map the files into memory or make them read-only. Neither stops the
       same user from changing a file.
   - **Recommendation:** D with E. D keeps the behaviour of A and the
     `Exchange` contract, and E closes the gap of an unchecked marker. The
     options check of 2026-11-30 changed the recommendation from A. Its
     report is in `.context/stream-static-output/options-check-report.md`.
     The cost is one more SHA-256 pass for each uploaded file, small next
     to the network.
   - **Action:** Asked the user, because D adds a new publication failure
     and changes a protocol rule. The failure uses the existing
     `upload-invalid-bundle` code, and its detail names the file.

## Design

These are my design calls of 2026-11-30.

- **Stage writer.** `mokly-static` gets a `StageWriter` that the transaction
  opens on its private `stage/` directory. Each `write(path, bytes)` admits
  the path with the shared `Paths` rules (portable grammar, case-folded
  collisions, the marker path), checks the 64 MiB file limit, checks
  cancellation, creates the file exclusively, and records a marker entry:
  path, SHA-256, and size. `finish(metadata)` writes the upload manifest when
  one exists, sorts the entries in UTF-16 order, writes the ownership marker
  last, and returns the `Artifact`. Reason: one writer keeps the admission
  rules that `Inventory` and `artifact::validate` hold today in one place.
- **Comparison generation.** The generation directory name is the digest of
  its own files, so its final path is known only after its last file. The
  writer writes the generation files into a pending directory inside the
  stage: `stage/mokly-viewer/diffs/generations/.pending/`. A digest is
  lowercase hexadecimal, so the dot name cannot be a generation. No output
  path is admitted under it. When the digest is known, the writer renames the
  pending directory to `stage/mokly-viewer/diffs/generations/{digest}/` and
  records the entries under the final prefix, through the same `Paths`
  admission. An abandoned build removes it with the stage. Rejected: a first
  pass that only hashes, because it renders or restores every view of both
  sides twice. Rejected: a private `comparison/` directory of the
  reservation, beside `stage/`. The recovery rule allows recursive removal
  only of the stage, so cleanup of a second directory would change a
  protocol rule. Changed on 2026-11-30 from that `comparison/` directory,
  when the Milestone 4 implementor found the conflict. The earlier reason
  against a path inside the stage was wrong: a stage is installed only when
  it is complete, so a crash never installs the pending path. This is my
  call.
- **Small records.** The index, the details, the removed-entry records, and
  the viewer files stay in memory until they are written. They are
  metadata or a fixed package, not one file per view. The deployment ID and
  the generation digest are computed from the recorded path and digest pairs.
- **Artifact.** `Artifact` keeps the directory, the ownership entries, and
  the upload metadata. It loses `files: Vec<File>`. The terminal output
  counts the ownership entries.
- **Publish read-back.** As decision 2 says. Progress sizes come from the
  ownership entries. Each Blob still reads its file once and reuses the
  bytes for its retries, because every attempt of one Blob must send the
  same body.
- **File length.** `assembly.rs` is 219 lines. Split it when the writer
  changes would take it past 300 lines.

Contract owners:

- [Static build](../docs/protocol/mokly-export.md).
- [Static build recovery](../docs/protocol/mokly-export-recovery.md).
- [Publication](../docs/protocol/mokly-publication.md).
- The [`mokly-static` README](../crates/mokly-static/README.md).
- The [`mokly-publish` README](../crates/mokly-publish/README.md).

Replaced ways:

- The in-memory `Inventory` of static assembly → the `StageWriter`.
  Consumers: `assembly.rs`, `comparison_output.rs`, `comparison_files.rs`,
  and `identity.rs` in `mokly-static`, and their tests. Moved in
  Milestone 4. `Inventory` is deleted in Milestone 4 when no other consumer
  remains.
- `Transaction::stage(&Artifact)` and `artifact::validate` → the
  `StageWriter`. Consumers: `crates/mokly-cli/src/static_build.rs`, the
  transaction, recovery, symlink recovery, and acceptance tests in
  `crates/mokly-static/tests`, and the `static_build` tests of `mokly-cli`.
  Moved and deleted in Milestone 4.
- `Artifact.files` with bytes → ownership entries only. Consumers:
  `crates/mokly-publish/src/snapshot.rs`, `crates/mokly-cli/src/one_shot/output.rs`,
  `Artifact::finalize` and its tests in `mokly-model`, and the test support of
  `mokly-publish` and `mokly-cli`. Moved in Milestones 3 and 4. Deleted in
  Milestone 4.
- `Prepared.blobs` with bytes → reads from the installed output. Consumers:
  `exchange.rs` and `accounting.rs` in `mokly-publish`. Moved and deleted in
  Milestone 3.

## Milestone 1: Documentation and protocol

Depends on: none

State the memory requirement and the publish byte source in the protocol
docs.

- [x] In `docs/protocol/mokly-export.md`, under "Output Transaction", state
      that `build` writes each output file to the private stage as it
      assembles it, and that the memory of assembly does not grow with the
      size of the output. Record decision 1.
- [x] Check the cancellation window list of
      `docs/protocol/mokly-export-recovery.md`. No change: it lists output
      assembly and staging, and both stay inside the window.
- [x] In `docs/protocol/mokly-publication.md`, replace "Installed output is
      never read back" with the rule of decision 2.
- [x] In `docs/protocol/mokly-upload.md`, change "never a later walk of
      mutable output" to the same rule.
- [x] Run the Markdown check named in `AGENTS.md`.

## Milestone 2: Baseline measurement

Depends on: none

Measure the current peak memory, so that the change can show its effect.

- [x] Run `npm run benchmark:large` on `origin/main` for the HTML and the
      React variants. Save the `build` peak resident size of the core and
      the sidecars under `.context/stream-static-output/`. Results:
      `.context/stream-static-output/baseline-html.json` and
      `baseline-react.json`.

## Milestone 3: Publish reads files from the installed output

Depends on: 1

`publish` stops keeping the bytes of every file. The build still assembles
in memory in this milestone, so the product works at its end.

- [x] Replace the bytes in `Prepared.blobs` with the path and the size of
      each digest. Read each Blob from the installed output when it starts,
      as decision 2 says.
- [x] Build the Plan archive as decision 2 says.
- [x] Take the progress sizes from the ownership entries.
- [x] Test: a Blob reads the installed bytes. Test the decision 2 behaviour
      for a file that changed after the install.
- [x] Update the `mokly-publish` README.

## Milestone 4: Stream static assembly to the stage

Depends on: 3

Assembly writes each file to the stage as it makes it.

- [x] Add the `StageWriter` to `mokly-static`, with its admission rules and
      the marker writer. Test admission, collisions, the file limit,
      cancellation, and the marker order.
- [x] Move `assembly.rs`, `identity.rs`, `comparison_files.rs`, and
      `comparison_output.rs` to the writer. Write the comparison generation
      through the pending directory inside the stage and one rename.
- [x] Replace `Transaction::stage(&Artifact)` with the writer, and move
      `crates/mokly-cli/src/static_build.rs` to it.
- [x] Remove `Artifact.files`, `artifact::validate`, and the in-memory
      `Inventory` when no consumer remains. Move every consumer in the
      replaced-ways list.
- [x] Test that an abandoned build removes a partly written stage, with a
      pending comparison directory in it.
- [x] Update the `mokly-static` and `mokly-model` READMEs.
- [x] Update `plans/follow-ups/finalized-artifact-mutation.md` to the new
      `Artifact` shape.
- [x] Delete `plans/follow-ups/cli-holds-catalogue-in-memory.md`, because
      this change applies its option B, and update the items that link it.

## Milestone 5: Measure the result

Depends on: 2, 4

- [x] Run `npm run benchmark:large` again on the branch. Save the result
      beside the baseline. Report the change of the `build` peak resident
      size.
- [x] Run the mockup check named in `AGENTS.md` and compare the output
      directory with a build of `origin/main`. The files and their bytes
      must be equal.

## Milestone 6: Verification, commit, review, and pull request

Depends on: every other milestone

- [x] Run the targeted tests and the complete gate named in `AGENTS.md`.
      Evidence: `.context/stream-static-output/gate-final.md`. The workload
      image build of `cloud-infrastructure` is blocked locally.
- [x] Commit with Conventional Commits and push the branch.
- [x] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.
