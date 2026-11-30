# Gzip edge forwarding is unproven

- **Severity:** Medium (estimate). **Effort:** Small (estimate). **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-10-30, from the first two unchecked post-merge tasks of the deleted `plans/gzip-blob-uploads-receiver.md`, on the branch `calummoore/plans-skill-update`.
- **Location:** `docs/ops/publish-smoke.md`, section "Gzip Blob rollout" and its subsection "Edge probe record, 2026-11-30". The decoder is in `crates/mkc-api/src/upload_blob.rs` and `crates/mkc-api/src/upload_blob_decode.rs`.
- **Reason:** The probe needs the deployed receiver behind the real Cloudflare, GCE and ingress-nginx path, which no local test can run.
- **Checked:** 2026-11-30, at commit `1ca0b0ef`. The probe passed on the PR preview path and has not run on the stable path. Main-preview and production run the API image `release-1e63e25a8`, which holds the decoder, with `MKC_UPLOAD_BLOB_GZIP=false`. The "Edge probe record, 2026-11-30" subsection of `docs/ops/publish-smoke.md` records the result.

- **Terms:**
  - **Blob:** One file body that `mokly publish` uploads in the upload exchange.
  - **Listing:** the `gzip` item in the `blobEncodings` field of the Plan response. It tells the CLI that it can send gzip Blob bodies for that upload.
  - **Phase 1:** The rollout step that deploys the gzip decoder to every API receiver while the Plan still lists no encoding.
  - **Edge:** The path between the CLI and the API: Cloudflare, the GCE load balancer and ingress-nginx.
- **Background:** The list below gives the facts.
  - On 2026-10-27 the user chose that the CLI sends a Blob body as gzip only when the Plan response lists `gzip` and gzip makes the body smaller. Mokly PR #221 added this, and release 0.17.0 shipped it on 2026-10-29. A receiver that never lists the field keeps getting raw Blobs.
  - On 2026-10-27, a first publication of `examples/basic` sent 1,453 Blobs with 41.0 MB. Gzip on each file gave 6.0 MB.
  - Before the decoder, Mokly Cloud answered 400 to any `Content-Encoding`, and the CLI reports that as `upload-invalid-bundle`. So every receiver must decode before any receiver lists `gzip`. `docs/protocol/mokly-upload-exchange.md:76` allows the listing only when the receiver decodes gzip Blobs for the whole upload, until it expires.
  - PR #76 of the old cloud repository merged the decoder on 2026-10-28, as `21bb03ac`. Every Blob receiver now decodes a gzip body in a bounded stream, checks the decoded size and digest, and stores only decoded bytes. The rules are in `docs/protocol/mokly-upload-validation.md:92-97` and `docs/protocol/cloud/publication-upload-exchange.md:78-115`.
  - The cloud uses the workspace Mokly packages of this repository, at 0.19.0 or later, so its CLI sends gzip Blobs. Its contract fixture `crates/mkc-mokly-contract/fixtures/upload-plan-v1.json` holds the `blobEncodings` cases.
  - The Plan lists gzip only when `api.uploadBlobGzip` is true. The chart sets it as `MKC_UPLOAD_BLOB_GZIP`. Its chart default in `infra/helm/mokly-cloud/values.yaml:65` is false. `infra/helm/mokly-cloud/environments/preview-pr.yaml` sets it to true for PR previews. The rendered production and main-preview values under `infra/helm/tests/golden/` set it to `"false"`.
  - The "Gzip Blob rollout" section of `docs/ops/publish-smoke.md` gives the rollout procedure.
  - On 2026-11-17 this item took in `plans/follow-ups/cloud-gzip-decoder-rollout.md`. Its pin, fixture, decoder and deploy steps are done.
  - The decoder deploy of Phase 1 is done. The [Deploy run 41685858274](https://github.com/mokly-ai/mokly-cloud/actions/runs/41685858274) at Cloud commit `908484d2` and the [Deploy run 44092627866](https://github.com/mokly-ai/mokly-cloud/actions/runs/44092627866) at Cloud commit `6d5163d6` passed, including the job that deploys the production workloads. Both commits hold the decoder. `plans/follow-ups/cloud-gzip-listing-rollout.md` records the same facts, checked on 2026-11-18.
  - The two edge paths differ. Main-preview (`br-main.preview.api.mokly.ai`) and production (`api.mokly.ai`) go through the Cloudflare proxy, then the GCE external HTTPS load balancer (a classic Application Load Balancer, request logging on), then the API pod. PR previews (`pr-N.preview.api.mokly.ai`) go through the Cloudflare proxy, then a TCP pass-through load balancer, then ingress-nginx. No Cloudflare Worker route matches either API hostname. The only Cloudflare rule for the API hosts bypasses the cache.
  - On 2026-11-30 the probe passed on the PR 620 preview. Through the public origin, 12 scripted gzip or raw Blobs and 1,000 CLI Blobs all answered 204. The ingress-nginx request length was always the sent encoded body plus header bytes, never the decoded size. A corrupted gzip body answered the API's 400 `upload-invalid-bundle`. So Cloudflare, the pass-through load balancer and ingress-nginx forward gzip Blob bodies unchanged.
  - The GCE external HTTPS load balancer is still unproven. A probe there needs a publishing token for a main-preview project. The `conductive-writer` service account has the basic Editor role, which cannot read `mkc-main-preview-publish-smoke-token` in Secret Manager. The receiver decodes gzip with the listing off, so the probe needs no switch change.
- **Task:** Run the edge probe of Phase 1 on main-preview.
  - Confirm that the listing is still off: `api.uploadBlobGzip` is false in the preview environment that you probe.
  - Send a known gzip Blob through the public preview API origin.
  - Compare its `Content-Encoding`, encoded `Content-Length` and raw body bytes with a direct receiver or a temporary edge echo target.
  - Confirm that the API accepts the unchanged encoded request and stores the expected decoded digest.
  - Record a sanitized summary of the result in the "Gzip Blob rollout" section of `docs/ops/publish-smoke.md`, so that the proof outlives the ignored evidence file.
- **Impact if no action:** The listing cannot start, so a first publication of `examples/basic` keeps sending about 41 MB instead of about 6 MB. An edge that decodes or strips `Content-Encoding` would break gzip uploads when the listing turns on.
- **Needs:** A publishing token for a main-preview project, from an operator who can create one in the main-preview app or read `mkc-main-preview-publish-smoke-token`. For the direct path, `kubectl -n mkc-main-preview port-forward svc/api 18080:8080` reaches the API Service. The effort counts code changes only, and this task specifies none.
- **Done when:** The runbook records a main-preview probe that shows the edge forwards gzip Blob bodies unchanged. The record gives the receiver revision of each API replica. It shows the same `Content-Encoding`, encoded `Content-Length` and raw body bytes on the public and the direct path. It also gives the decoded size and digest, with a successful completion and catalogue read.
- **Related:** `plans/follow-ups/cloud-gzip-listing-rollout.md` turns the listing on after this probe. `plans/follow-ups/dogfood-catalogue-not-published-from-ci.md` has the same blocker, a publishing token for a stable environment, so one token can serve both.

Source: [the post-merge tasks](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/gzip-blob-uploads-receiver.md?plain=1#L221-L230) of the deleted plan, and [the gzip upload plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/gzip-blob-uploads.md?plain=1#L409).
