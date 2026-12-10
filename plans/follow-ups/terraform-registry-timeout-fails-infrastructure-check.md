# A Terraform registry timeout fails the infrastructure check

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-10, from the CI of commit `e4a683d2e` of the branch
  `calummoore/agents-panel-m33-serve-build-state-route-dvre`, pull request
  #813, as an unrelated flaky failure.
- **Location:**
  - `infra/scripts/check-terraform.sh:5-12`. Line 6 sets the plugin cache,
    and line 9 runs `terraform init` for each root.
  - `xtask/src/check/cloud_commands.rs:41-43`, the `cloud-terraform` suite,
    which runs the script.
  - `.github/workflows/ci.yml:569-578`, the matrix row "Workspace checks
    (infrastructure)", and `:803-813`, its step "Verify the partition".
  - The `.terraform.lock.hcl` files of the 11 roots that use providers.
    `infra/terraform/modules/naming` has no providers and no lock file.
  - `infra/toolchains.json:2`, the Terraform version pin.
- **Reason:** The failure touches no file of the branch that saw it, and one
  rerun of the failed job passed.

- **Source:** Implementation.
- **Category:** Process.
- **Terms:**
  - **Terraform root:** a folder that `terraform init` initializes on its
    own. The script checks 12 roots: the 9 modules under
    `infra/terraform/modules/`, `bootstrap`, `foundation`, and
    `environment`.
  - **Provider registry:** the public Terraform registry at
    `registry.terraform.io`. `terraform init` asks it for the list of
    versions of each provider.
  - **Required CI:** the job of `.github/workflows/ci.yml` that requires
    every verification job. A pull request needs it to merge.
  - **Plugin cache:** the folder in `TF_PLUGIN_CACHE_DIR`. The script puts
    it at `.context/terraform-plugin-cache`. No `actions/cache` entry keeps
    it, so each CI job starts with an empty cache.
- **Background:**
  - The CI row "Workspace checks (infrastructure)" runs the suite
    `cloud-migrations`, then `cloud-openapi-lint`, `cloud-terraform`,
    `cloud-helm`, and `cloud-toolchain-pins`. `cloud-terraform` runs
    `node xtask/scripts/strict-command.mjs bash infra/scripts/check-terraform.sh`.
  - For each root, the script runs `terraform init -backend=false
-input=false -lockfile=readonly`, then `validate` and `test`.
  - The lock files pin `cloudflare/cloudflare` in 3 roots and
    `hashicorp/google` in 10 roots. `terraform init` asks the provider
    registry for the version list of each provider of each root, also when
    the lock file and the plugin cache already hold the version. So one run
    of the script sends about 13 such requests.
  - Terraform's registry client makes 2 attempts by default, each with a
    timeout of 10 seconds. Terraform reads `TF_REGISTRY_DISCOVERY_RETRY` for
    the number of retries and `TF_REGISTRY_CLIENT_TIMEOUT` for the timeout in
    seconds. Confirm both names and the defaults in the docs of Terraform
    1.16.2, the version that `infra/toolchains.json` pins, before a change.
  - The tool installer `infra/scripts/install-tools.sh:10-11` already
    downloads Terraform with `curl --retry 3`.
- **Problem:** A short fault of the provider registry fails the
  infrastructure check, and with it Required CI.
  - On 2026-12-10, attempt 1 of CI run 48448451928, for commit
    `e4a683d2e`, failed in the job "Workspace checks (infrastructure)", step
    "Verify the partition". The first 10 roots passed. The init of
    `infra/terraform/foundation` asked the registry for the version list at
    01:29:15 UTC and failed at 01:29:37 UTC, after two attempts. The first
    root, `infra/terraform/modules/dns`, had installed
    `cloudflare/cloudflare` v5.25.0 into the plugin cache at 01:28:59 UTC.
    The failure text:

    ```text
    Error: Failed to query available provider packages

    Could not retrieve the list of available versions for provider
    cloudflare/cloudflare: could not query provider registry for
    registry.terraform.io/cloudflare/cloudflare: the request failed after 2
    attempts, please try again later: Get
    "https://registry.terraform.io/v1/providers/cloudflare/cloudflare/versions":
    context deadline exceeded
    ```

  - The suite then printed ``[xtask/command] `node xtask/scripts/strict-command.mjs bash infra/scripts/check-terraform.sh` failed with status 1``.
  - Rerun outcome: **Re-run failed jobs** started the job again at 01:44:39
    UTC. Attempt 2 passed, and the run concluded with success.
  - The branch changes no file under `infra/` or `.github/`.
- **Impact if no action:** Required CI turns red now and then without a
  cause in the branch. Each case costs a rerun and a CI wait.
- **Root question:** How does the infrastructure check initialize its
  Terraform roots without failing on a short fault of the provider
  registry?
- **Options:**
  - **A.** Change nothing. A person reruns the failed job. Effort: Small.
  - **B.** Export higher values of `TF_REGISTRY_DISCOVERY_RETRY` and
    `TF_REGISTRY_CLIENT_TIMEOUT` in `check-terraform.sh`, for example 4
    retries and 30 seconds. Terraform then retries each registry request
    itself, for each root and each provider. Cost: a long outage of the
    registry fails a few minutes later. Effort: Small.
  - **C.** Run `terraform init` of a root once more after a pause when it
    fails. Init writes only the `.terraform` folder of the root and the
    plugin cache, so a second init is safe. A lasting failure, such as a
    lock file hash that does not match, fails one init later. The script
    gets retry logic that no test runs. Effort: Small.
  - **D.** Stop the registry requests on a cache hit. Fill a local provider
    mirror with `terraform providers mirror`, keep it with an
    `actions/cache` entry keyed on the hash of the lock files, and point
    Terraform at it with a CLI configuration file that has a
    `filesystem_mirror` block. Init then reads no registry while the key
    matches. Cost: a new cache entry that counts against the cache budget
    of `docs/protocol/ci-verification-security.md:125-127`, a CLI
    configuration file, and a cache miss still reads the registry. Effort:
    Medium.
- **Left out:**
  - Skip the check when the registry fails. That hides the result of
    `validate` and `test` for the whole run.
  - Provider binaries in the repository. They add large binaries to Git for
    a failure that a retry covers.
  - One init for all roots. Terraform initializes each root on its own, and
    the plugin cache already shares the downloads.
- **Wider fix:** D. It removes the registry request of each root from each
  run with a cache hit, so no registry fault can reach the check then.
- **Previous examples:** None found. Since 2026-12-04, 28 CI runs had a
  rerun. Two other failures of "Workspace checks (infrastructure)", in runs
  48214309423 and 48214226843 on 2026-12-09, failed in
  `cargo xtask migration-immutability`, a different cause.
- **Related:**
  - `plans/follow-ups/cloudflare-api-errors-fail-infrastructure-plans.md`:
    the same class, a short fault of an external service that fails an
    infrastructure job. That item covers Cloudflare API errors in the plan
    step of the credentialed jobs, which is a different failure. Neither
    item waits for the other.
  - `plans/follow-ups/ci-npm-registry-stalls.md`: the same class, for the
    npm registry. Neither item waits for the other.
  - `plans/follow-ups/ci-chromium-install-mirror-hang.md`: the same class,
    for the apt mirrors of the Chromium install. Neither item waits for the
    other.
- **Recommendation:** B. One setting covers each init of each root with no
  new script logic, and a lasting failure still fails the check. D best
  protects the check, because a cache hit sends no registry request.
- **Action:** fix after merge, apply B, because the failure is outside the
  branch that met it.
