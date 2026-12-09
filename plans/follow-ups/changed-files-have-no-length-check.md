# Changed docs outside the protocol have no length check

- **Severity:** Low (estimate). **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-10-30, from the Milestone 6B review follow-up of the deleted `plans/foundation-terraform-from-ci.md` and the post-merge notes of the deleted `plans/cloud-builds.md`, on the branch `calummoore/plans-skill-update`.
- **Location:** `scripts/verification/source-file-length.mjs:21-22`, the two patterns that select the files of the changed-file length audit. `scripts/verification/ratchets/length-policy.mjs:7-8` and `:99-109`, its limits and its check. The Length Audits section of `docs/protocol/ci-verification-repository.md`.
- **Reason:** The fix widens a gate check, and a new gate rule needs the user's approval.
- **Checked:** 2026-11-17, and again on 2026-12-02 at commit `cf50a84bd` in this repository. The changed-file length audit of the Repository suite checks changed TypeScript and JavaScript files against 300 lines and changed Markdown under `docs/protocol/` against 250 lines. No check reads the length of other Markdown files.
- **Category:** Repository rule.

- **Terms:**
  - **Changed-file length audit:** The Repository suite check that `cargo xtask source-file-length-lint` also runs alone. It reads the files changed against the fetched `origin/main`, plus working-tree and untracked files.
  - **Doc outside the protocol:** A Markdown file that is not under `docs/protocol/`: a README, an architecture doc, an operations runbook, a guide, or a mockup guide.
- **Background:**
  - The shared always-on rules target about 200 lines for a file and split a file that passes 300. The `documentation` skill targets about 250 lines for protocol docs and gives architecture docs the same target. Neither the shared skills nor `AGENTS.md` gives a README or a runbook a number of its own.
  - In the old cloud repository, only Rust files had a length check. The Foundation change found six Markdown files past 300 lines on that `main`, so its review named the class a decision for the user. The third review round of the cloud builds change asked for the same check for Markdown and TypeScript files.
  - On 2026-10-20 the user chose the fragment check of the old cloud repository without its 250-line warning for protocol docs, as `plans/follow-ups/markdown-check-lacks-pr-39-rules.md` records. The changed-file length audit later failed each changed protocol doc over 250 lines, a stricter rule.
  - On 2026-11-20, #350 (`5cba4dc4b`) moved the cloud into this repository. Its gate already had the changed-file length audit for TypeScript, JavaScript, and protocol Markdown, so that part of the request is in force. `AGENTS.md` names the audit and its two caps.
  - The audit takes its limits from `scripts/verification/ratchets/length-policy.mjs:7-8`: 300 lines for code and 250 lines for protocol docs. `allowedLines` at lines 99-103 gives a protocol doc its exact cap from `xtask/protocol-document-caps.json`, which `parseProtocolCapTable` at line 22 reads.
  - The ratchet `protocolCapFindings` in `scripts/verification/ratchets/protocol-caps.mjs:16` lets a cap stay, fall, or go, but never rise. A new document cannot add a cap. `docs/protocol/verification-ratchets.md#protocol-document-caps` gives these rules.
  - On 2026-11-17, 30 tracked Markdown files outside `docs/protocol/` and `plans/`, changelogs aside, passed 250 lines.
  - At commit `cf50a84bd`, 41 such files pass 250 lines, and 30 of them pass 300. Examples: `packages/viewer/src/shell/README.md` with 998 lines, `docs/ops/deploy.md` with 911, `packages/ui/README.md` with 808, `apps/site/README.md` with 415, `packages/app/README.md` with 316, and the architecture doc `docs/architecture/rust-core.md` with 255.
  - Other file types have no length check either. At `cf50a84bd`, 7 tracked CSS files pass 300 lines, such as `docs/mockups/styles/components.css` with 362, and 8 Python files, such as `infra/tests/test_release.py` with 413. Of the 9 YAML files past 300 lines, 5 are golden test outputs under `infra/helm/tests/golden/`, and 4 are workflows under `.github/workflows/`.
  - On 2026-12-09, two guides under `docs/guides/` are current cases, on the branch `calummoore/smaller-json-milestone-10-large-inu5`:
    - `docs/guides/start/upgrade.md` grew on that branch from 359 lines at `986281b08` to 415 lines at `cd4586e6a`. It has 416 lines at the head of the branch.
    - `docs/guides/authoring/storybook.md` has 660 lines. #664 grew it from 68 lines on 2026-12-03. On `origin/main` at `d18f307dc` it has 671 lines.
  - On `origin/main` at `d18f307dc`, the parts change, #789, took three more guides past 300 lines: `docs/guides/authoring/config.md` from 247 to 351 lines, `docs/guides/authoring/styles.md` from 274 to 311, and `docs/guides/authoring/vite.md` from 271 to 308.
- **Problem:** Docs outside `docs/protocol/` grow past their targets, and nothing reports it until a review reads them. The count of such files past 250 lines rose from 30 to 41 between 2026-11-17 and 2026-12-02.
- **Impact if no action:** Long READMEs and runbooks keep growing, and reviews spend rounds on splits.
- **Root question:** How does a change learn that it pushed a file past its length target, when no length audit reads that file?
- **Options:**
  - **A.** Change nothing, and let reviews keep finding long docs. Effort: Small.
  - **B.** Extend the changed-file length audit to changed Markdown outside `docs/protocol/`. Architecture docs get the 250-line target of protocol docs. READMEs, runbooks, and guides get the 300-line split limit of the always-on rules, and `AGENTS.md` states it. An exact-cap table, like `xtask/protocol-document-caps.json`, holds each file that passes its limit today and can only shrink, under the ratchet rules of `protocol-caps.mjs`. It is a new gate rule. Effort: Medium.
  - **C.** Do B, and extend the audit to the other changed text files that no length check reads. Examples are CSS, Python and YAML files. They get the 300-line split limit. Generated files and golden test outputs stay out by path, as `isGeneratedSource` at `length-policy.mjs:11-19` does for one generated file. The exact-cap table also holds the CSS, Python and workflow files that pass 300 lines today. `plans/follow-ups/mockup-components-stylesheet-passes-300-lines.md` counts on this item for a CSS check. It is a new gate rule. Effort: Medium.
- **Left out:** A check of every file on each run with no caps. Many files already pass their targets, so it would fail at once.
- **Wider fix:** C. It reports each file type that the split limit covers, so no type of file can grow past its target unseen.
- **Previous examples:**
  - Markdown: `plans/follow-ups/mockups-readme-passes-300-lines.md`, `plans/follow-ups/operator-docs-pass-300-lines.md`, `plans/follow-ups/shell-readme-length.md`, `plans/follow-ups/site-readme-passes-300-lines.md`, `plans/follow-ups/viewer-readme-passes-300-lines.md`, `plans/follow-ups/model-readme-passes-300-lines.md`, and `plans/follow-ups/sidecar-readme-split.md`. Guides: `plans/follow-ups/upgrade-guide-passes-300-lines.md` and `plans/follow-ups/storybook-guide-passes-300-lines.md`.
  - CSS: `plans/follow-ups/mockup-components-stylesheet-passes-300-lines.md`.
  - The deleted item [`plans/follow-ups/app-readme-passes-300-lines.md`](https://github.com/mokly-ai/mokly/blob/4eb342907e52dced1a8ad696ca2096de02227460/plans/follow-ups/app-readme-passes-300-lines.md) was a case too. On 2026-11-20, #407 moved the long topics of `packages/app/README.md` to linked pages beside it. By 2026-11-25 the README passed 300 lines again. At `cf50a84bd` it has 316 lines, and no open item covers it.
- **Related:** The list below gives the links.
  - At the 2026-11-17 check, the three open Markdown items under Previous
    examples were current cases of the class. By the 2026-12-02 check, five
    open Markdown items were current cases. `mockups-readme-passes-300-lines.md`,
    `site-readme-passes-300-lines.md`, `viewer-readme-passes-300-lines.md`,
    `shell-readme-length.md`, `operator-docs-pass-300-lines.md` and
    `model-readme-passes-300-lines.md` name this item as their shared wider
    fix.
  - `plans/follow-ups/operator-docs-pass-300-lines.md` records four long operator docs, `xtask/README.md` and the root `README.md`. Its action is fix after merge: split each of them under the split limit of the always-on rules. Option B here would report such a file in the change that grows it.
  - `plans/follow-ups/mockup-components-stylesheet-passes-300-lines.md`: a shared wider fix. Its option C counts on this item for a length check of changed CSS files. Option C here holds that check, and B does not.
  - `plans/follow-ups/markdown-check-lacks-pr-39-rules.md`: the same kind of rule. It records the user choice of 2026-10-20 that dropped a 250-line warning for protocol docs.
  - `plans/follow-ups/active-plans-pass-300-lines.md` records two active plans past 300 lines. The count of this item leaves out `plans/`, and option B here gives a plan no limit. If B also gives a plan a limit, its check reports a plan that grows past it.
  - [`plans/follow-ups/viewer-stage-mockup-passes-300-lines.md`](https://github.com/mokly-ai/mokly-cloud/blob/164d73db2601d451392a3bfb13b0f918345807b6/plans/follow-ups/viewer-stage-mockup-passes-300-lines.md), a long source file of the old cloud repository. The changed-file length audit now covers that class.
  - [model-readme-passes-300-lines.md](./model-readme-passes-300-lines.md): the same class, for `crates/mokly-model/README.md`, which grew from 333 to 391 lines on one branch. Option B here would report it in the change that grows it.
  - [sidecar-readme-split.md](./sidecar-readme-split.md): the same class, for `packages/mokly/src/sidecar/README.md`, which has 1,508 lines. Its Wider fix leaves a README length cap to the user, and option B here is that cap. Option B here would report the README in the change that grows it.
  - [upgrade-guide-passes-300-lines.md](./upgrade-guide-passes-300-lines.md) and [storybook-guide-passes-300-lines.md](./storybook-guide-passes-300-lines.md): current cases of the class of this item, for two guides. Option B here is the blocked wider fix C of both items, and it would report each guide in the change that grows it. Each item splits its own guide, so neither waits for this item.
  - `plans/follow-ups/protocol-pages-pass-caps-through-long-lines.md`: the same code. Its option A makes the audit count wrapped lines in `lengthFinding`, and option B here widens the files that `scripts/verification/source-file-length.mjs` selects.
- **Recommendation:** B. It reports a long doc in the change that grows it, and long docs are the case that reviews keep finding. C best protects the codebase, at the cost of an exclusion list for golden and generated files.
- **Action:** decide after merge, because B adds a new gate rule, and the always-on rules leave each new gate to the user.

Source: [the Milestone 6B review TODO](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/foundation-terraform-from-ci.md?plain=1#L528-L562) and [the cloud builds post-merge notes](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/cloud-builds.md?plain=1#L2245-L2275) of the deleted plans.
