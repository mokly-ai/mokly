# Mokly 0.18.0 release cutover

- **Severity:** High. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Post-merge task.
- **Added:** 2026-11-02, from the post-merge tasks of the Mokly 0.18.0 upgrade plan on the branch `calummoore/mokly-cli-upgrade`, deleted with that change.
- **Location:** `docs/ops/mokly-release-cutover.md:59-112`, the section Order.
- **Reason:** Each step needs the merged and deployed change.

- **Terms:**
  - **Cutover:** the deploy order that moves each stable environment from 0.14.0 publications to 0.18.0 publications.
  - **Dogfood catalogue:** this repository's own mockup catalogue, published to each stable environment.
  - **Index 11 change:** the change that raises the catalogue index to version 11 and the entry detail to version 5. After its deploy, the receiver accepts only catalogue index 11.
- **Background:**
  - The upgrade does not convert stored 0.14.0 publications. On 2026-10-26 the user chose to reset each stable environment's database after the deploy.
  - The reset also removes accounts, workspaces and projects.
  - On 2026-10-26 the user chose to run the preview capture proof after the merge, because the capture tools on `main` refuse the upgrade's own pull request.
  - On 2026-11-17 Mokly Cloud moved into this repository at Mokly 0.19.0. It uses the workspace Mokly packages, so each deploy of `main` carries Mokly 0.19.0 or later.
  - `docs/ops/mokly-release-cutover.md` holds three cutovers: the Index 11 Cutover at lines 11-46, the Frame Upgrade at lines 48-57, and the earlier 0.18 format cutover from 0.14 in the section Order at lines 63-112. Lines 59-61 say that the section Order applies only to an environment that still needs that cutover. The Index 11 Cutover keeps every publication and needs no reset.
  - The 0.18.0 receiver answers HTTP 426 to every upload envelope other than 3, as `docs/ops/mokly-release-cutover.md:67-71` says, and releases up to 0.16 write envelope 2, as `docs/protocol/cloud/mokly-artifact-compatibility.md:115` says. So each 0.14.0 publication is older than the first deploy of that receiver.
  - That deploy ran the migration `202611021200_publication_base_comparison`. Diesel records the time of each migration in the table `__diesel_schema_migrations`. A reset runs every migration again, so after a reset the check of step 1 below gives 0.
  - After the index 11 change deploys, every upload from a released CLI gets HTTP 426 until the first release that writes index 11 ships, as `docs/ops/mokly-release-cutover.md:25-26` says.
- **Task:**
  1. Check each stable environment with its deployment Postgres credentials, as `docs/ops/check-recovery.md` uses them:

     ```sh
     psql "$MKC_DATABASE_URL" -c "SELECT count(*) FROM publications WHERE created_at < (SELECT run_on FROM __diesel_schema_migrations WHERE version = '202611021200')"
     ```

     A count of 0 means that the environment holds no publication from 0.14.0 or earlier, so it needs no step of the section Order. A count above 0 means that it needs steps 2 to 8.

  2. Deploy the API and the app before any job publishes with 0.18.0 or later. Each deploy of `main` now does this.
  3. Reset main-preview, and production when it is enabled, with the deploy reset.
  4. Republish the dogfood catalogue in each reset environment.
  5. Recreate every labelled pull-request preview that was created before the merge.
  6. Run the preview capture proof on the next labelled pull request.
  7. Run the credentialed publish proof of `docs/ops/deploy.md`, and record it. After the index 11 change deploys, wait for the first release that writes index 11, and run the proof with that release, as step 8 of the Index 11 Cutover says at `docs/ops/mokly-release-cutover.md:45-46`. This also serves `plans/follow-ups/stable-publish-proof-incomplete.md`.
  8. Follow the gzip Blob rollout of `docs/ops/publish-smoke.md`, as the last step of the section Order says at `docs/ops/mokly-release-cutover.md:148-149`.

  Steps 2 to 8 are the seven steps of the section Order, in its order.

- **Impact if no action:** Stable environments keep 0.14.0 publications that the current viewer cannot open, and the upload path stays unproven against real credentials.
- **Needs:** The merged change, deploy access and the deployment Postgres credentials of each stable environment, and the dogfood publishing token. After the index 11 change deploys, step 7 also needs the first release that writes index 11.
- **Done when:** The check of step 1 gives 0 in each stable environment. For each environment that ran steps 2 to 8, the dogfood catalogue is republished, the preview proof passed on a labelled pull request, the runbook records the publish proof, and the gzip Blob rollout is done.
- **Related:**
  - [stable-publish-proof-incomplete.md](./stable-publish-proof-incomplete.md): step 7 runs the same publish proof.
  - [hosted-upload-reuse-check.md](./hosted-upload-reuse-check.md): the same credentialed publication. One publication with the first release that writes index 11 can serve both.
  - [dogfood-catalogue-not-published-from-ci.md](./dogfood-catalogue-not-published-from-ci.md): step 4 runs the commands at `docs/ops/mokly-release-cutover.md:82` and `:94`, which name the old repository `mokly-ai/mokly-cloud`. That item records the problem.
  - [cloud-gzip-listing-rollout.md](./cloud-gzip-listing-rollout.md): it covers the gzip Blob rollout of step 8.
  - [viewer-frames-refuse-desktop-host.md](./viewer-frames-refuse-desktop-host.md): a weaker link, the same wait. Its second proof of the desktop frames needs the first release that writes index 11, as step 7 does, so both can run in the same window.
  - [publish-proof-needs-compatible-release.md](./publish-proof-needs-compatible-release.md): step 7 here runs the publish proof, which gets HTTP 426 until an npm release writes the formats that the deployed receiver reads.
