# Cloudflare API errors fail infrastructure plans

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-09, from the push of `f3dadbacb` to `main`, the merge of pull request #808 from the branch `calummoore/json-data-views-mm0d`, as an unrelated flaky failure.
- **Location:** The plan command of `terraform_root` at `infra/scripts/terraform-root.sh:41-44`. The step "Save the foundation plan" at `.github/workflows/foundation.yml:58-60` runs it through `infra/scripts/terraform-foundation.sh`. The step "Plan main-preview with real providers" at `.github/workflows/ci.yml:953-957` and the jobs "Plan main-preview infrastructure" at `.github/workflows/deploy.yml:279` and "Plan production infrastructure" at `:620` run it through `infra/scripts/terraform-environment.sh`.
- **Reason:** The failure touches no file of the branch that saw it, and its fix changes how a check of CI and of the deploy treats a failed plan.

- **Terms:**
  - **Foundation run:** a run of `.github/workflows/foundation.yml`, which plans and applies the shared Terraform root `infra/terraform/foundation` on each push to `main`.
  - **Deploy wait:** the job "Wait for foundation" of `.github/workflows/deploy.yml`. It runs `infra/scripts/foundation-gate.py`, and the credentialed Deploy jobs start only after it passes.
  - **Certificate pack:** a Cloudflare TLS certificate resource. `cloudflare_certificate_pack.app_api` at `infra/terraform/foundation/main.tf:104` and `cloudflare_certificate_pack.catalogue` at `infra/terraform/modules/dns/main.tf:48` declare two of them.
- **Background:**
  - Each Terraform plan refreshes the state of each resource, so it reads each certificate pack from the Cloudflare API. Both roots pin the Cloudflare provider at `= 5.25.0`, in `infra/terraform/foundation/versions.tf:8` and `infra/terraform/environment/versions.tf:8`. This item does not say whether that provider retries an answer from 500 to 599 by itself.
  - `terraform_root` runs `terraform plan -detailed-exitcode` once. When the status is not 0 or 2, the script exits with that status. No step runs the plan again.
  - No test runs `terraform_root`. `infra/tests/test_corrections.py:18-26` checks only the text of the script and of its two wrappers.
  - On 2026-12-09, the push of `f3dadbacb` to `main` started CI run 48323065953 and Foundation run 48323066072 at 14:22:35 UTC. The push changed no file under `infra/`, `.github/`, or `scripts/cloud/`.
  - At 14:23:03 UTC, the CI job "Credential-gated infrastructure plan" failed in its step "Plan main-preview with real providers", attempt 1. This is its failure text, with the zone and pack ids replaced:

    ```text
    Error: failed to make http request
      with module.dns.cloudflare_certificate_pack.catalogue[0],
      on ../modules/dns/main.tf line 48, in resource "cloudflare_certificate_pack" "catalogue":
    GET "https://api.cloudflare.com/client/v4/zones/{zone}/ssl/certificate_packs/{pack}":
    500 Internal Server Error {"success":false,"errors":[{"code":500,"message":"An unknown API error occurred."}],"messages":[],"result":null}
    ```

  - At 14:23:23 UTC, the Foundation job "Plan foundation infrastructure" failed in its step "Save the foundation plan", attempt 1, for another zone:

    ```text
    Error: failed to make http request
      with cloudflare_certificate_pack.app_api,
      on main.tf line 104, in resource "cloudflare_certificate_pack" "app_api":
    GET "https://api.cloudflare.com/client/v4/zones/{zone}/ssl/certificate_packs/{pack}":
    503 Service Unavailable {"success":false,"errors":[{"code":503,"message":"An unknown error occurred saving data."}],"messages":[],"result":null}
    ```

  - At 14:23:47 UTC, the deploy wait of Deploy run 48323066352 failed with `Foundation run https://github.com/mokly-ai/mokly/actions/runs/48323066072 concluded failure for f3dadbacbbc8c6b88fbd9037ff2fdaf3004f2b34.` Its 13 credentialed jobs did not run. So mokly.ai kept the deploy of the commit before, and a reader of the cloud viewer did not see the merged change.
  - Rerun outcome: at about 14:31 UTC, a person used **Re-run all jobs** on the Foundation run, as `docs/ops/foundation.md` says. Attempt 2 passed. Its plan said `No changes. Your infrastructure matches the configuration.`, and its apply said `Apply complete! Resources: 0 added, 0 changed, 0 destroyed.` Then **Re-run failed jobs** on the Deploy run passed each job by 14:53:42 UTC. **Re-run failed jobs** on the CI run passed its three failed jobs by 14:56:48 UTC, and the run then passed all 59 jobs.
- **Problem:** A short fault of the Cloudflare API failed two Terraform plans of one push, 20 seconds apart, for two zones. The failed Foundation plan stopped the deploy of `main`. The deploy continued only after a person re-ran three runs by hand.
- **Impact if no action:** Each such fault during a push to `main` stops that deploy, and it can turn the CI of `main` red. The deploy waits until a person notices that a change is missing.
- **Root question:** How does a short fault of a provider API stop blocking the deploy of `main`, without hiding a real failure?
- **Options:**
  - **A.** Change nothing. A person re-runs the runs, as `docs/ops/foundation.md` says. Effort: Small.
  - **B.** Run the plan command of `terraform_root` once more after each failed plan. A plan reads only, so the second plan changes nothing. A plan that fails for a lasting reason, such as a configuration error, then fails one plan later. The new test needs a fake `terraform` and a fake `gcloud` on the `PATH`, because no test runs the script today. Effort: Medium.
  - **C.** Run the plan command once more only when the plan fails with a provider answer from 500 to 599. A lasting failure then fails at once. The match reads the provider's error text, which a provider upgrade can change. The test needs the same fakes as B. Effort: Medium.
  - **D.** Report a failed deploy wait at once, for example in an issue that the Deploy run opens with the failure text and the steps of `docs/ops/foundation.md`. It needs a new report path with its own permissions, and the deploy still waits for a person. Effort: Medium.
- **Left out:**
  - A retry of the apply, because a failed apply can change the state, and `docs/ops/foundation.md` says that Terraform then rejects the saved plan.
  - A re-run of the Foundation run that the deploy wait starts by itself, because `docs/ops/foundation.md` asks a person to correct the cause first, and the Foundation run applies infrastructure.
- **Wider fix:** B. One function runs each plan of CI and of the deploy, so one retry there covers each provider of each root, whatever text a fault gives.
- **Previous examples:** None found. The 99 earlier CI runs of pushes to `main`, back to 2026-11-27, had no failure of the job "Credential-gated infrastructure plan". The only other failed Foundation run of `main`, 46872296483 on 2026-12-02, failed with a Google Cloud 403 error.
- **Related:**
  - `plans/follow-ups/foundation-gate-misses-runs-during-api-lag.md`: a weak link, the same Deploy wait. A lag of the GitHub run lists fails the wait there, and a short fault of the Cloudflare API fails the Foundation plan here. Each fault stops the deploy of `main` until a person re-runs it. Neither item waits for the other.
- **Recommendation:** B. A plan reads only, so one more plan after a failure is safe, needs no match on the provider's text, and a second failure still stops the deploy.
- **Action:** decide after merge, because B adds a retry to a check of CI and of the deploy, and a retry can hide a failure, so the user chooses.
