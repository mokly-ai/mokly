# Prettier does not wrap Markdown prose

- **Severity:** Low (estimate). **Effort:** Small. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-10-30, from the follow-ups of the Milestone 6B review TODO and the reset fix reviews in the deleted `plans/foundation-terraform-from-ci.md`, on the branch `calummoore/plans-skill-update`.
- **Location:** `.prettierrc.json:1-10`, the root Prettier configuration that `npm run format:check` reads in the Repository suite of `cargo xtask check`.
- **Reason:** The fix changes how the formatter rewrites every Markdown file, and the source names it a decision for the user.
- **Checked:** 2026-11-17, in this repository after the cloud moved in. The decision is still open. The merged `.prettierrc.json` sets neither `proseWrap` nor the print width, so Prettier keeps its defaults: `preserve` and 80. This is a policy proposal, not a format failure.
- **Category:** Repository rule.

- **Terms:**
  - **`proseWrap`:** The Prettier option that decides whether the formatter wraps Markdown prose lines, keeps them, or joins them.
- **Background:** The Repository suite runs `npm run format:check`, which checks the format of the Markdown files of Mokly and the cloud, except the files that `.prettierignore` lists, such as `AGENTS.md` and the changelogs. With the current setting, the formatter keeps the line breaks that the author typed. Three reviews of the Foundation change found prose lines past 80 columns: review 6 finding 1, reset fix review 1 finding 3 and reset fix review 2 finding 1. The third time, the review named the class a decision for the user.
- **Problem:** Authors wrap prose by hand, so each review keeps finding long lines.
- **Impact if no action:** Reviews spend rounds on line breaks, and Markdown files mix wrapped and long lines.
- **Root question:** Who owns the line breaks of Markdown prose?
- **Options:**
  - **A.** Change nothing, and let reviews keep finding long lines. Effort: Small.
  - **B.** Set Prettier `proseWrap` to `always`, so that the formatter owns every prose line break. Reformat every Markdown file in one change: 845 files on 2026-11-17, Mokly's included. Effort: Small.
- **Left out:** A line-length lint for Markdown. It detects the class, while B removes it.
- **Wider fix:** B. The formatter removes the class.
- **Previous examples:** Review 6 finding 1, reset fix review 1 finding 3 and reset fix review 2 finding 1 of the Foundation change.
- **Related:**
  - `plans/follow-ups/playwright-config-comment-unwrapped.md` is the same class in a TypeScript comment, which Prettier does not wrap.
  - `plans/follow-ups/joined-lines-pass-the-protocol-length-cap.md`: options that conflict. Its option C is option B here. On 2026-12-08, 46 protocol pages would pass the 250-line cap of the changed-file length audit after a wrap at 80 columns, so option B here must also split those pages in the same change.
  - Wrapping prose at 80 columns, with each status line kept whole, takes 15 protocol pages past their 250-line cap. B also wraps the status lines, so it takes 19 pages past the cap. `plans/follow-ups/protocol-pages-pass-caps-through-long-lines.md` lists them, so B and that item's options conflict.
- **Recommendation:** B. A formatter rule ends the review rounds for good.
- **Action:** ask the user, because condition 5 holds: the source review named this class a decision for the user.

B reformats many files at once, so land it alone and in a quiet moment, to keep merge conflicts small.

Source: [the Milestone 6B review TODO](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/foundation-terraform-from-ci.md?plain=1#L528-L562) and [the reset fix review](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/foundation-terraform-from-ci.md?plain=1#L564-L613) of the deleted plan.
