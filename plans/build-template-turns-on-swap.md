# Build template turns on swap

Status: Active. On branch `calummoore/mokly-cloud-build-swapfile-ebbe`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says.

Every Mokly Cloud build runs in a one-shot E2B sandbox of the build template
`mokly-build-v<N>`. Since 2026-11-28, the build runner turns on a 4 GiB swap
file at the start of the `install` step of each build. It runs four
`sudo -n` processes: `fallocate`, `chmod`, `mkswap`, and `swapon`. Each one
shows in the build log of the user, with its `exit` line. The runner also needs
passwordless `sudo` for the workload user for this setup only. Swap still
matters on the 8 GiB template `mokly-build-v10`: commit `cd428f0e1` records a
peak of 6,802 MiB for the build of the `conductive` repository.

This change moves the swap setup into the template. An E2B start command turns
on the swap file when E2B builds the template. E2B then takes a snapshot of the
running machine, and each sandbox starts from that snapshot with swap already
on. The runner then runs no swap commands, and the build log shows none. The
change also takes away the `sudo` rights that E2B's build gives the workload
user, and the candidate assertion proves the swap file of each release. It
does not change the size or the path of the swap file, and it does not change
Mokly's sidecar memory admission.

E2B's template build runs its own script, `configure.sh`, after the Dockerfile
steps. That script gives the workload user three `sudo` grants: the line
`user ALL=(ALL:ALL) NOPASSWD: ALL` in `/etc/sudoers`, membership of the `sudo`
group, and an empty password from `passwd -d user`. With Debian's rule
`%sudo ALL=(ALL:ALL) ALL`, the last two still give root when the first is
gone. The same script also runs `chmod -R 777 /usr/local`. This change does not
cover that, and Milestone 5 records it as a follow-up item.

User decision, 2026-11-30: the user chose to move swap into the template. The
alternatives were to keep the swap setup in the runner, or to remove swap. The
option that the user chose also removes passwordless `sudo` when nothing else
uses it, and requires that the template check shows `/swapfile` in
`/proc/swaps`. Nothing else in the runner uses `sudo`: a search of `crates/`
finds it only in `swap.rs` and its tests. This decision replaces the decision of
2026-11-28 in `docs/protocol/cloud/cloud-build-sandbox.md`, which rejected a
start command. That decision gave two reasons. A start command needs a new
template release. A rollback to an earlier release drops swap. Template
releases are now routine: `mokly-build-v10` shipped on 2026-11-30. The earlier
releases also have half the memory, so a rollback to one of them is already a
step down.

User decision, 2026-11-30, decision 1 below: option E. The start command
removes all three `sudo` grants of E2B's `configure.sh`, locks the workload
user's password, and remounts the root file system with `nosuid` as its last
step. The candidate assertion requires that `sudo -n true` and `sudo -S true`
with empty input both fail as the workload user, and that `/` has `nosuid`.
The alternatives were to remove only the `NOPASSWD` line with or without a
check, to purge the `sudo` package, to remove the grants without the remount,
or to start each build process with `no_new_privs`. The reason: E blocks every
set-user-ID route to root, whatever E2B's build adds. When Milestone 3 shows
that E2B needs a set-user-ID program, the fallback is D, the same change
without the remount.

User decision, 2026-11-30, review finding 1: option F. A fresh
`mokly-build-v11` sandbox showed that the workload user can write files that
root runs: `/usr/bin/envd` with mode `0777`, the helpers under `/usr/local/bin`,
and some systemd unit files. E2B's build sets these modes. The user decided
that root inside the one-shot sandbox is not a security boundary, because build
code can already read both tokens of its build, and the VM, the egress rules,
the one-shot lifetime, and the token scope are the boundaries. The template
contract now says that the workload user has no `sudo` grant, not that it
cannot become root. The `sudo` removal and the `nosuid` remount stay. The
alternatives were to remove write access from every path on `/` outside a short
list, with a release check, or to keep the sentence with a status line. The
follow-up item `build-code-can-replace-template-node.md` goes, because the
decision accepts its risk.

User decisions, 2026-11-30, on review findings 2 and 3:

- Finding 2: option D. Main-preview moves to the `mokly-build-v11` build
  reference before the merge, with the runner of `main`. Its builds then log a
  failed `sudo -n fallocate` and a failed cleanup `sudo -n rm -f /swapfile`,
  and they continue with the template's swap. One smoke pull request build
  proves v11 there. Production moves to the same reference just before the
  merge, so the merge deploys the new runner and v11 together. The
  alternatives were to move both environments first, to move both at the
  merge, to pair the runner and the reference in a release record, to keep the
  runner swap code for one more release, or to add a list of allowed
  references to the deploy.
- Finding 3: option H. The template does not change. The template contract and
  the runbook say that the removal of the `NOPASSWD` rule matches only the exact
  line, and that the candidate assertion cannot read the `sudo` rules under
  `nosuid`. The alternatives added a root check, a fail-closed `sed`, a
  Mokly-owned `sudoers` file, or a purge of `sudo`, each with a new release.

Design calls, all my calls on 2026-11-30:

- The start command creates the swap file, not a Dockerfile step. A Dockerfile
  step writes the file into an image layer, which can store it as a sparse
  file, and `swapon` rejects a file with holes. The start command runs in the
  final machine of the template, on its real root file system.
- `infra/e2b/build/build-template.mjs` sets the start command and its ready
  command through the SDK's `setStartCmd`. A Dockerfile `CMD` would also give a
  start command, but the SDK then waits a fixed 20 seconds and checks nothing.
- E2B runs the start command and the ready command as the workload user,
  because the Dockerfile ends with `USER user`. The start command runs one
  `sudo sh -c` script with `set -e`. The script turns on swap, removes the
  `sudo` rights that decision 1 names, and then writes a marker file under
  `/run`. The ready command passes only when the marker exists. So a failed
  step fails the template build, and E2B takes no snapshot of a machine with
  a part of the setup. The other way, `setUser('root')` before `setStartCmd`,
  makes root the default user of the template, because the SDK accepts no
  later `setUser`.
- The swap file keeps the path `/swapfile` and the `fallocate` size 4 GiB of
  the runner setup. `/tmp` is a 2 GB tmpfs and cannot hold it.
- Rollout order: replaced by the user decision on review finding 2 below. My
  first call was to merge the runner first and move each environment after the
  merge. The review showed that both environments ran `mokly-build-v10`, so
  builds would run with no swap between the two steps.
- Rollback during the rollout, my call on 2026-12-01 after review finding 6:
  while main-preview runs `mokly-build-v11` with the runner of `main`, a
  rollback restores its `mokly-build-v10` reference
  `8qnsulmlnusbrzsrknvd:5eee4395-f51a-405c-b0cc-91addaa81d2b`, because that
  runner still turns on swap. After the merge, no earlier release meets the
  template contract, so a rollback disables builds. The decision of 2026-11-26
  in `docs/ops/build-template.md` already accepts that fallback.

Contract owners:

- [Cloud build template](../docs/protocol/cloud/cloud-build-template.md).
- [Cloud build sandbox](../docs/protocol/cloud/cloud-build-sandbox.md).
- [Cloud build runner](../docs/protocol/cloud/cloud-build-runner.md).
- The [build template runbook](../docs/ops/build-template.md).
- The [build sandbox README](../crates/mkc-build-sandbox/README.md).

Replaced ways:

- The runner swap setup in `crates/mkc-build-sandbox/src/swap.rs` → the start
  command of the template. Consumers under `crates/mkc-build-sandbox/src`:
  the `SwapFile` in `runner.rs`, the `Swap` field and its `enable()` call in
  `session.rs`, `mod swap` in `lib.rs`, `_tests_/runner/swap_tests.rs` and
  `mod swap_tests`, `assert_swap_failure` in `_tests_/runner/logging.rs`, the
  swap calls in `_tests_/runner/script.rs`, and the `swap()` calls in
  `checkout_tests.rs`, `install_tests.rs`, `lifecycle_tests.rs`, and
  `publish_tests.rs`. Other consumers: the crate README, the `## Swap`
  section, the introduction, and the test list of `cloud-build-sandbox.md`,
  the `install` row and the swap exception of `cloud-build-runner.md`, the
  `sudo` rule of `cloud-build-template.md` and of the runbook, and nine
  follow-up items. Moved in Milestones 1 and 5. Deleted in Milestone 4.

## Milestone 1: Documentation and protocol

Depends on: none

State the template swap and the removed `sudo` as requirements, and remove the
runner swap setup from the contracts.

- [x] In `docs/protocol/cloud/cloud-build-template.md`, add a `## Swap` section:
      the template turns on a 4 GiB swap file at `/swapfile` with its start
      command, before E2B takes the snapshot. Move the root file system
      decision and the zram rejection from the sandbox contract. Add the
      decision of 2026-11-30, with the runner setup as the rejected option and
      its reason. Keep the sentence that swap does not change the sidecar
      memory admission.
- [x] In the same file, replace the `sudo` paragraph of
      `## Workload User And Environment`: the workload user cannot become
      root: it has no `sudo` grant, and `/` is mounted `nosuid`. Add the
      swap check and the two root checks of decision 1 to
      `## Candidate Assertion`.
- [x] In `docs/protocol/cloud/cloud-build-sandbox.md`, delete the `## Swap`
      section, the swap file of the introduction, and the swap tests of
      `## Verification`. Point each link to `#swap` in `docs/` and in every
      `README.md` at the new template section.
- [x] In `docs/protocol/cloud/cloud-build-runner.md`, remove the swap commands
      and the swap cleanup from the `install` row, the swap exception from the
      nonzero-exit rule, and the swap mentions of the introduction and of the
      test list.
- [x] In `docs/ops/build-template.md`, replace the `sudo` paragraph. Say that
      the release script sets the start command. Name the new checks under
      `## Verify The Streaming Boundary`.

## Milestone 2: Template start command and candidate assertion

Depends on: none

Make the next template release turn on swap and drop `sudo`, and make the
candidate assertion prove it.

- [x] In `infra/e2b/build/build-template.mjs`, call `setStartCmd` with the
      start command and the ready command of the design calls. The script
      removes the `sudo` rights that decision 1 chooses.
- [x] Move the fake SDK and the tests in
      `infra/tests/test_build_template_release.py` to the start command, with
      every assertion.
- [x] In `infra/e2b/tests/assert_build_template.py`, require a `/swapfile`
      entry of 4194300 KiB in `/proc/swaps`. The swap header uses one 4 KiB
      page, so a 4 GiB file shows as 4194300 KiB.
- [x] Require that `sudo -n true` and `sudo -S true` with empty input both
      fail, and that `/proc/self/mountinfo` shows `nosuid` for `/`.
- [x] Add the regression of each new check. Update the call count of the
      full-pass test in `infra/tests/test_build_template.py`.
- [x] Set `template_name` in `infra/e2b/build/e2b.toml` to `mokly-build-v11`.

## Milestone 3: Release candidate proof

Depends on: 2

Prove on a real candidate that a sandbox starts from the snapshot with swap on.
A throwaway template proved the start command on 2026-11-30 and was deleted.
Evidence: `.context/build-template-turns-on-swap/spike.md`.
This milestone needs the E2B team key. The secret `e2b_key` exists, but this
workspace cannot read it yet. When a step fails, stop, record the failure as a
finding, and ask the user before Milestone 4. The runner swap setup then stays.

- [x] Build `mokly-build-v11` as `## Build And Publish A Candidate` of the
      runbook says.
- [x] Run the live probe on its build reference. Require the PASS line.
- [x] In a fresh sandbox of the candidate, check that `free -m` shows 4095 MiB
      of swap and that `/proc/swaps` lists `/swapfile`. As the workload user,
      check that `sudo -n true` fails, and that `sudo -S true` with empty
      input fails. Check that `/` is mounted `nosuid`, and that E2B's process and file
      operations still work. Build the
      smoke repository
      `mokly-ai/mokly-build-smoke` with `npm ci` and `mokly build --strict`.
- [x] Record the release and the checks under `## Live Evidence` of the
      runbook. Save the command output under `.context/`.
      Evidence: `.context/build-template-turns-on-swap/v11-build.log`,
      `v11-probe.log`, and `v11-check.log`.

## Milestone 4: Runner without swap

Depends on: 3

Remove the runner swap setup.

- [x] Delete `crates/mkc-build-sandbox/src/swap.rs`, the `SwapFile` in
      `runner.rs`, the `Swap` field and its call in `session.rs`, and
      `mod swap` in `lib.rs`.
- [x] Delete `src/_tests_/runner/swap_tests.rs` and `mod swap_tests`, which
      cover only the removed setup. Delete `assert_swap_failure` in
      `logging.rs`. Remove the `swap()` calls from the checkout, install,
      lifecycle, and publish tests. Remove the swap calls from the expected install calls in
      `src/_tests_/runner/script.rs`, and keep every other assertion.
- [x] Update the crate README.
- [x] Run `cargo nextest run -p mkc-build-sandbox` and the early repository
      check.

## Milestone 5: Follow-up items

Depends on: 4

- [x] Delete `plans/follow-ups/build-template-probe-checks-swap.md`. This
      change adds the swap check that it asks for.
- [x] Delete `plans/follow-ups/build-output-mockup-omits-swap-commands.md`.
      The build log no longer has swap lines, so the mockups match it.
- [x] Update `plans/follow-ups/process-driver-owns-attempt-ending-outcomes.md`
      and `plans/follow-ups/log-text-states-unsettled-outcome.md`. Both name
      the swap call sites or the swap warning, which this change deletes.
- [x] Update the **Related** lines that name the deleted swap probe item:
      `build-template-pin-rule-has-two-copies.md`,
      `template-probe-hides-failure-reason.md`,
      `template-probe-pass-not-tied-to-assertion.md`,
      `template-probe-proves-no-template-env.md`, and
      `template-release-proves-no-comparison.md`.
- [x] Add a follow-up item for the `chmod -R 777 /usr/local` of E2B's
      `configure.sh`. Build code can replace the Node and npm files under
      `/usr/local`.
- [x] Add a follow-up item for the missing `mokly-build-v9` and
      `mokly-build-v10` records under `## Live Evidence` of the runbook.
- [x] Run the fresh check of the new and rewritten items, as the `plans`
      skill says.

## Milestone 6: Verification, commit, review, and pull request

Depends on: every other milestone

- [x] Run the targeted tests and the complete gate named in `AGENTS.md`.
      Evidence: `.context/build-template-turns-on-swap/gate-7.log` and
      `gate-7-desktop.log`.
- [x] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.

## Milestone 7: Rollout before the merge

Depends on: 3

Move main-preview to `mokly-build-v11` before the pull request opens, as the
user decision on review finding 2 says. The production step happens just before
the merge, after this plan is gone, so the pull request description carries it
as an unchecked pre-merge task. The GitHub Actions variables
`MKC_MAIN_PREVIEW_APP_CONFIG` and `MKC_PRODUCTION_APP_CONFIG` hold the build
references.

- [x] Set `builds.template` of main-preview to
      `5m5gmbz75fhg259ko8nj:02c96cec-0e8d-44bf-a107-fba1e63724d8`, and start a
      Deploy run of `main`. Evidence:
      `.context/build-template-turns-on-swap/rollout/`.
- [ ] Prove one pull request build of the smoke repository on main-preview:
      the check says "Catalogue ready to review.", and the build log shows
      the failed swap commands of the old runner and no other failure. Record
      it under `### Environments` of the runbook.

## Decisions

### 1. Build code can still become root

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Security.
- **Location:** `infra/e2b/build/build-template.mjs`, the start command, and
  `infra/e2b/tests/assert_build_template.py`, the `verify` function.
- **Terms:**
  - **Candidate assertion:** the script that the live probe runs as the
    workload user in a fresh sandbox of each new template, before an operator
    enables the template.
  - **Set-user-ID program:** a program, such as `sudo`, that runs as its
    owner, often root, whoever starts it.
- **Background:** Builds run code from the user's repository as the workload
  user. E2B's `configure.sh` gives that user three `sudo` grants: the
  `NOPASSWD` line, the `sudo` group, and an empty password. The user chose on
  2026-11-30 to take `sudo` away, because the runner no longer needs it. The
  candidate assertion checks the swap file. It checks nothing about root.
- **Problem:** The plan does not say which grants the start command removes,
  or how a release proves that build code cannot become root. A check of
  `sudo -n true` alone passes while the `sudo` group and the empty password
  still give root through `sudo -S`.
- **Impact if no action:** Build code can become root in its sandbox, and a
  later change of E2B's build can add a grant that nobody sees.
- **Root question:** How does every build sandbox keep build code from
  becoming root, whatever E2B's build grants?
- **Options:**
  - **A.** Remove only the `NOPASSWD` line and add no check. The `sudo` group
    and the empty password still give root, so A fails the user's choice.
    Effort: Small.
  - **B.** Remove only the `NOPASSWD` line. The candidate assertion requires
    that `sudo -n true` fails. B passes while `sudo -S` still gives root.
    Effort: Small.
  - **C.** The start command purges the `sudo` package, with
    `SUDO_FORCE_REMOVE=yes` because root's password is locked. The assertion
    requires no `sudo` on `PATH`. Other set-user-ID programs stay. E2B's own
    tools may expect `sudo`. Effort: Medium.
  - **D.** The start command removes all three grants and locks the password.
    The assertion requires that `sudo -n true` and `sudo -S true` with empty
    input both fail. A new grant shape fails the probe until the start command
    changes. Effort: Small.
  - **E.** D, and the start command remounts the root file system with
    `nosuid` as its last step. No set-user-ID program can then give root. The
    assertion also requires `nosuid` on `/`. The remount is kernel state, so
    it holds only while E2B restores the memory snapshot. Milestone 3 must
    prove that E2B's process and file operations still work. Effort: Medium.
  - **F.** D, and the runner starts each build process with
    `no_new_privs`, for example through `setpriv --no-new-privs`. It works on
    each release, whatever the template holds. It changes the process driver,
    its tests, and the runner contract, and it needs `setpriv` in the
    template. Effort: Medium.
- **Left out:** A check in each build, because every sandbox starts from the
  same snapshot, so the probe proves the same state before any build runs. A
  manual runbook check after each rollout, because the probe runs the same
  test earlier without a person.
- **Wider fix:** E. It blocks every set-user-ID route, whatever program or rule
  E2B adds. F blocks the same class in the runner. C is a direct fix.
- **Previous examples:** The probe gained its `npm ci`, Git, one-copy, and
  compiler checks after releases that lacked them.
- **Recommendation:** E, changed from B by the options check. It closes every
  set-user-ID route for about one hour more than D. When Milestone 3 shows
  that E2B needs a set-user-ID program, use D.
- **Action:** ask the user, because each option except A adds a check that can
  fail a template release, and the always-on rules reserve each new gate for
  the user.
- **Answer:** E, on 2026-11-30.

## Post-merge follow-up (non-blocking)

- [ ] After the merge, check one build in each environment: its log has no
      swap commands, and it publishes. Record it under `### Environments` of
      the runbook.
