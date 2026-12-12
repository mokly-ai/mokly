# The Deploy wait misses Foundation runs during lag

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from the Deploy runs of `3205652bf` (#665) and
  `deb0bcc13` (#667), found by the workspace branch
  `calummoore/mokly-npm-release-f3p9`.
- **Location:** `list_runs` at `infra/scripts/foundation-gate.py:24-42`, the
  registration limit at `:19-20` and `:83-91`, the argument test at
  `infra/tests/test_foundation_gate.py:71`, the fixture command at
  `infra/tests/fixtures/README.md:186-190`, the wait rule at
  `docs/protocol/cloud/foundation-promotion.md:64-83`, and the run queries of
  release preparation at `scripts/release/evidence_github.mjs:59-68`.
- **Reason:** The next push to `main` deployed both changes, so the failures
  blocked no release.

- **Source:** Implementation.
- **Category:** Product bug.
- **Terms:**
  - **Deploy wait:** the "Wait for foundation" job of
    `.github/workflows/deploy.yml`. It runs `infra/scripts/foundation-gate.py`
    before every credentialed Deploy job and passes only when the Foundation
    run of the same commit succeeded.
  - **Foundation run:** a run of `.github/workflows/foundation.yml`, which
    plans and applies the foundation Terraform root on each push to `main`.
- **Background:**
  - The wait lists runs with `gh run list --workflow foundation.yml --branch
main --commit {sha}`. The `--commit` filter maps to the `head_sha` query of
    the GitHub runs API. The wait then keeps the runs whose `headSha` equals
    the commit.
  - It polls every 30 seconds. When no run appears within 5 minutes, it fails
    with "No Foundation run of {sha} appeared within 5 minutes."
    `docs/protocol/cloud/foundation-promotion.md:72` states this limit.
  - Deploy run 46924519102 of `3205652bf`
    (https://github.com/mokly-ai/mokly/actions/runs/46924519102): the wait ran
    from 16:20:01Z to 16:25:15Z UTC on 2026-12-02 and failed with that message.
    Foundation run 46924517903 of the same commit started at 16:19:57Z and
    passed at 16:21:24Z.
  - Deploy run 46934423876 of `deb0bcc13`
    (https://github.com/mokly-ai/mokly/actions/runs/46934423876): the wait ran
    from 17:44:36Z to 17:49:50Z and failed the same way. Foundation run
    46934423874 started at 17:44:33Z and passed at 17:46:00Z.
  - GitHub reported an incident with Webhooks and Actions from 16:26Z. At about
    16:24Z, run lists filtered by `head_sha` or by `branch=main` returned no
    run of `3205652bf`, while the unfiltered run list of the repository showed
    its Foundation run as passed. Later in the incident, at about 17:10Z, the
    release head `bbf7e4707` showed 86 check runs, while the run list of its
    branch showed none.
  - The Deploy run of the next commit, `2a39a235c`, passed at 20:26Z and
    carried both changes.
- **Problem:** The wait depends on filtered run queries that can lag behind
  the runs that already exist. A lag longer than 5 minutes fails a Deploy run
  whose Foundation run passed.
- **Impact if no action:** During such a lag, a push to `main` does not
  deploy, and an operator must re-run the Deploy run or wait for the next
  push.
- **Root question:** How does the Deploy wait find the Foundation run of its
  commit when GitHub's filtered run queries lag?
- **Options:**
  - **A.** List the recent Foundation runs without the `--commit` and
    `--branch` filters, and filter by commit and branch in the script, which
    already compares `headSha`. Update the argument test and the fixture
    command. No requirement changes, but no observation shows that the
    workflow run list stays current during a lag. Effort: Small.
  - **B.** Raise the registration limit, for example to 20 minutes. It changes
    the 5-minute rule of `docs/protocol/cloud/foundation-promotion.md`, and a
    disabled Foundation workflow then fails later. Effort: Small.
  - **C.** Do A, and before the wait fails for a missing run, read the check
    runs of the commit, `GET /repos/{owner}/{repo}/commits/{sha}/check-runs`,
    as a second source, which stayed current during the lag. The wait still
    finds the run of its own commit within 5 minutes. Effort: Medium.
  - **D.** Do C, and give the run queries of release preparation the same
    second source. Effort: Medium.
- **Left out:** A `workflow_run` trigger:
  `docs/protocol/cloud/foundation-promotion.md:81-83` rejects it, because its
  commit is the branch head at event time.
- **Wider fix:** D. It removes the dependence on one GitHub index from both
  jobs that read runs by commit.
- **Previous examples:** The two Deploy runs above, on 2026-12-02.
- **Related:**
  - `plans/follow-ups/foundation-old-commit-reruns-not-refused.md`:
    the same script and the same wait loop. Its option B adds a refusal there,
    so the two changes can land together.
  - `plans/follow-ups/site-and-deploy-runs-have-no-order.md`: the same wait
    script. Its option D copies the wait of `foundation-gate` for the Site run,
    so a fix of the wait here applies to that copy too. Neither item waits for
    the other.
  - `plans/follow-ups/cloudflare-api-errors-fail-infrastructure-plans.md`: a
    weak link, the same Deploy wait. A short fault of the Cloudflare API fails
    the Foundation plan there, and a lag of the GitHub run lists fails the wait
    here. Each fault stops the deploy of `main` until a person re-runs it.
    Neither item waits for the other.
- **Recommendation:** C. It uses a source that stayed current during the lag
  and keeps the 5-minute rule. D protects the codebase best.
- **Action:** fix after merge, apply C, because it changes no requirement, and
  D follows in a separate change, as it reaches the release scripts.
