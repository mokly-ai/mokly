# Confirm that hosted uploads skip unchanged details

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-10-29, from PR #224.
- **Location:** None in the code. The check publishes
  `examples/basic/mokly.config.json` to a deployed Mokly Cloud environment.
  The Plan answer follows `docs/protocol/mokly-upload-exchange.md`.
- **Reason:** The check needs a live publication to a deployed Mokly Cloud
  project, with credentials for that project, and no such publication is
  recorded yet.

- **Terms:**
  - **Entry detail:** the JSON data of one entry that the viewer reads. In
    release `v0.23.0` each entry has its own detail file.
  - **Family file:** the detail file of entry detail version 5 that holds a
    parent entry and its variants, at `mokly-viewer/entries/{parent path}.json`.
  - **Plan answer:** the receiver's answer to the Plan request of
    `mokly publish`. It lists the digests of the files that it does not
    hold, so the CLI uploads only those files.
- **Background:**
  - Before PR #224, each entry detail carried the build's `deploymentId`. So
    each new publication sent every detail again.
  - On 2026-10-27 the user chose that each detail carries its own content
    id, `detailId`, and that the index lists it. The user also chose a small
    `mokly-viewer/deployment.json` file, so that an open tab still notices a
    new deployment.
  - PR #224 merged on 2026-10-29. An unchanged detail now keeps its exact
    bytes from one build to the next.
  - A local build pair of `examples/basic` with one heading edit gave 15 new
    digests and 2,768,086 bytes, as PR #224 recorded. The first text of this
    item said 2,768,084 bytes. Before PR #224, the same edit gave 250 digests
    and 23,493,689 bytes. Most of the rest is the index and the ownership
    marker.
  - Release 0.18.0 is the first release that holds PR #224. It reached
    GitHub and npm on 2026-11-01. Its `CHANGELOG.md` entry carries the
    breaking-change note of index version 9 and entry detail version 4.
  - The cloud receiver reads index version 9 only, in
    `crates/mkc-mokly-contract/src/index.rs:30-36`.
  - Mokly Cloud accepts index version 9 in production. Facts checked on
    2026-11-18 at the Cloud `main` commit `767be7b2`:
    - On 2026-11-03, Cloud commit `908484d2` adopted 0.18.0 and index
      version 9. Its
      [Deploy run 41685858274](https://github.com/mokly-ai/mokly-cloud/actions/runs/41685858274)
      passed, including the job that deploys the production workloads.
    - On 2026-11-17, Cloud commit `6d5163d6` moved the pins to 0.19.0. Its
      [Deploy run 44092627866](https://github.com/mokly-ai/mokly-cloud/actions/runs/44092627866)
      passed, including the same production job. Release 0.19.0 keeps index
      version 9.
  - On 2026-11-30 the user chose one format change. It uses catalogue index
    version 11 and entry detail version 5. One detail file then holds a
    parent and its variants, with one content id, so an edit to one entry
    changes the file of its family. The receiver then accepts index version
    11 only, so only a release that writes it can publish.
  - The deploy runbook `docs/ops/deploy.md` records no credentialed publish
    proof with 0.19.0. Its only recorded publish proof, of 2026-09-20, used
    `@mokly/mokly@0.11.0`, at lines 702-718. Lines 807-808 ask for a new
    credentialed proof after the cutover. So no live publication that shows
    the reuse is recorded.
- **Task:**
  1. With the first Mokly release that writes catalogue index 11, or a later
     one, build `examples/basic` locally, edit one heading of one entry,
     commit the edit, and build again. Record the new digests and their
     bytes as the local build pair. The pair of PR #224 used index version 9
     and one detail for each entry, so it no longer applies.
  2. With the same release, publish the commit before the edit to a Mokly
     Cloud project.
  3. Publish the commit with the edit.
  4. Read the second Plan answer. Confirm that it asks only for the changed
     files: the index, the ownership marker, the deployment file, the
     family files of the edited families, and the documents and snapshots
     of the edited entries.
  5. Record the digest count and the bytes of the second publication.
- **Impact if no action:** Nobody confirms that hosted publications get the
  reuse that the local builds show. A receiver defect can then keep the old
  upload size unnoticed.
- **Needs:** A project in a deployed Mokly Cloud environment, and
  credentials for it. A Mokly release that writes catalogue index 11, and a
  Cloud receiver that accepts it.
- **Done when:** The second Plan answer lists only the changed files, and
  the recorded digest count and bytes are close to the local build pair of
  step 1.
- **Related:**
  - [receiver-read-model-validation.md](./receiver-read-model-validation.md)
    checks each reused detail Blob again against the index of each new
    upload.
  - [cloud-gzip-measurement.md](./cloud-gzip-measurement.md) measures a
    first and a repeated publication too. One pair of publications can
    serve both tasks.
  - [cloud-gzip-listing-rollout.md](./cloud-gzip-listing-rollout.md) also
    publishes `examples/basic` to a deployed Cloud project, so one
    publication can serve both items.
  - [stable-publish-proof-incomplete.md](./stable-publish-proof-incomplete.md)
    and [mokly-018-release-cutover.md](./mokly-018-release-cutover.md): the
    same credentialed publication. Both run the publish proof of
    `docs/ops/deploy.md`, which also needs a release that writes catalogue
    index 11, so one pair of publications can serve all three.
  - [viewer-frames-refuse-desktop-host.md](./viewer-frames-refuse-desktop-host.md):
    a weaker link, the same wait. Its second proof of the desktop frames,
    after the index 11 cutover, also waits for the first Mokly release that
    writes catalogue index 11, so it can run in the same window as this
    check.
  - [conductive-cloud-build-time-check.md](./conductive-cloud-build-time-check.md):
    a weaker link, the same wait. Its step 3 records a managed conductive
    build with the first Mokly release that writes catalogue index 11, so it
    can run in the same window as this check.
  - [publish-proof-needs-compatible-release.md](./publish-proof-needs-compatible-release.md)
    shares a window: a released CLI gets HTTP 426 from a deployed receiver
    until an npm release writes the formats that the receiver reads.
  - [cloud-compatibility-stale-version-claims.md](./cloud-compatibility-stale-version-claims.md):
    the same stale gate. That item records lines 38-39 here, which still
    say that the receiver reads index version 9 only. The receiver gates
    index 11 now, at `crates/mkc-mokly-contract/src/index.rs:15`. Step 1
    and **Needs** here name the first release that writes catalogue index
    11, so that item no longer records a CLI minimum here. Neither item
    waits for the other.
  - [cloud-version-gate-copies.md](./cloud-version-gate-copies.md): the same
    cause. That item counts lines 38-39 here among the copies of the
    receiver's version gates, and its options correct them. Neither item
    waits for the other.
