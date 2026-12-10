# Decide the publish render-cache lifetime

- **Severity:** Low. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-10-29, from PR #222 and its completed plan, the residual
  risk of its first review.
- **Location:** `crates/mokly-cli/src/entry_publish.rs:46`,
  `crates/mokly-cli/src/publication_runtime.rs:29`, and
  `crates/mokly-cli/src/publication/command.rs:121`.
- **Reason:** The memory that the cache keeps during the upload was never
  measured, and each option trades memory against a change of the cache
  ownership.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **Render cache:** the in-memory LRU of rendered documents and fragments,
    bounded at 256 MiB of charged bytes. `MemoryCache` in
    `crates/mokly-graph/src/cache.rs` implements it.
  - **Publish `Output`:** the static output adapter of `mokly publish` in
    `crates/mokly-cli/src/publication_runtime.rs`. It builds the site that
    the upload then sends.
- **Background:**
  - Since PR #222, merged on 2026-10-28, each command creates its one render
    cache at its composition root. `mokly publish` creates it in
    `crates/mokly-cli/src/entry_publish.rs:46`.
  - The publish `Output` keeps the cache in its `cache` field at
    `crates/mokly-cli/src/publication_runtime.rs:29`. It passes the cache
    to the static build of each request.
  - `Command::run` in `crates/mokly-cli/src/publication/command.rs:121`
    builds the output first. It then checks the checkout again and uploads
    the publication. The `Command` and its `Output` live until the upload
    ends.
  - With `--debug-timings`, `serve_trace::install` at
    `crates/mokly-cli/src/entry_publish.rs:48` gives the global timing
    layer another handle to the cache for the life of the process.
  - On 2026-12-02, three single `publish` runs of Conductive pull request #709
    ran in `mokly-build-v11`, the E2B template of the Mokly Cloud build.
    Conductive is a large Mokly catalogue in the repository
    `Firna-AI/conductive`. The runs used the released 0.24.0 core and
    `TMPDIR=/var/tmp`, so they staged on disk. One run kept the default
    allocator settings, with transparent huge pages on. The other two set
    `MIMALLOC_ALLOW_THP=0` and `MIMALLOC_PURGE_DELAY=0`. Since 2026-12-03, the
    core turns off transparent huge pages at its start on Linux, and a valid
    `MIMALLOC_ALLOW_THP` value in the environment keeps priority.
    - MemAvailable is the kernel's estimate in `/proc/meminfo` of the memory
      that new work can use without swapping. Its lowest value came about
      110 s after the page writes started. The page writes are the output
      stage, which writes the files of the site.
    - At that point in the run with the default settings, the processes other
      than the core, mostly four Node sidecars, held 3,712 MiB of RSS, and the
      core 2,597 MiB. The core is the `mokly` Rust process.
    - After the site was installed, the core dropped to 778 to 1,004 MiB of RSS
      in the three runs that staged on disk. That RSS includes the render
      cache, at most 256 MiB of charged bytes.
    - In those runs, the lowest point came before the upload, and the upload
      failed at once, because the endpoint was unreachable. So in those runs, a
      release of the cache before the upload could not raise the lowest
      MemAvailable. It could only lower the memory during the upload.
    - A real upload of 26,018 files was not measured, so its memory peak is
      unknown. The memory of the cache itself during a real upload is
      unmeasured too.
- **Problem:** The upload can keep a large cache that it no longer uses. After
  the site was installed, the core held 778 to 1,004 MiB of RSS, of which the
  render cache is at most 256 MiB. The `cache` field at
  `crates/mokly-cli/src/publication_runtime.rs:29` lives until the upload ends.
  The cost during a real upload has not been measured.
- **Impact if no action:** Publication can keep up to 256 MiB of charged
  cache entries in memory until every upload ends.
- **Root question:** How long should `mokly publish` keep its render cache
  after the build has finished with it?
- **Options:**
  - **A.** Keep the cache through upload. Record no new measurement. It needs
    no code change, but up to 256 MiB of charged cache entries stay during the
    upload. Effort: Small.
  - **B.** Measure retained bytes. Release the cache before network upload
    when the output no longer needs it. It needs a measurement of a real
    upload, and it changes who owns the cache. Effort: Medium.
  - **C.** Empty the cache at the end of the build through a new cache
    method, without a measurement first. This also frees the entries that
    the timing layer keeps under `--debug-timings`. Effort: Small.
- **Left out:** A separate upload-process cache has no upload consumer and
  adds complexity.
- **Wider fix:** B. It ends the cache ownership at its last consumer, so no
  later phase of publish can keep it by accident.
- **Previous examples:** PR #222 moved the cache to each command's
  composition root and measured its charge in Serve on 2026-10-28. It did
  not measure publish.
- **Related:**
  - `plans/follow-ups/publish-cleanup-waits-for-reads.md`: the same `command.rs` block and adapter. Both are about what the build keeps alive during the upload.
  - [finalized-artifact-mutation.md](./finalized-artifact-mutation.md): a weak link, the same file at other lines. Its option C makes the fields of `Artifact` and `Prepared` private, so a field read in this file becomes an accessor call. Neither item waits for the other.
- **Recommendation:** B. It uses evidence and ends ownership at
  the last consumer. C frees the memory with less code, but it changes the
  cache without a measured need.
- **Action:** fix after merge, apply B, because PR #222 left publish retention
  unmeasured and the ownership change belongs in a separate branch.

The full historical record is in the [plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/render-cache-weight-and-watch-recheck.md?plain=1#L422).
