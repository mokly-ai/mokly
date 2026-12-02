# Cloud render cache downloads cost more than renders

- **Severity:** Medium. **Effort:** Large. **Confidence:** Medium. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from the branch `calummoore/remote-cache-feature-jkjb`,
  the measurement TODO of Milestone 3 of `plans/remote-render-cache.md`.
  Corrected on the same day by round 1 of the review of that branch, finding
  110: the comparison now uses one document, not one build.
- **Location:**
  - `docs/protocol/cloud/render-cache.md`, section "Routes".
  - `docs/protocol/cloud/render-cache-storage.md`, sections "Storage" and
    "Deletion", with the decision that packs stay in the publication bucket.
  - `infra/terraform/modules/storage/main.tf:22-55`, the publication bucket.
  - `crates/mkc-file-store-gcs/src/credentials.rs:51-58`, which gets only
    access tokens.
  - `apps/site/src/content/legal/privacy.md:112-119`, the hosting text.
- **Reason:** The Mokly Cloud receiver of the cloud render cache is not built
  yet, and a change of store moves customer content or changes protocol pages,
  which the user decides.

- **Source:** Implementation.
- **Category:** Performance.
- **Terms:**
  - **Cloud render cache:** the store of rendered documents of each project in
    Mokly Cloud, under `docs/protocol/cloud/render-cache.md`. It is not the
    in-memory render cache of one Mokly process.
  - **Pack:** one stored object that holds many cache entries. A fetch reads a
    byte range of it.
  - **Egress:** data that leaves Google Cloud for the internet. Google Cloud
    bills it for each GiB.
  - **Signed URL:** a short-lived URL that grants access to one object by
    itself, with no bearer token.
  - **Sandbox time:** the time of the E2B sandbox of a cloud build, which
    Mokly Cloud pays for each second.
- **Background:**
  - `mokly publish` asks the cloud render cache which documents it holds,
    fetches them before it renders, and uploads new ones after it publishes.
    Milestone 5 of `plans/remote-render-cache.md` builds that exchange in the
    CLI, and Milestone 6 builds the receiver of Mokly Cloud. On 2026-12-02
    neither existed, and neither had tests.
  - On 2026-12-02 the user chose that the API stores packs in the publication
    bucket in `us-central1` and serves them itself. The delivery form lets a
    later receiver serve packs from signed URLs with no CLI release.
  - The size of a document: a measurement on 2026-12-02 built the catalogue
    `Firna-AI/conductive` at `9c2f1198a` with an empty cache, using
    `mokly build --no-changes --debug-timings` on a development computer with
    4 vCPU and 7.76 GiB. The CLI was a release build at `2252c571e`. That
    commit lets `build` and `publish` keep each rendered document in the
    render store, an on-disk store in the user's cache directory, and read it
    back.
    - The cold head pass left 433,495,095 bytes in the render store: 62,971
      bytes for each of the 6,884 views.
    - The pass wrote 6,535 documents. Its writer dropped the other 349 that
      the pass asked it to save, so a written document took about 66,300
      bytes.
    - An entry of the cloud render cache holds the same compressed record as
      a document of the render store. Nobody has measured the size of such an
      entry.
  - The render time of a document: on conductive at `3371d05f2`, before
    `2252c571e`, one render took 43 to 49 ms while 4 Node render processes
    shared 4 cores with the native process. The branch
    `calummoore/cpu-performance-issue-59gf` measured it on 2026-12-01, with
    `mokly build --no-changes` on a development computer with 4 vCPU and
    7.7 GiB. With 4 renders at once, each render used a quarter of that time:
    10.75 to 12.25 ms of sandbox time.
    - This assumes that a build sandbox, which also has 4 vCPU, renders at
      the same speed. Nobody has measured a render in a sandbox.
  - E2B, the sandbox provider of cloud builds, runs in Google Cloud: a sandbox
    of `mokly-build-v10` reported the public address `35.252.224.164`, which
    `ipinfo.io` places at Google LLC in The Dalles, Oregon, the site of
    `us-west1`. CI runners, such as GitHub Actions, run outside Google Cloud.
  - Prices on 2026-12-02, in USD:
    - Egress from the API through its load balancer and Cloudflare: about
      $0.128 for each GiB. Traffic to a CDN Interconnect partner costs $0.08
      for each GiB, and nobody has checked whether Cloudflare traffic gets
      that rate.
    - Direct reads from the bucket: $0.02 for each GiB to a Google Cloud
      machine in another North American region, and $0.12 to the internet
      after 100 GB free each month.
    - Cloudflare R2: no egress, $0.015 for each GB-month, $4.50 for each
      million writes, and $0.36 for each million reads.
    - A build sandbox: $0.000092 each second, so 10.75 to 12.25 ms of sandbox
      time is worth about $0.000001.
  - The comparison for one document, with 62,971 bytes and 10.75 to 12.25 ms
    of sandbox time:
    - Through the API, a fetch costs about $0.0000075, about seven times the
      render that it saves: 6.7 to 7.6 times.
    - A route saves money only below about $0.018 for each GiB: $0.017 to
      $0.019.
    - A direct bucket read from `us-west1` at $0.02 for each GiB costs 1.04 to
      1.19 times the render, so it about breaks even.
    - R2 has no egress, so a fetch saves about the whole render.
    - With 66,300 bytes for each written document, each ratio is about 5%
      higher.
    - The ratio does not change with the number of hits, with the reuse of
      sources, installs, and bundles, or with dropped writes. It leaves out
      the time of the fetch and of the store read of each document.
  - A CI runner renders on the computer of its own provider, which the
    customer pays for. Mokly Cloud pays the egress of each read from the
    bucket. So this item has no price that compares a CI read with the render
    that it saves.
  - An example of a whole build, with its conditions: on the same development
    computer, a cold `mokly build --base --debug-timings` of conductive at
    `9c2f1198a` against `3371d05f2` took 610.88 s. A rerun of the same commit
    pair with the cache kept took 465.53 s, 145 s less.
    - It ran `build`, not `publish`, with the CLI at `2252c571e`, from before
      the later fix commit `e8981eaa9`.
    - The cold run deleted the whole cache: the sources, the installs, the
      bundles, and the rendered documents. So the 145 s also holds their reuse.
    - The rerun still made 1,415 renders. The cold run dropped the writes of
      1,030 documents, which explain at most 1,030 of these renders. So at
      least 385 renders have another cause. The rerun itself dropped 481
      writes. Nobody has split the 1,415 renders by cause.
    - The output step of the rerun, the `output.stage` timing span, took 22 s
      longer than in the cold run.
    - The cold run stored 869,553,150 bytes, about 0.81 GiB. Through the API,
      a fetch of all of it costs about $0.104.
- **Problem:** Through the API, the egress of one fetched document costs about
  seven times the sandbox time of the render that it saves.
- **Impact if no action:** Each document that a cloud build fetches through the
  API costs more than its render, so the cloud render cache makes cloud builds
  faster but more expensive. Once Milestone 6 builds the pack routes of the
  API for option A, option B or C must replace them, so the fix costs more
  after Milestone 6.
- **Root question:** Where do the packs of the cloud render cache live, and how
  do builds read them, so that a read costs less than the renders it saves?
- **Options:**
  - **A.** Keep packs in the bucket, served through the API. Each fetched
    document costs about seven times the render that it saves. Effort: Small.
  - **B.** Keep packs in the bucket, and give signed Cloud Storage URLs for
    reads and writes. A cloud build likely pays $0.02 for each GiB, if Google
    bills a read from `us-west1` as transfer within Google Cloud. That about
    equals the render that a fetch saves. A read from a CI runner outside
    Google Cloud costs Mokly Cloud $0.12 for each GiB. The API needs a signing
    key or an IAM grant. It must check each pack through the checksum of the
    store at the commit request that ends each upload, because it no longer
    receives the bytes. Effort: Large.
  - **C.** Move packs to an R2 bucket, with signed R2 URLs for reads and
    writes. No read pays egress, also a read from CI. It adds a second store
    of customer content, R2 credentials, the same check at the commit request
    as B, and a Privacy Policy change. It also needs a new deletion rule,
    because the deletion decision of the cloud storage page names the
    publication bucket. Effort: Large.
  - **D.** Keep A, and let the receiver answer a key only when its download
    costs less than its render. Through the API almost no key passes, so the
    cache saves little time. Effort: Medium.
- **Left out:** R2 behind a Cloudflare Worker, because C gives the same price
  with less code. A Standard Tier host or Cloud CDN, because their $0.085 and
  $0.08 for each GiB still cost about four to five times the render that a
  fetch saves.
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
  - `plans/follow-ups/render-cache-entry-encryption.md`: work that waits for
    the answer. A signed URL of B or C grants a whole pack. Without the entry
    encryption of its option D, B and C also need packs of the requested
    documents only, or a server that checks each range.
  - `plans/follow-ups/render-cache-answered-pack-window.md`: with the signed
    URLs of B or C, the store gives its own status for a missing pack, and its
    option C keeps an answered pack readable.
  - `plans/follow-ups/render-store-key-checkout-paths.md`: it decides whether
    a pull request base can reuse the documents of the default branch, which
    sets how many documents a pull request build fetches. The ratio for each
    document does not depend on it.
  - `plans/follow-ups/follow-up-checks-miss-claim-conditions.md`: the first
    text of this item is an example of its class. It used a whole-build run
    whose cache reset covered more than rendered documents.
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: the same runs.
    It reports the same cold conductive runs of 2026-12-02, with 349 and
    1,030 dropped writes, and it lists the causes of such drops. Those drops
    decide how many documents a rerun renders again, as the rerun example
    here shows.
  - `plans/follow-ups/render-cache-waits-and-build-deadline.md`: it takes
    the size of one side from the measurement here. Its options C and D keep
    the read capability of "Routes", which options B and C here replace
    with signed URLs.
- **Recommendation:** C. It is the only option in which no read pays egress,
  so a cloud build read costs clearly less than the render that it saves. B
  keeps one provider, but a cloud build read only breaks even, and Mokly Cloud
  still pays $0.12 for each GiB that a CI runner reads.
- **Action:** ask the user, because C moves customer content to a new
  provider, and B and C trade that against cost.
