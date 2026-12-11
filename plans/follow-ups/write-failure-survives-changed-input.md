# A failure survives a changed input

- **Severity:** Low (estimate). **Likelihood:** Common. **Effort:** Large (estimate). **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-10-30, from Milestone 12N of the deleted `plans/mokly-cloud-follow-ups.md`, on the branch `calummoore/plans-skill-update`.
- **Location:** `packages/app/src/settings/write.ts:117-122`, `:145` and `:175-177`, `packages/app/src/settings/panes/account-pane.tsx:75-89`, `packages/app/src/_tests_/settings/undoable-writes.ts` and `packages/app/src/_tests_/settings/writes.spec.ts:9-45`.
- **Reason:** The legacy backlog recorded it on 2026-09-18 for a later UI change, and its wider fix is Large.
- **Checked:** 2026-10-31, at commit `f568853e`. The bug is still open. `failureAfterInput` still keeps a failure while `sendable` stays true, so a changed valid input keeps the old failure.
- **Category:** Product bug.

- **Terms:**
  - **Undo property:** A failure belongs to the attempt that made it, so undoing the input of that attempt takes the failure with it.
- **Background:** `failureAfterInput(error, sendable)` keeps a failure while `sendable` is true. It runs on every change of `sendable`. The test "an undone input takes its failure with it" uses only rows that empty an input. Two forms carry local workarounds. The CLI form clears its refusal when the repository or the slug changes. The repository step clears it only when the slug changes.
  On 2026-12-09 Cal chose that **Create project** on the repository step is disabled while the step reads the chosen repository's config paths, as `docs/protocol/cloud/product-accounts-and-roles.md:100-101` states. The branch `calummoore/determining-mock-path-mfid` builds that gate on the same `useWrite` call, at `packages/app/src/screens/account/repository-project.ts:48-54`. Until it lands, the button has only `disabled={refreshing}` in `choose-repository-screen.tsx`. The gate belongs in `disabled`, not in `sendable`, because a `sendable` that turns false drops a shown refusal. Option B here changes that `sendable` rule, so keep the read gate out of the new key.
- **Problem:** A reader who changes a refused input to a different non-empty value still sees the old refusal. For example, in the Account pane, a reader who changes a refused name to another non-empty name keeps the refusal. On the repository step, another repository or config path keeps it too. There, a changed slug or a short unsendable state clears it.
- **Impact if no action:** The screen shows a refusal for a value that the reader no longer sends. Each new form adds its own workaround.
- **Root question:** How does a failure leave when the input that caused it changes?
- **Options:**
  - **A.** Add the local workaround to each remaining form. Effort: Small.
  - **B.** Key `failureAfterInput` on what the attempt was made from, not on the boolean `sendable`. Add a "changed, not emptied" variant to `undoable-writes.ts`, and assert it in `writes.spec.ts`. Then remove the two local workarounds. Effort: Large (estimate).
    - `useWrite(done, sendable)` gets no input today. 37 production calls in 30 files use it, so a required input key changes every call. The source graded B Medium.
    - A key on the whole input clears the failure at the first change of that input. That is close to the left-out option. So B must also say when the failure leaves: at the first change of the sent value, or at the next attempt.
- **Left out:** Clear every failure on any keystroke. The reader then loses the cause while they correct it.
- **Wider fix:** B. One rule in `write.ts` replaces every local workaround.
- **Previous examples:** `packages/app/src/screens/account/cli-form-screen.tsx:96-101` and `packages/app/src/screens/account/repository-project.ts:52-54`, the repository step's workaround.
- **Related:** The list below gives the links.
  - `plans/follow-ups/cli-form-create-project-lacks-undo-row.md` adds a row to the same `undoable-writes.ts` table.
  - The confirmation rows in `packages/app/src/_tests_/settings/undoable-choices.ts` assert the undo rule that this fix changes. The undo test at `writes.spec.ts:80-117` runs them through `writes` at `undoable-writes.ts:252`.
  - `plans/follow-ups/retry-removes-the-refusal.md` decides the other half of the same rule in `write.ts`: what a refused form shows while its retry runs. Neither item waits for the other.
  - Save limit's `useWrite` call in `packages/app/src/settings/panes/billing-limit.tsx` keeps the typed limit in its refused form. This fix changes that call too.
  - `plans/follow-ups/mockups-cannot-draw-nothing-to-send.md`: the same `useWrite` call of Save limit, at `billing-limit.tsx:49-52`. Its option F drops `String(typed) !== saved` from `sendable`, so under today's rule an undone amount keeps its refusal, and B here, which keys the failure on the input of the attempt, removes that cost. Neither item waits for the other.
  - `plans/follow-ups/team-read-without-limit-shows-zero.md` changes the props of `OverageLimitForm` in the same `billing-limit.tsx` with its option A. Neither item waits for the other.
  - `plans/follow-ups/pressed-writes-bypass-use-write.md` changes the same `useWrite` calls with its option H. Do both in one branch, or rebase one on the other.
  - `plans/follow-ups/config-path-branch-left-stale-pointers.md`: it corrects the stale pointers and facts of this item that the config path branch left. Read it before you work on this item.
  - `plans/follow-ups/create-project-sends-unseen-found-path.md`: the same read gate of **Create project**. Its option B extends that gate, which must stay out of the new key of B here.
- **Recommendation:** B. It fixes the property where it lives.
- **Action:** ask the user, because condition 3 holds: B changes the `useWrite` calls in 30 files, which is Large. No requirement says when a failure leaves after its input changes to another valid value.

Source: [Milestone 12N](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/mokly-cloud-follow-ups.md?plain=1#L397-L438) of the deleted plan.
