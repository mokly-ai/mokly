# Key Code names have no existence check

- **Severity:** Low (estimate). **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-10-30, from the decision for the user in the Milestone 12 review TODO of the deleted `plans/documentation-skill-alignment.md`, on the branch `calummoore/plans-skill-update`. Updated on 2026-12-02 on the branch `calummoore/element-inspection-answered-follow-ups-b9o4`: **Related** names the items of the link test floors and of the missing Markdown rules.
- **Location:** Every `README.md` with a `### Key Code` section, and `tests/markdown_links.test.ts`, the whole-repository Markdown link test.
- **Reason:** The fix is a new gate check, and a new gate check needs the user's approval.
- **Checked:** 2026-11-17, in this repository after the cloud moved in. The Markdown link test checks paths and anchors, but no check reads the names in a Key Code section. No new gate check is approved.
- **Category:** Repository rule.

- **Terms:**
  - **Key Code section:** The `### Key Code` list of a README that names the files, types and functions of its area.
  - **Gate:** `cargo xtask check`, the complete set of suites that every change must pass: the Mokly suites and the 16 cloud suites.
  - **Markdown link test:** `tests/markdown_links.test.ts`, which the Viewer suite runs once. It checks the local links and anchors of `AGENTS.md`, `docs/`, `plans/`, every `README.md`, and the Markdown files under the AGPL paths (`apps/`, the `mkc-` crates, `packages/tokens/`, `infra/`, and `scripts/cloud/`).
- **Background:** The `documentation` skill makes the README `### Key Code` section the home of code references. PR #51 of the old cloud repository moved the code names of the protocol docs into those sections. Findings 4 and 6 of its review found checks that lost their input in that move. Finding 6 is `plans/follow-ups/protocol-symbol-test-checks-nothing.md`. The Mokly READMEs use the same sections, so the class covers both parts of the repository.
- **Problem:** No check proves that a backticked identifier in a Key Code entry exists in the file that the entry links. A rename or a removal leaves the README wrong.
- **Impact if no action:** The entry points of a README drift from the code. Agents and new readers then open the wrong file or look for a symbol that is gone.
- **Root question:** How do README entry points stay true when the code changes?
- **Options:**
  - **A.** Change nothing. Review catches the drift. Effort: Small.
  - **B.** Add a check that reads each Key Code entry and fails when a backticked identifier is not in its linked file. It can run beside the Markdown link test or as an `xtask` check of the Repository suite. It is a new gate check. The `testing` skill keeps doc prose out of tests but keeps link checks, and B checks references as a link check does. Effort: Medium.
- **Left out:** A check that reads the protocol docs. The `documentation` skill moves code names out of them, so such a check covers less after each alignment.
- **Wider fix:** B. It covers findings 4 and 6 and every later README.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/protocol-symbol-test-checks-nothing.md`, shared wider fix. The check in option B can use `assertLinkCoverage` in [the Markdown link tests](../../tests/markdown_links.test.ts).
  - [deleted-path-references-have-no-report.md](./deleted-path-references-have-no-report.md): the same class, for paths. It asks how a change finds each line that still names a deleted or renamed file. It leaves out a check that each path in a follow-up item exists, and that check comes back if B here is taken. Neither item waits for the other.
  - `plans/follow-ups/markdown-check-lacks-pr-39-rules.md`, the same file: its options B, C, and D add rules to `tests/markdown_links.test.ts`, beside which option B here adds its check.
  - [`plans/follow-ups/active-plans-name-deleted-items.md`](https://github.com/mokly-ai/mokly/blob/f44456779a6728269a41c26433df633c8d2a1d86/plans/follow-ups/active-plans-name-deleted-items.md), which #705 resolved on 2026-12-04, the same file and the same kind of fix. Its option B would have checked each follow-up path in a code span of an active plan. Cal chose its option A on 2026-12-04, which adds no check.
  - `plans/follow-ups/crate-topic-pages-skip-link-check.md`, the same test file: the topic pages beside a crate README hold Key Code lists too, such as `crates/mokly-model/element-maps.md`, and the link test reads none of them. Its options B and C select those pages, which option B here can then read.
- **Recommendation:** B. The Key Code sections are now the only home of code references, so they need the protection that the protocol docs had.
- **Action:** decide after merge, because the recommended option B adds a new gate check, which only the user approves.

Source: [the Milestone 12 review TODO](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/documentation-skill-alignment.md?plain=1#L673-L702) of the deleted plan.
