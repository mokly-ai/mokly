# Operator docs pass 300 lines

- **Severity:** Low (estimate). **Effort:** Medium (estimate). **Confidence:** High. **Harder later:** Yes, because each change to a runbook grows it and adds anchors that the split must retarget.
- **Kind:** Fix after merge.
- **Added:** 2026-10-30, from outside-the-scope notes of the Milestone 5 and 6B review TODOs in the deleted `plans/foundation-terraform-from-ci.md`, on the branch `calummoore/plans-skill-update`.
- **Location:** `docs/ops/deploy.md`, `docs/ops/secrets.md`, `docs/ops/environment.md` and `infra/terraform/README.md`.
- **Reason:** The split reaches four operator docs and 29 inbound anchor links in 17 files, outside the work of the branches that found it.
- **Checked:** 2026-11-17, in the combined repository. `docs/ops/deploy.md` has 902 lines, `docs/ops/secrets.md` 546, `infra/terraform/README.md` 449 and `docs/ops/environment.md` 445.
- **Checked:** 2026-12-08, on the branch `calummoore/agents-panel-m35-session-tabs-crsp`, whose session title key grew three of the docs. At commit `d40a05cd5`, `docs/ops/deploy.md` had 926 lines, `docs/ops/secrets.md` 637, `docs/ops/environment.md` 514 and `infra/terraform/README.md` 463. After the branch, they have 926, 705, 522 and 467.
- **Checked:** 2026-12-08, the same day: the outcome changed from "ask the user" to "fix after merge". The only trade-off reason, that no rule caps a runbook, does not hold, and A changes no requirement and deletes no fact. The owner's rule of 2026-12-08 also keeps for the owner only a new gate or rejection of shipped behaviour, a change of a stored format, a change of the shared skills, a reversal of the owner's decisions, and a change of shipped output.
- **Category:** Docs or spec.

- **Background:**
  - The rules of the old cloud repository split a file that passed 300 lines. The Foundation review of 2026-10-23 listed five docs past it: `README.md`, `xtask/README.md`, `infra/terraform/README.md`, `docs/ops/deploy.md` and `docs/ops/secrets.md`. Its Milestone 6B review added `docs/ops/environment.md`.
  - On 2026-11-17 the cloud moved into this repository. Here `AGENTS.md` caps changed TypeScript and JavaScript files at 300 lines and protocol pages at 250 lines, and the gate checks only those. The shared `documentation` skill sets its 250-line target for protocol and architecture docs.
  - The shared always-on rules, which `AGENTS.md` names, also say for every file: "Keep files short. Target about 200 lines and split a file that passes 300." So the rule covers a runbook and a README too, although no gate checks it.
  - The root `README.md` has 342 lines and `xtask/README.md` has 415 lines, at commit `d40a05cd5` of 2026-12-08 and after the branch of the second Checked line. They pass the same rule. This item does not cover them.
- **Problem:** Four operator docs pass 300 lines, against the shared split rule. `docs/ops/deploy.md` has 926 lines. Its Mokly release cutover steps live in `docs/ops/mokly-release-cutover.md`, and its "Mokly Release Cutover" section keeps a short summary and a link.
- **Impact if no action:** Operators read long runbooks to find one step, and each change makes a split harder.
- **Root question:** How do the four long operator docs get back under the split rule, with every fact kept?
- **Options:**
  - **A.** Split each of the four docs into linked pages by task, and retarget every inbound anchor. 29 anchor links in 17 files point to the four docs, and the docs hold 12 links to their own sections. All of them are in the link check, so the split starts with a page plan and an anchor list. Effort: Medium.
  - **B.** Split only `docs/ops/deploy.md`, the longest. The other three stay past the split rule. Effort: Small.
  - **C.** Leave them. All four stay past the split rule. Effort: Small.
- **Left out:** A new length rule for runbooks and READMEs, because it changes a repository rule, which is a separate decision.
- **Wider fix:** None. No check covers the length of a runbook. `plans/follow-ups/changed-files-have-no-length-check.md` holds such a check, which is a new gate and waits for the user.
- **Previous examples:** The move of the Mokly release cutover steps of `docs/ops/deploy.md` into `docs/ops/mokly-release-cutover.md`. The topic pages and code pages of `crates/mokly-graph` and `crates/mokly-server`. The move of the API section of `docs/architecture/cloud.md` into `docs/architecture/cloud-api.md` on 2026-12-08.
- **Related:**
  - `plans/follow-ups/active-plans-pass-300-lines.md`: the same class for two active plans.
  - `plans/follow-ups/mkc-api-readme-passes-300-lines.md`, `plans/follow-ups/cloud-development-guide-passes-300-lines.md` and `plans/follow-ups/site-readme-passes-300-lines.md`: the same class for three other docs. The guide item covers `docs/development/cloud.md`, which this item does not.
  - `plans/follow-ups/changed-files-have-no-length-check.md`: its option B would report a runbook that grows past the rule, in the change that grows it.
  - `plans/follow-ups/doc-splits-have-no-removal-audit.md` holds the rule of the last sentence of this item: a split accounts for each rule that it moves.
  - `plans/follow-ups/store-pg-readme-passes-300-lines.md`: the same class for the store crate README.
  - `plans/follow-ups/foundation-old-commit-reruns-not-refused.md` links `docs/ops/deploy.md#stable-environment-apply`, which A can move.
  - `plans/follow-ups/desktop-release-environment.md` links `docs/ops/secrets.md#desktop-release-secrets`, which A can move.
  - `plans/follow-ups/browser-integrity-check-unmanaged.md` links `infra/terraform/README.md#shared-foundation`, which A can move.
  - `plans/follow-ups/leaked-secrets-have-no-fast-path.md`: its leak rule adds anchors to `docs/ops/secrets.md` that A's split must move.
  - `plans/follow-ups/secret-key-loss-effects-not-in-runbook.md`: its option A adds text to the key list section of `docs/ops/secrets.md`, which A's split must move.
  - `plans/follow-ups/deploy-render-proof-counts-an-older-chart.md`: the same file. Its options B and E move a dated record out of `docs/ops/deploy.md`, and a split moves the section that holds it.
- **Recommendation:** A. Only A brings all four docs under the shared split rule, and B and C leave docs past it. The first recommendation was B, which rested on the claim that no rule caps a runbook.
- **Action:** fix after merge, apply A, because the split reaches four operator docs and their inbound anchors, outside the work of the branches that found it.

When you move text, account for each rule that you move, so that no rule is dropped.

Source: [the Milestone 5 review TODO](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/foundation-terraform-from-ci.md?plain=1#L435-L469) and [the Milestone 6B review TODO](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/foundation-terraform-from-ci.md?plain=1#L528-L562) of the deleted plan.
