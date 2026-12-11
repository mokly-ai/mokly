# Operator docs and two READMEs pass 300 lines

- **Severity:** Low (estimate). **Effort:** Large. **Confidence:** High. **Harder later:** Yes, because each change to a runbook grows it and adds anchors that the split must retarget.
- **Kind:** Fix after merge.
- **Added:** 2026-10-30, from outside-the-scope notes of the Milestone 5 and 6B review TODOs in the deleted `plans/foundation-terraform-from-ci.md`, on the branch `calummoore/plans-skill-update`.
- **Location:** `docs/ops/deploy.md`, `docs/ops/secrets.md`, `docs/ops/environment.md`, `infra/terraform/README.md`, `xtask/README.md` and the root `README.md`.
- **Reason:** The split moves runbook and README text that operators and developers follow, and the branches that found these docs changed none of them for a split. It reaches the inbound anchor links of many files, outside the work of those branches.
- **Checked:** 2026-12-02, on the smaller catalogue JSON branch after its merge of pull request #649, the family file change. The line counts of **Problem** and of option A were checked again on 2026-12-10, at the head of that branch.
- **Checked:** 2026-12-08, on the branch `calummoore/agents-panel-m35-session-tabs-crsp`, whose session title key grew three of the docs. At commit `d40a05cd5`, `docs/ops/deploy.md` had 926 lines, `docs/ops/secrets.md` 637, `docs/ops/environment.md` 514 and `infra/terraform/README.md` 463. After the branch, they have 926, 705, 522 and 467.
- **Checked:** 2026-12-08, the same day: the outcome changed from "ask the user" to "fix after merge". The only trade-off reason, that no rule caps a runbook, does not hold, and A changes no requirement and deletes no fact. The owner's rule of 2026-12-08 also keeps for the owner only a new gate or rejection of shipped behaviour, a change of a stored format, a change of the shared skills, a reversal of the owner's decisions, and a change of shipped output.
- **Category:** Docs or spec.

- **Background:**
  - The rules of the old cloud repository split a file that passed 300 lines. The Foundation review of 2026-10-23 listed five docs past it: `README.md`, `xtask/README.md`, `infra/terraform/README.md`, `docs/ops/deploy.md` and `docs/ops/secrets.md`. Its Milestone 6B review added `docs/ops/environment.md`.
  - On 2026-11-20, #350, commit `5cba4dc4b`, moved the cloud into this repository. Here `AGENTS.md` caps changed TypeScript and JavaScript files at 300 lines and protocol pages at 250 lines. The shared `documentation` skill sets its 250-line target only for protocol and architecture docs. Neither gives a runbook under `docs/ops/` or a README a number of its own, and no check reads their length.
  - The shared always-on rules from `Firna-AI/skills`, which `AGENTS.md` names, apply to every file: "Keep files short. Target about 200 lines and split a file that passes 300." So all six docs pass the split limit of those rules.
  - At the 2026-11-17 check, before the later scope expansion, the four
    operator docs were `docs/ops/deploy.md` at 902 lines,
    `docs/ops/secrets.md` at 546, `infra/terraform/README.md` at 449 and
    `docs/ops/environment.md` at 445. The root `README.md` had 332 lines and
    `xtask/README.md` had 359 lines. The earlier item treated the absence of a
    repository cap as a user decision.
  - `docs/ops/deploy.md` already moved its Mokly release cutover steps to `docs/ops/mokly-release-cutover.md`. Its "Mokly Release Cutover" section, at line 798, keeps a short summary and a link.
  - Outside `plans/`, about 20 files each name `docs/ops/deploy.md`, `docs/ops/secrets.md` and `docs/ops/environment.md`, with 25 anchor links to them in all. 10 places in 5 files name `infra/terraform/README.md`. A count of 2026-12-08 on the agents panel branch found 29 anchor links in 17 files that point to the four operator docs, and 12 links of the docs to their own sections. All of them are in the link check, so a split starts with a page plan and an anchor list.
- **Problem:** Six docs pass 300 lines. On 2026-12-10, at the head of the smaller catalogue JSON branch, `docs/ops/deploy.md` has 931 lines, `docs/ops/secrets.md` 573, `docs/ops/environment.md` 548, `infra/terraform/README.md` 459, `xtask/README.md` 415 and the root `README.md` 342.
- **Impact if no action:** Operators and developers read long pages to find one step, and each change makes a split harder.
- **Root question:** How do these six docs get under the split limit of the always-on rules, with every fact kept, when no check reads their length?
- **Options:**
  - **A.** Split each of the six docs into linked pages by task, and retarget every inbound link and anchor. Cost: A moves 3,268 lines, 2,511 of them in the four operator docs. It retargets the links of about 20 files for each runbook, 25 anchor links among them, the 10 links to `infra/terraform/README.md`, and the links to the two READMEs. Each rule that it moves must stay. Effort: Large.
  - **B.** Split only `docs/ops/deploy.md`, the longest. Cost: it retargets the links of about 20 files and 15 anchor links, and the five other docs stay past the split limit. Effort: Medium.
  - **C.** Leave them, because `AGENTS.md` and its gate cap no runbook or README. Cost: the six docs stay past the split limit of the always-on rules. Effort: Small.
- **Left out:** A length check for runbooks and READMEs. It is a new gate, which needs the user, and [changed-files-have-no-length-check.md](./changed-files-have-no-length-check.md) holds that choice.
- **Wider fix:** None. The split rule of the always-on rules is in force. [changed-files-have-no-length-check.md](./changed-files-have-no-length-check.md) holds a length check for changed Markdown outside `docs/protocol/`. That check is a new gate, so it waits for the user.
- **Previous examples:** The READMEs of the viewer, the mockups, the site and the Browse shell also pass the split limit. `viewer-readme-passes-300-lines.md`, `mockups-readme-passes-300-lines.md`, `site-readme-passes-300-lines.md` and `shell-readme-length.md` record them. Splits that already happened: the move of the Mokly release cutover steps of `docs/ops/deploy.md` into `docs/ops/mokly-release-cutover.md`, the topic pages and code pages of `crates/mokly-graph` and `crates/mokly-server`, and the move of the API section of `docs/architecture/cloud.md` into `docs/architecture/cloud-api.md` on 2026-12-08.
- **Related:**
  - [viewer-readme-passes-300-lines.md](./viewer-readme-passes-300-lines.md): the same class and the same shared wider fix, for `packages/viewer/README.md`. Each item splits its own files, so neither waits for the other.
  - [mockups-readme-passes-300-lines.md](./mockups-readme-passes-300-lines.md): the same class and the same shared wider fix, for `docs/mockups/README.md`. Each item splits its own files, so neither waits for the other.
  - [site-readme-passes-300-lines.md](./site-readme-passes-300-lines.md): the same class and the same shared wider fix, for `apps/site/README.md`. Each item splits its own files, so neither waits for the other.
  - [shell-readme-length.md](./shell-readme-length.md): the same class and the same shared wider fix, for `packages/viewer/src/shell/README.md`. Each item splits its own files, so neither waits for the other.
  - [changed-files-have-no-length-check.md](./changed-files-have-no-length-check.md): a shared wider fix. Its option B extends the changed-file length audit to changed READMEs and runbooks, with an exact cap for each file that passes its limit today. That check would report each of these docs in the change that grows it. The check is a new gate, so it waits for the user.
  - `plans/follow-ups/active-plans-pass-300-lines.md`: the same class for two
    active plans. The earlier scope left `plans/` out, while a wider limit
    could report a plan that grows past it.
  - `plans/follow-ups/mkc-api-readme-passes-300-lines.md` and `plans/follow-ups/cloud-development-guide-passes-300-lines.md`: the same class for two other docs. The guide item covers `docs/development/cloud.md`, which this item does not.
  - `plans/follow-ups/store-pg-readme-passes-300-lines.md`: the same class for the store crate README.
  - `plans/follow-ups/doc-splits-have-no-removal-audit.md` holds the rule of the last sentence of this item: a split accounts for each rule that it moves.
  - `plans/follow-ups/foundation-old-commit-reruns-not-refused.md` links `docs/ops/deploy.md#stable-environment-apply`, which A can move.
  - `plans/follow-ups/desktop-release-environment.md` links `docs/ops/secrets.md#desktop-release-secrets`, which A can move.
  - `plans/follow-ups/browser-integrity-check-unmanaged.md` links `infra/terraform/README.md#shared-foundation`, which A can move.
  - `plans/follow-ups/leaked-secrets-have-no-fast-path.md`: its leak rule adds anchors to `docs/ops/secrets.md` that A's split must move.
  - `plans/follow-ups/secret-key-loss-effects-not-in-runbook.md`: its option A adds text to the key list section of `docs/ops/secrets.md`, which A's split must move.
  - `plans/follow-ups/deploy-render-proof-counts-an-older-chart.md`: the same file. Its options B and E move a dated record out of `docs/ops/deploy.md`, and a split moves the section that holds it.
  - [model-readme-passes-300-lines.md](./model-readme-passes-300-lines.md): the same class and the same shared wider fix, for `crates/mokly-model/README.md`. Each item splits its own README, so neither waits for the other.
  - [sidecar-readme-split.md](./sidecar-readme-split.md): the same class, for `packages/mokly/src/sidecar/README.md`, which has 1,508 lines. Each item splits its own README, so neither waits for the other.
  - `plans/follow-ups/app-config-reference-is-hand-kept.md`: the split of `docs/ops/deploy.md` here can carry its one-page reference of the app-config JSON, option B there.
  - `plans/follow-ups/values-rollout-checks-the-serving-reader.md`, a weak link: the same runbook. Its fix edits the rollout paragraph of `docs/ops/deploy.md`, which the split here can move. The change that lands second edits the paragraph where it then is. Neither item waits for the other.
  - `plans/follow-ups/saved-checkout-replays-ignore-the-writes-value.md`, a weak link: the same runbook. Its fix edits the overage paragraph of `docs/ops/environment.md`, which the split here can move. Neither item waits for the other.
- **Recommendation:** A. The always-on rules split each file that passes 300 lines, so each of the six docs splits. B leaves five docs past that limit, and C leaves all six. The first recommendation was B, which rested on the claim that no rule caps a runbook.
- **Action:** fix after merge, apply A, because the always-on rule to split a file that passes 300 lines settles the choice, and the split moves text and inbound anchors outside the branches that found it.

When you move text, account for each rule that you move, so that no rule is dropped.

Source: [the Milestone 5 review TODO](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/foundation-terraform-from-ci.md?plain=1#L435-L469) and [the Milestone 6B review TODO](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/foundation-terraform-from-ci.md?plain=1#L528-L562) of the deleted plan.
