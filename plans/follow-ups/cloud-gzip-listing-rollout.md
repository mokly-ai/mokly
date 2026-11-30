# Enable gzip Blob uploads in Mokly Cloud

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-10-29, from PR #221 and its completed plan, an unchecked
  post-merge task.
- **Location:** The listing switch defaults to false in
  `infra/helm/mokly-cloud/values.yaml:65`. Only
  `infra/helm/mokly-cloud/environments/preview-pr.yaml` sets it to true. The
  listing rule is in `docs/protocol/mokly-upload-exchange.md:76`, and the
  rollout steps are in the "Gzip Blob rollout" section of
  `docs/ops/publish-smoke.md`.
- **Reason:** The listing may start only after the edge probe of
  `plans/follow-ups/gzip-edge-forwarding-unproven.md` proves that the Mokly
  Cloud edge forwards gzip Blob bodies unchanged. On 2026-11-30 the probe
  passed on the PR preview path, and the main-preview path is still open.

- **Terms:**
  - **Blob PUT:** one upload request with the bytes of one file that the
    receiver does not hold, addressed by the SHA-256 of the file.
  - **Listing:** the `gzip` item in the `blobEncodings` field of the Plan
    response. It tells the CLI to send gzip Blob bodies for that upload.
  - **Listing switch:** `MKC_UPLOAD_BLOB_GZIP`, the Helm value
    `api.uploadBlobGzip`. It controls only the listing. The decoder runs
    whatever its value is.
  - **Edge:** the path between the CLI and the Mokly Cloud API: Cloudflare,
    the GCE load balancer, and ingress-nginx.
- **Background:**
  - PR #221 merged on 2026-10-27, and release 0.17.0 shipped it on
    2026-10-29. The CLI sends a gzip Blob body only when the Plan response
    lists `gzip` and gzip makes the body smaller. An earlier CLI ignores the
    field.
  - On 2026-10-27 the user approved the gzip receiver. The decisions keep
    Plan v1 with the optional field, choose compression for each Blob, and
    deploy decoding before the listing.
  - On 2026-10-27 the user chose that the `mokly-ai/mokly-cloud` repository
    owns the receiver change, with its own plan and pull request. That
    change is done, and its code is now in `crates/mkc-api/` of this
    repository.
  - The rollout has two phases. Phase 1 deploys the decoder on every server,
    while the Plan response lists no `gzip`, and proves the edge, in
    [gzip-edge-forwarding-unproven.md](./gzip-edge-forwarding-unproven.md).
    Phase 2, this task, turns on the listing through the listing switch.
  - `docs/protocol/mokly-upload-exchange.md:76` allows the listing only when
    the receiver decodes gzip Blobs for the whole upload, until it expires.
  - The decoder part of phase 1 is done. The deleted item that tracked it is
    [`cloud-gzip-decoder-rollout.md`](https://github.com/mokly-ai/mokly/blob/be242a628db21c24212b105c5a1f7277de2e8a29/plans/follow-ups/cloud-gzip-decoder-rollout.md?plain=1).
    Facts checked on 2026-11-18 at the Cloud `main` commit `767be7b2`:
    - On 2026-10-28, Cloud commit `21bb03ac` added the decoder under the gzip
      rules of `docs/protocol/mokly-upload-validation.md`.
      `crates/mkc-api/src/upload_blob_decode.rs:49-96` bounds the decoding
      and checks the decoded size, and the receiver stores only the decoded
      bytes.
    - In `crates/mkc-api/src/upload_blob.rs`, line 27 keeps the 120-second
      reception bound. Line 79 rejects a gzip body whose length is greater
      than the declared size. Lines 148-151 accept gzip and reject every
      other `Content-Encoding`.
    - The
      [Deploy run 41685858274](https://github.com/mokly-ai/mokly-cloud/actions/runs/41685858274)
      at `908484d2` and the
      [Deploy run 44092627866](https://github.com/mokly-ai/mokly-cloud/actions/runs/44092627866)
      at `6d5163d6` passed, including the job that deploys the production
      workloads. Both commits hold the decoder.
    - The listing is still off in main-preview and production.
      `infra/helm/mokly-cloud/values.yaml:65` sets `api.uploadBlobGzip` to
      false, and on 2026-11-30 both API Deployments ran with
      `MKC_UPLOAD_BLOB_GZIP=false`.
  - The cloud uses the workspace Mokly packages of this repository, at
    0.19.0 or later, so no pin change is needed before the listing.
  - On 2026-11-30 the edge probe passed on the PR preview path, and it has
    not run on the GCE external HTTPS load balancer of main-preview and
    production.
    [gzip-edge-forwarding-unproven.md](./gzip-edge-forwarding-unproven.md)
    records it. The probe sends a known gzip Blob through the public API
    origin. It compares the `Content-Encoding`, the encoded
    `Content-Length`, and the raw body bytes with a direct path. An edge
    that decodes or strips `Content-Encoding` would break gzip uploads when
    the listing turns on.
  - Rollback turns the listing off first. The decoder stays until every
    upload with a gzip Plan has expired, 60 minutes at Mokly Cloud. A CLI
    downgrade needs no receiver step, because earlier CLIs ignore the field.
  - On 2026-10-27, a local receiver that listed gzip got 868 gzip Blobs and
    1 raw Blob from `examples/basic` with `--no-changes`: 3,946,586 request
    bytes for 31,520,965 decoded bytes.
  - On 2026-11-17 this item took in
    `plans/follow-ups/gzip-listing-waits-for-upstream-release.md`, the
    cloud copy of the same task. The workspace packages replace its pin and
    fixture steps.
- **Task:**
  1. Done: every Mokly Cloud server that receives Blobs runs the decoder of
     phase 1. The Background gives the evidence.
  2. Wait until the edge probe of
     [gzip-edge-forwarding-unproven.md](./gzip-edge-forwarding-unproven.md)
     passes. Do not turn on the listing before the probe passes.
  3. Done on 2026-11-30: `infra/helm/mokly-cloud/environments/preview-pr.yaml`
     turns on the listing for PR previews. The labelled preview deploy reads
     the chart from `main`, so the PR 620 preview got the switch through
     `kubectl set env` before the merge.
  4. Partly done on 2026-11-30: the workspace CLI 0.23.0 published
     `examples/basic` to the PR 620 preview and exited 0. The published-CLI
     smoke of `docs/ops/publish-smoke.md` has not run with the listing on.
  5. Partly done on 2026-11-30: the Plan listed `["gzip"]`, smaller Blobs
     carried `Content-Encoding: gzip`, every gzip body was smaller than its
     declared size, unhelpful compressions stayed raw, and completion
     answered 201. Still open: confirm that a catalogue read of the
     publication succeeds.
  6. Record a summary of the preview smoke in the "Gzip Blob rollout"
     section of `docs/ops/publish-smoke.md`.
  7. Turn on the listing in main-preview and production only after that
     check. Set `api.uploadBlobGzip: true` in
     `infra/helm/mokly-cloud/environments/main-preview.yaml` and
     `production.yaml`, update the `MKC_UPLOAD_BLOB_GZIP` assertion in
     `infra/helm/tests/check.py`, and regenerate the golden renders with
     `python3 infra/helm/tests/check.py --update`.
- **Impact if no action:** Mokly Cloud keeps raw uploads. A first
  publication of `examples/basic` then sends about 41 MB instead of about
  6 MB, as measured on 2026-10-27.
- **Needs:** A recorded edge probe that shows that the Mokly Cloud edge
  forwards gzip Blob bodies unchanged, deploy access to the preview and
  stable environments, and credentials for a test project there. The
  decoder is already on every server.
- **Done when:** The production Plan response lists `gzip`, a publication
  of `examples/basic` completes with gzip Blob PUTs, and the runbook records
  the preview smoke.
- **Related:**
  - [gzip-edge-forwarding-unproven.md](./gzip-edge-forwarding-unproven.md)
    holds the edge probe of the first phase, which this task needs. On
    2026-11-30 the probe still needs the main-preview path, and it blocks
    the stable listing.
  - [hosted-upload-reuse-check.md](./hosted-upload-reuse-check.md) also
    publishes `examples/basic` to a deployed Cloud project, so one
    publication can serve both items.
  - [cloud-gzip-measurement.md](./cloud-gzip-measurement.md) measures the
    publications after this task.

The full historical record is in the [plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/gzip-blob-uploads.md?plain=1#L411), and the cloud copy came from [the post-merge tasks](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/gzip-blob-uploads-receiver.md?plain=1#L221-L230) of the deleted cloud plan.
