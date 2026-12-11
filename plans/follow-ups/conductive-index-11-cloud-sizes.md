# Measure the index 11 gain on conductive in the cloud

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-10, from the plan [`plans/smaller-catalogue-json.md`](https://github.com/mokly-ai/mokly/blob/fa38118049878def224a704d901dd907fba9f4d6/plans/smaller-catalogue-json.md) of the branch `calummoore/json-optimisation-plan-4bg8`, which its pull request deletes: its last unchecked post-merge task, which publishes a push and a pull request of conductive through the cloud build and compares the result with the estimates of the plan.
- **Location:** None in the code. The watch command of the load balancer logs is in the section "Gzip Blob rollout" of `docs/ops/publish-smoke.md:158-241`, and the result goes into that section.
- **Reason:** The measurement needs the first npm release that writes catalogue index 11, a conductive pin of that release, and real cloud builds, and all of them come after the merge.

- **Terms:**
  - **Conductive:** the repository `Firna-AI/conductive`, a large Mokly catalogue with `mokly.config.json` at its root, which the team uses to measure Mokly.
  - **Index 11 change:** the pull request of the branch `calummoore/json-optimisation-plan-4bg8`. It moves Mokly to catalogue index 11 and entry detail 5, with one family detail file for each parent and its variants.
  - **Plan request and Blob request:** the two upload requests of `mokly publish`. The Plan request is `POST /v1/projects/{projectId}/publications` with a gzip tar of `mokly-upload.json`, the ownership marker and the index. Each Blob request is `PUT /v1/projects/{projectId}/publication-uploads/{publicationId}/blobs/{sha256}` with one file.
  - **Managed build:** a build that Mokly Cloud runs in an E2B sandbox for a push or a pull request of a connected repository. It checks out the tree, installs, and runs `mokly publish` with `CI=1`.
- **Background:**
  - The index 11 change writes less JSON: props, prop schemas, controls, display text and document keys leave the index, each family has one detail file with one table of distinct usage records, and `usedBy` and `affected` hold one row for each consumer group. It does not change the rendered HTML and CSS.
  - On 2026-11-28 the user wrote: "don't worry about conductive directly, I don't want specific changes to conductive, it should just work whatever you're setup is". So conductive takes the new release as any project does, with a pin bump and nothing else.
  - A managed build runs the repository's own `node_modules/.bin/mokly`. A push build of the default branch passes `--no-changes`, and a pull request build passes `--base origin/{base branch}`, at `crates/mkc-build-sandbox/src/publish.rs:75-79`. Conductive at `1788673b1` pinned `@mokly/mokly` 0.25.1, which writes index 10, so the receiver refuses its uploads after the index 11 deploy.
  - `getBuild` (`GET /v1/projects/{projectId}/builds/{buildId}`) returns `startedAt` and `finishedAt`, and `listBuildLog` (`GET /v1/projects/{projectId}/builds/{buildId}/log`) returns the build log, under `docs/protocol/cloud/cloud-build-api.md:28-29`. With `CI=1` the CLI prints each phase with its duration, and its last line says "Published Mokly catalogue. N files uploaded, M unchanged." Mokly Cloud deletes build records 30 days after they finish by default.
  - Every Mokly Cloud environment lists gzip Blob bodies since 2026-11-30. The CLI then sends a Blob as gzip when gzip makes it smaller. The GCE load balancer logs of main-preview and production give the size of each request, headers included.
  - The plan measured conductive at `154b2fe26` on 2026-11-30. With its pinned 0.21.0, the build took 5 min 40 s and 4.12 GB peak RSS, and wrote 1,740.8 MB in 11,006 files. MB means 1,000,000 bytes, and gzip is level 6 for each file.
  - The estimates of the plan for the current-only output of conductive, from the real index and details re-encoded into the index 11 shape:

    | Figure                                             | Before, compact JSON with index 10                         | Index 11 estimate                                         |
    | -------------------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------- |
    | Index and detail JSON                              | 433.9 MB                                                   | 78.6 MB, 355.3 MB less, 61.2 MB less with gzip            |
    | Index                                              | 20.8 MB, 3.09 MB with gzip, 2,157,574 nodes, 60.6 ms parse | 1.33 MB, 0.09 MB with gzip, 125,212 nodes, 3.1 ms parse   |
    | Detail files                                       | 1,746                                                      | 751                                                       |
    | A page                                             | 49.9 KB with gzip in 2.13 requests                         | 12.5 KB with gzip in 1 request                            |
    | Stored bytes of a new catalogue                    |                                                            | 355.3 MB less, because each receiver stores decoded bytes |
    | Sent bytes of a first publication, gzip listed     |                                                            | About 61.2 MB less, about 5 s at 100 Mbit/s               |
    | Sent bytes of a first publication, gzip not listed |                                                            | About 339 MB less, about 27.1 s at 100 Mbit/s             |

  - The Plan request carries the index in a gzip archive in both sent cases. The plan said that both sent figures are estimates, and that this task measures them.
  - On 2026-12-08 the plan checked conductive at `154b2fe26` with the workspace CLI of the index 11 change, built with the release profile, with 4 sidecars, on a machine with 7.8 GiB of memory:
    - Current-only build: 3 min 59 s, 1.79 GB peak RSS of the CLI. 10,012 files of 527.89 MB. 751 detail files of 76.89 MB, 7.92 MB with gzip. The index was 1.33 MB, 95 KB with gzip, with 125,857 nodes when object keys count. Index and detail JSON: 78.22 MB, 8.01 MB with gzip.
    - Pull request build where every view changes, from a local commit that drew an outline on every view and on each icon of the icon button: 5 min 48 s, 2.09 GB peak RSS of the CLI, 4.70 GB for the process tree. Its comparison generation held 7,506 files of 410.95 MB: a before snapshot for each of the 6,868 views, 636 before resources, the 2 viewer faces, and no after file.
    - Pull request build where nothing compares: 3 min 6 s, 2.27 GB peak RSS of the CLI. Its comparison generation held no file.
    - The three publications to a local receiver were ready after 2 min 28 s, 6 min 7 s and 3 min 21 s, with 1.94, 2.33 and 2.25 GB peak RSS of the CLI. Each stored the files and bytes of its standalone build, and also `mokly-upload.json`.
  - Older pull request figures: before #667, conductive at `3371d05f` with 0.21.0 wrote 2,580.5 MB in 26,070 files, with 823.5 MB in 15,040 snapshot files. That build took 56 min 2 s and 5.27 GB peak RSS with 2 sidecars on 4 vCPU. Since #667, conductive's pull request #709 wrote 11,645 output files, with a generation of 638 files.
  - The estimates and the local figures describe a first publication. A project that already holds files from earlier publications sends only the files that it lacks.
- **Task:**
  1. Wait for the first npm release that writes catalogue index 11. Open a conductive pull request that bumps its `@mokly/mokly` pin and its lockfile to that release, and change nothing else.
  2. Its managed pull request build runs with Changes. Merge the pull request, so that a push build of the default branch runs without Changes.
  3. For each build, record:
     - the conductive commit, the release, and the `publicationId` that `getBuild` returns;
     - the interval from `startedAt` to `finishedAt`, and each phase duration from `listBuildLog`;
     - the uploaded and unchanged counts of the last CLI line;
     - the stored files and bytes of the publication, the index and detail JSON among them, and the files of its comparison generation. With the deployment Postgres credentials, run `psql "$MKC_DATABASE_URL" -c "SELECT count(*), sum(b.size) FROM publication_files f JOIN blobs b ON b.hash = f.blob_hash AND b.project_id = f.project_id WHERE f.publication_id = '{publication id}'"`. Add `AND f.path = 'mokly-viewer/index.json'`, `AND f.path LIKE 'mokly-viewer/entries/%'` or `AND f.path LIKE 'mokly-viewer/diffs/generations/%'` for each part. The count of the detail files is the count of the index 11 family files, 751 in the local check.
  4. Read the load balancer logs of the environment of conductive's project for the interval of each build. No source names that environment, so find the project in the app of main-preview or production. Add `AND timestamp>="{startedAt}" AND timestamp<="{finishedAt}"` to each filter. Use the watch command of `docs/ops/publish-smoke.md` for the Blob requests, with `mkc-production-api` or `mkc-main-preview-api`. For the Plan request, replace the method and the address filter with `httpRequest.requestMethod="POST" AND httpRequest.requestUrl=~"/v1/projects/[^/]+/publications$"`. Record the size of the Plan request, the number of Blob requests, their status, and the sum of their sizes.
  5. Compare each figure with the estimates and the local figures of **Background**. For the sent bytes, compare the sum of the Blob request sizes with the decoded bytes of the uploaded files. Record the figures and the comparison in a dated subsection of "Gzip Blob rollout" in `docs/ops/publish-smoke.md`, as "Edge probe record, 2026-11-30" does.
- **Impact if no action:** Nobody knows whether the cloud gets the 355.3 MB smaller catalogue and the smaller uploads that the plan estimated. A gap between the local and the cloud figures stays hidden.
- **Needs:** The first npm release that writes catalogue index 11. Write access to conductive. Access to its Mokly Cloud project. Read access to Cloud Logging in project `mokly-508518`. The deployment Postgres credentials of the environment of that project.
- **Done when:** `docs/ops/publish-smoke.md` records a managed pull request build and a managed push build of conductive with that release, each with its bytes, files, build interval, and request sizes, beside the estimates of the plan.
- **Related:**
  - [conductive-cloud-build-time-check.md](./conductive-cloud-build-time-check.md): the same pin bump. Its step 3 records the push build of the default branch with the first release that writes index 11. One push build can serve both items.
  - [view-pass-cloud-build-time.md](./view-pass-cloud-build-time.md): the same pin bump. Its step 4 records a managed pull request build of conductive with the pin bump. One pull request build can serve both items.
  - [cloud-gzip-listing-rollout.md](./cloud-gzip-listing-rollout.md): the same load balancer logs. Its check that every Blob request after 2026-11-30 answers 204 can use the requests of step 4 here, when conductive's project is in production.
  - [cloud-gzip-measurement.md](./cloud-gzip-measurement.md): the same kind of figures for `examples/basic`: Blob counts, request bytes and decoded bytes. Neither item waits for the other.
  - [index-11-cutover-after-release.md](./index-11-cutover-after-release.md): the same release. After its floor raise, a conductive pin below that release ends as `UnsupportedMoklyVersion`. Neither item waits for the other.
  - [hosted-upload-reuse-check.md](./hosted-upload-reuse-check.md): the same release and the same uploaded and unchanged counts. The push build after the pull request build shows the reuse of unchanged files. Neither item waits for the other.
  - [cloud-progress-folding-unproven.md](./cloud-progress-folding-unproven.md): the same pin bump. Its watch of the build card of a large catalogue can use the builds of step 2 here.
  - [desktop-release-before-layout-release.md](./desktop-release-before-layout-release.md): it ships the npm release that this task needs. This item waits for it.
