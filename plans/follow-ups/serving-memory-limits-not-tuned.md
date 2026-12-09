# Serving memory limits lack production measurements

- **Severity:** Medium. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-10-30, from the post-merge notes of the deleted plans `publication-storage-scaling.md` and `cloud-builds.md`, on the branch `calummoore/plans-skill-update`.
- **Location:** `infra/helm/mokly-cloud/values.yaml` and `docs/ops/environment.md`.
- **Reason:** The measurement needs real production traffic, which repository checks do not supply.

- **Terms:**
  - **Admission bound:** A limit that refuses new work before memory runs out, such as the shared upload byte budget.
  - **Hot cache:** The catalogue server's in-memory cache of recently served publication files, `docs/protocol/cloud/catalogue-delivery.md`, "Bounded Hot Cache".
- **Background:** The storage scaling change bounded API memory with admission limits, and it added the catalogue hot cache. The cloud builds change runs the build worker inside the API process. The plans asked to check these settings under real traffic.
  - `MKC_INGEST_WORKERS`, the number of parallel ingest workers.
  - `MKC_UPLOAD_MEMORY_BYTES`, the shared upload byte budget.
  - `MKC_CATALOGUE_HOT_CACHE_BYTES`, the size of the hot cache.
  - The chart sets eight ingest workers, a 512 MiB upload budget, a 128 MiB cache, a 2 GiB memory request and limit for the API container and 1 GiB limits for the app, the catalogue and the API jobs, in `infra/helm/mokly-cloud/values.yaml:61-100`.
  - Decision 209 E of 2026-12-05 set that memory request and limit to 2,048 MiB and kept the default cap of 14 connect links for each API process. The 2,048 MiB hold the upload and index-read estimate, about 1.4 GiB, and 14 busy links of about 36 MiB each, about 502 MiB. This task changes neither the link cap nor the API memory, and it measures no connect link.
  - The sections "API Upload Memory Sizing" and "Catalogue Memory Sizing" of `docs/ops/environment.md` size the API and catalogue memory. The catalogue headroom comes from its budget. The API breakdown is a sizing estimate from workloads measured locally on 2026-11-28 and from a local measurement of busy connect links on 2026-12-04. It is not a bound and not production use, and some accepted index shapes and screen replies pass it.
  - The catalogue server reports hit, miss, eviction and refusal counters for its cache, in the info log "Catalogue hot-cache counters" of `trace_counters`, at `crates/mkc-catalogue-server/src/cache.rs:241-249`.
  - The repository records no production measurement. An audit of 2026-10-31 found the chart values and the cache counters, but no recorded production memory, restart, or counter data. That absence does not prove that nobody measured, and no current out-of-memory failure is known.
  - The API estimate also leaves out element reference lookups. Since 2026-12-04 each lookup, two element map reads and one alignment of `mokly-element-match`, has a memory budget of 1,073,741,824 bytes (1 GiB). The API Deployment runs no lookup today. When Mokly Cloud builds element comments, a measurement covers the process that runs them too.
- **Task:** Under real traffic, measure and record the values below in `docs/ops/environment.md`. Change only the three settings above, within the values of the settings table of `docs/ops/environment.md` (lines 223-227). `MKC_INGEST_WORKERS` is an integer from 1 to 32 in the chart, default 8. `MKC_UPLOAD_MEMORY_BYTES` is a positive integer of bytes, default 536,870,912. `MKC_CATALOGUE_HOT_CACHE_BYTES` is a nonnegative integer of bytes, default 134,217,728, and 0 disables the cache. Only the worker count has an upper bound there.
  - The API and catalogue pod memory use against both admission bounds and the hot cache.
  - The hot-cache hit rate.
  - The API's resource pressure and restart cadence while builds run.
- **Impact if no action:** Pods can run out of memory under load, or keep limits that nobody checked.
- **Needs:** Real production traffic and access to the pod metrics.
- **Done when:** The environment runbook records the measurements and the chosen values of the three settings.
- **Related:**
  - Two choices wait for these measurements. `plans/follow-ups/hot-cache-may-not-pay-for-memory.md` decides whether the cache stays. `plans/follow-ups/build-worker-shares-api-process.md` decides where the build worker runs. This task does not make either choice. `plans/follow-ups/screen-page-memory-bound.md` and `plans/follow-ups/index-parse-copies-titles.md` share the sizing: until they land, the API sizing estimate of `docs/ops/environment.md` leaves out screen page replies and the accepted index shapes that pass its parse estimate.
  - `plans/follow-ups/cloud-element-comments-alignment-step.md` adds element reference lookups to a process of Mokly Cloud: up to 1 GiB each, plus one stored-index read. A measurement after that task covers the process that runs them.
  - `plans/follow-ups/hot-cache-logs-each-eviction.md`: the same counters. That item changes when the catalogue server writes the hot-cache counter lines. With its options A, B or C, the last counter line still gives every total, so the hit-rate measurement here still works.
  - `plans/follow-ups/screens-api-reparses-index.md` shares the same sizing: its option B must fit a cache in the headroom of about 140 MiB that this task measures.
  - `plans/follow-ups/link-admission-ignores-api-memory.md` shares the same sizing: its option G refuses a link upgrade above a memory threshold, which the measurements of this task can set.

Source: [the storage scaling post-merge notes](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/publication-storage-scaling.md?plain=1#L586-L607) and [the cloud builds post-merge notes](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/cloud-builds.md?plain=1#L2245-L2275) of the deleted plans.
