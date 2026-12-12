# Confirm gzip Blob uploads in Mokly Cloud

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-10-29, from PR #221 and its completed plan, an unchecked
  post-merge task. Rewritten on 2026-11-30, when the listing turned on in
  every environment.
- **Location:** The listing switch is `api.uploadBlobGzip` in
  `infra/helm/mokly-cloud/values.yaml:65`. The watch command and the
  rollback are in the "Gzip Blob rollout" section of
  `docs/ops/publish-smoke.md`.
- **Reason:** The check needs a real publication through the deployed
  production edge, and publications there are occasional.

- **Terms:**
  - **Blob PUT:** one upload request with the bytes of one file that the
    receiver does not hold, addressed by the SHA-256 of the file.
  - **Listing:** the `gzip` item in the `blobEncodings` field of the Plan
    response. It tells the CLI that it can send gzip Blob bodies.
  - **GCE load balancer:** the Google external HTTPS load balancer between
    Cloudflare and the API pods of main-preview and production.
- **Background:**
  - The CLI, from 0.17.0, sends a Blob as gzip when the Plan lists `gzip`
    and gzip makes the body smaller. Every receiver decodes gzip, checks the
    decoded size and SHA-256, and stores the decoded bytes.
  - On 2026-11-30 the chart value `api.uploadBlobGzip` became `true`, so
    PR previews, main-preview and production list gzip.
  - On 2026-11-30 a probe on a PR preview proved that Cloudflare, a TCP
    pass-through load balancer and ingress-nginx forward gzip Blob bodies
    unchanged. A CLI publication of `examples/basic` sent 6,013,301 request
    bytes for 38,000,148 stored bytes. The "Edge probe record, 2026-11-30"
    subsection of `docs/ops/publish-smoke.md` holds the record.
  - No probe covered the GCE load balancer. On 2026-11-30 the user chose to
    skip that probe, to turn on main-preview and production in one change,
    and to watch real uploads, with rollback if they fail. The rejected
    alternative was a main-preview probe with a publishing token first.
  - Before the change, the watch command over the week from 2026-11-23
    found 46 production Blob PUTs, all on 2026-11-27, and 88 main-preview
    Blob PUTs. All answered 204.
  - The CLI picks gzip by itself when the Plan lists it. A Deployment with
    `MKC_UPLOAD_BLOB_GZIP=true` lists it, so the logs need to show only
    that the uploads succeed.
- **Task:**
  1. After the next real publication to production, read the load balancer
     logs with the watch command of `docs/ops/publish-smoke.md`. It reads
     backend service `mkc-production-api`. Run it again with
     `mkc-main-preview-api` in its place.
  2. Confirm that every Blob PUT after 2026-11-30 answers 204.
  3. When a run of 400 answers appears, set `api.uploadBlobGzip` to `false`
     in `infra/helm/mokly-cloud/values.yaml`, regenerate the golden renders
     with `python3 infra/helm/tests/check.py --update`, change the
     `api_env["MKC_UPLOAD_BLOB_GZIP"]` assertion in that file to `"false"`,
     and deploy. The chart value is shared, so the rollback also turns off
     gzip in PR previews.
  4. Record a short summary of the result in the "Gzip Blob rollout"
     section of `docs/ops/publish-smoke.md`.
- **Impact if no action:** A GCE load balancer that changes gzip bodies
  would make production publications fail, and nobody would see it until a
  user reports it.
- **Needs:** The deployed change, a real publication to production, and
  read access to Cloud Logging in project `mokly-508518`.
- **Done when:** The runbook records a production publication after
  2026-11-30 whose Blob PUTs all answered 204.
- **Related:**
  - [cloud-gzip-measurement.md](./cloud-gzip-measurement.md) measures the
  - `plans/follow-ups/gateway-streams-unchecked-through-cloudflare.md`: the same gap of a probe through Cloudflare and the GCE load balancer, for the model gateway.
    gain at Mokly Cloud after this task.
  - [dogfood-catalogue-not-published-from-ci.md](./dogfood-catalogue-not-published-from-ci.md)
    also waits for a real production publication and records it in
    `docs/ops/publish-smoke.md`, so one publication can close both items.
  - [hosted-upload-reuse-check.md](./hosted-upload-reuse-check.md) also
    publishes `examples/basic` to a deployed Cloud project, so one
    publication can serve both items.
  - [mokly-018-release-cutover.md](./mokly-018-release-cutover.md): its
    last step follows the same gzip Blob rollout of
    `docs/ops/publish-smoke.md`.
  - `plans/follow-ups/helm-check-script-passes-300-lines.md`: the same file. Its split moves the `api_env["MKC_UPLOAD_BLOB_GZIP"]` assertion of step 3, and updates step 3 in the same change.
