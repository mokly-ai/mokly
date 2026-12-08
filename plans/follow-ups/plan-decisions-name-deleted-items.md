# Plan decisions name deleted follow-up items

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-08, from the review of branch `calummoore/mokly-connect-217-d-connect-smoke-checks-im9h`, round 1, outside the scope.
- **Location:** `plans/mokly-connect.md:832` (decision 210), `:862` (decision 211), `:1015` (decision 215) and `:1051` (decision 216), and the description of the pull request of `plans/mokly-connect.md` into `main`.
- **Reason:** The stale paths are older than the branch that found them, which fixed only the record of its own decision.
- **Category:** Docs or spec.

- **Terms:**
  - **Decision record:** a section `### N. Title: Letter` under the decisions of a plan. It gives the answer of the user, its date, the options that were not chosen, and the item as it was asked, with a **Location** line.
  - **Permalink:** a GitHub URL of a file at one commit, such as `https://github.com/mokly-ai/mokly/blob/{commit}/{path}`. It stays valid after a later commit deletes the file.
- **Background:**
  - `plans/mokly-connect.md` is the plan of the Mokly Connect work. Its decision records 210, 211, 215 and 216 name the follow-up item that holds the full text of each decision with a code-span path under `plans/follow-ups/`. The full item holds the terms, the option detail, the left-out approaches and the related items that the record omits.
  - Two commits on the plan branch `calummoore/agents-panel-mokly-connect-plan-o4ll` built these decisions and deleted the four items:

    | Decision                                                 | Line | Item path                                                                  | Deleted by              | Commit before the deletion                 |
    | -------------------------------------------------------- | ---- | -------------------------------------------------------------------------- | ----------------------- | ------------------------------------------ |
    | 210, "A host origin can match none or many"              | 832  | `plans/follow-ups/serve-host-origin-names-one-origin.md`                   | `6eea54407`, 2026-12-07 | `b653d205a6a1b65f3fec701583b5ef259cb6d4a4` |
    | 211, "The serve JSON report has no stated line limit"    | 862  | `plans/follow-ups/serve-json-report-line-limit.md`                         | `6eea54407`, 2026-12-07 | `b653d205a6a1b65f3fec701583b5ef259cb6d4a4` |
    | 215, "The link accepts a host origin that Serve refuses" | 1015 | `plans/follow-ups/connect-link-accepts-host-origins-that-serve-refuses.md` | `16ca2a292`, 2026-12-08 | `4eb42353836a76cf835dde8ea327a954e62a422d` |
    | 216, "A `;` or `,` host splits the framing policy"       | 1051 | `plans/follow-ups/serve-host-origin-can-split-the-framing-policy.md`       | `16ca2a292`, 2026-12-08 | `4eb42353836a76cf835dde8ea327a954e62a422d` |

  - `git cat-file -e {commit}:{path}` confirms each item at its commit before the deletion.
  - The `git-commit` skill treats the decision section of an active plan as live content: only completed milestones and checked TODOs are history. It says to update each stale reference in live content in the same change.
  - The record of decision 217 in the same plan named its deleted item `plans/follow-ups/pr-preview-runs-main-chart.md` in the same way. The branch that found this item replaced that path with a permalink and kept the path as the link text.
  - `tests/markdown_links.test.ts` checks local links only. It does not check a path in a code span, so the gate does not show the four stale paths.
- **Problem:** The four paths name files that do not exist at the head of the plan branch, so a reader of decisions 210, 211, 215 and 216 cannot open the full item.
- **Impact if no action:** A reader who reconsiders one of these decisions does not find its left-out approaches and option detail, and can propose a rejected option again. When the pull request into `main` deletes the plan, its description copies the decision records with the same dead paths.
- **Root question:** How does a reader of decisions 210, 211, 215 and 216 reach the full text of each deleted item?
- **Options:**
  - **A.** Replace each path with a Markdown link to the permalink of the item at the commit before its deletion, from the table above, and keep the path as the link text. Do the same in the decision records of the pull request description when the plan's pull request into `main` deletes the plan. Cost: it fixes only these four records, so the next deletion of an item that a plan names by a code-span path leaves a new stale path, and a permalink needs access to the GitHub repository. Effort: Small.
  - **B.** Copy the missing fields of each item into its decision record and drop the pointer. Cost: the plan grows by about 30 lines for each record. Effort: Small.
  - **C.** Add a rule to the shared `plans` skill: a plan names a follow-up item by a Markdown link. Cost: it changes the shared skills of every repository that uses them, so it needs the user. Effort: Medium.
- **Left out:**
  - Restore the deleted item files: the `plans` skill deletes the file of a closed item.
  - Delete the pointer sentences: the reader then cannot reach the full item.
  - A check of code-span paths under `plans/`: it breaks a requirement that stays, because the `testing` skill gives plans no test except the link check. Also, at commit `f3cae3751` of 2026-12-08, 64 code-span paths under `plans/` named missing follow-up items, in 36 files, and each would need an exemption.
- **Wider fix:** C. A Markdown link to an item fails the link check when a later commit deletes the item, so the deleting commit must turn it into a permalink.
- **Previous examples:** The record of decision 217 in `plans/mokly-connect.md`, fixed on 2026-12-08. The completed Milestone 14 of the same plan already names `serve-host-origin-names-one-origin.md` by permalink, at `plans/mokly-connect.md:2676`. `plans/loading-states-match-content.md:77` names a deleted item by permalink.
- **Recommendation:** A. It fixes the four records now at Small effort, in the form that decision 217 and Milestone 14 already use, while C changes the shared `plans` skill of every repository and so needs the user. C best protects the codebase, and it stays an option of this item for the user.
- **Action:** fix after merge, apply A, because the stale paths are older than the branch that found them.
