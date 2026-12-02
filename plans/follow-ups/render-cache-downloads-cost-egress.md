# Render cache downloads cost more than they save

- **Severity:** Medium. **Effort:** Large. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from the branch `calummoore/remote-cache-feature-jkjb`,
  the measurement TODO of Milestone 3 of `plans/remote-render-cache.md`.
- **Location:** `docs/protocol/cloud/render-cache.md:14-49` ("Routes"),
  `:174-190` ("Storage"), and `:234-236` (the decision of "Deletion");
  `infra/terraform/modules/storage/main.tf:22-55`, the publication bucket;
  `crates/mkc-file-store-gcs/src/credentials.rs:51-58`, which gets only access
  tokens; `apps/site/src/content/legal/privacy.md:112-119`, the hosting text.
- **Reason:** The Mokly Cloud receiver of the render cache is not built yet,
  and a change of store moves customer content or changes protocol pages,
  which the user decides.

- **Source:** Implementation.
- **Category:** Performance.
- **Terms:**
  - **Render cache:** the per-project store of rendered documents in Mokly
    Cloud. `mokly publish` asks it which documents it holds, fetches them
    before it renders, and uploads new ones after it publishes.
  - **Pack:** one stored object that holds many cache entries. A fetch reads a
    byte range of it.
  - **Egress:** data that leaves Google Cloud for the internet. Google Cloud
    bills it for each GiB.
  - **Signed URL:** a short-lived URL that grants access to one object by
    itself, with no bearer token.
  - **Cold and warm build:** a build that starts with an empty local render
    store, and one that starts with the store of an earlier build.
- **Background:**
  - On 2026-12-02 the user chose that the API stores packs in the publication
    bucket in `us-central1` and serves them itself, in a form that lets a
    later receiver serve packs from signed URLs with no CLI release.
  - A measurement on 2026-12-02 built the catalogue `Firna-AI/conductive` at
    `9c2f1198a`, with and without a comparison against `3371d05f2`, on a
    4-vCPU machine, with a release CLI of stage 1 before its fix round:
    - The cold build with the comparison rendered 15,114 views in 610.88 s
      and stored 869,553,150 bytes, about 0.81 GiB. The warm build rendered
      1,415 views in 465.53 s, about 145 s less, also because it reused the
      local base sources and installs.
    - Both cold builds dropped some store writes (349 and 1,030), so a full
      cache holds more than 0.81 GiB, and the fix round now offers more
      views.
  - E2B, the sandbox provider of cloud builds, runs in Google Cloud: a sandbox
    of `mokly-build-v10` reported the public address `35.252.224.164`, which
    `ipinfo.io` places at Google LLC in The Dalles, Oregon, the site of
    `us-west1`. CI runners, such as GitHub Actions, run outside Google Cloud.
  - Prices on 2026-12-02, in USD:
    - Egress from the API through its load balancer and Cloudflare: about
      $0.128 for each GiB, about $0.104 for one build's fetch. Traffic to a
      CDN Interconnect partner costs $0.08 for each GiB, and nobody has
      checked whether Cloudflare traffic gets that rate.
    - Direct reads from the bucket: $0.02 for each GiB to a Google Cloud
      machine in another North American region, and $0.12 to the internet
      after 100 GB free each month.
    - Cloudflare R2: no egress, $0.015 for each GB-month, $4.50 for each
      million writes, and $0.36 for each million reads.
    - A build sandbox: $0.000092 each second, so 145 s is worth about $0.013.
- **Problem:** Through the API, the egress of one cloud pull request build's
  fetch costs about eight times the sandbox time that the cache saves.
- **Impact if no action:** The remote cache makes cloud builds faster, by at
  most about two and a half minutes of a ten-minute build, but each build
  costs about $0.09 more.
- **Root question:** Where do the packs of the render cache live, and how do
  builds read them, so that a read costs less than the renders it saves?
- **Options:**
  - **A.** Keep packs in the bucket, served through the API. Each build pays
    about $0.104 of egress. Effort: Small.
  - **B.** Keep packs in the bucket, and give signed Cloud Storage URLs for
    reads and writes. A cloud build likely pays $0.02 for each GiB, about
    $0.016, if Google bills a read from `us-west1` as transfer within Google
    Cloud. That is about the $0.013 that the build saves. CI runners pay
    $0.12 for each GiB. The API needs a signing key or an IAM grant, and it
    must check each pack through the store's checksum at the commit,
    because it no longer receives the bytes. Effort: Large.
  - **C.** Move packs to an R2 bucket, with signed R2 URLs for reads and
    writes. No caller pays egress. It adds a second store of customer
    content, R2 credentials, the same commit check as B, a Privacy Policy
    change, and a new deletion rule, because the deletion decision of the
    cloud page names the publication bucket. Effort: Large.
  - **D.** Keep A, and let the receiver answer a key only when its download
    costs less than its render. Through the API almost no key passes, so the
    cache saves little time. Effort: Medium.
- **Left out:** R2 behind a Cloudflare Worker, because C gives the same price
  with less code. A Standard Tier host or Cloud CDN, because their $0.085 and
  $0.08 for each GiB still cost about six times the saving.
- **Wider fix:** C. It removes egress for every caller and every catalogue.
- **Previous examples:** Publication files already leave Google Cloud through
  the catalogue origin (`docs/protocol/cloud/catalogue-hosting.md:207`). The
  unmerged branch `calummoore/ci-speed-r2-cache-and-sccache-trial-f6hg` tried
  R2 for the Rust cache of CI.
- **Related:**
  - `plans/follow-ups/privacy-policy-omits-cloud-builds.md`: option C changes
    the providers that the Privacy Policy names, which that item also edits.
  - `plans/follow-ups/conductive-cloud-build-time-check.md`: it measures the
    same conductive build in the cloud, whose sandbox time sets the saving.
- **Recommendation:** C. It is the only option whose reads cost clearly less
  than the renders they save, for cloud builds and CI. B keeps one provider,
  but it only breaks even for cloud builds.
- **Action:** ask the user, because C moves customer content to a new
  provider, and B and C trade that against cost.
