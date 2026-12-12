# A failure survives a changed input

- **Severity:** Low (estimate). **Likelihood:** Common. **Effort:** Large (estimate). **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-10-30, from Milestone 12N of the deleted `plans/mokly-cloud-follow-ups.md`, on the branch `calummoore/plans-skill-update`.
- **Location:** `failureAfterInput` in `packages/app/src/settings/write.ts:135-140`, the `sendable` argument of `useWrite` at `:172-174`, and the effect that applies it at `:225-227`. The rename write of `packages/app/src/settings/panes/account-pane.tsx:162-165`. `packages/app/src/_tests_/settings/undoable-writes.ts` and the test at `packages/app/src/_tests_/settings/writes.spec.ts:80-117`.
- **Reason:** The legacy backlog recorded it on 2026-09-18 for a later UI change, and its wider fix is Large.
- **Checked:** 2026-10-31, at commit `f568853e`. The bug is still open. `failureAfterInput` still keeps a failure while `sendable` stays true, so a changed valid input keeps the old failure.
- **Category:** Product bug.

- **Terms:**
  - **Undo property:** A failure belongs to the attempt that made it, so undoing the input of that attempt takes the failure with it.
- **Background:** `failureAfterInput(error, sendable)` keeps a failure while `sendable` is true. It runs on every change of `sendable`. The test "an undone input takes its failure with it" uses only rows whose undo makes the input unsendable. A row empties a field, puts back the saved value, types a name that does not match, chooses the old role again, or closes a confirmation. No row changes a refused input to another value that can be sent. Four forms carry local workarounds. The CLI form clears its refusal when the repository or the slug changes. The repository step, Create workspace and the slug editor of the settings panes clear it only when the slug changes. Without a slug that the reader edited, another repository or config path gives a new suggested slug, at `packages/app/src/data/use-slug-suggestion.ts:95-103`, and that clears the refusal.
  On 2026-12-09 Cal chose to disable **Create project** while the repository step reads config paths. See `docs/protocol/cloud/product-accounts-and-roles.md:93-94`. The gate is in `disabled` at `packages/app/src/screens/account/choose-repository-screen.tsx:282-286`, because changing `sendable` can drop a shown refusal. Keep the read gate out of B's input key.
- **Problem:** A reader who changes a refused input to a different non-empty value still sees the old refusal. For example, in the Account pane, a reader who changes a refused name to another non-empty name keeps it. On the repository step, another repository or config path keeps it when the reader edited the slug, because only a changed slug or a short unsendable state clears it there.
- **Impact if no action:** The screen shows a refusal for a value that the reader no longer sends. Each new form adds its own workaround.
- **Root question:** How does a failure leave when the input that caused it changes?
- **Options:**
  - **A.** Add the local workaround to each remaining form. Each new form must remember its own workaround, and each workaround lists by hand the inputs that clear a refusal. Effort: Small.
  - **B.** Key `failureAfterInput` on what the attempt was made from, not on the boolean `sendable`. Add a "changed, not emptied" variant to `undoable-writes.ts`, and assert it in `writes.spec.ts`. Then remove the four local workarounds. Effort: Large (estimate).
    - All 44 production calls in 38 files change because `useWrite(done, sendable)` takes no input key today. The source graded B Medium.
    - A key on the whole input clears the failure at the first change of that input. That is close to the left-out option. So B must also say when the failure leaves: at the first change of the sent value, or at the next attempt.
- **Left out:** Clear every failure on any keystroke. The reader then loses the cause while they correct it.
- **Wider fix:** B. One rule in `write.ts` replaces every local workaround.
- **Previous examples:** The local workarounds of the CLI form in `packages/app/src/screens/account/cli-form-screen.tsx`, of the repository step in `packages/app/src/screens/account/repository-project.ts`, of Create workspace in `packages/app/src/screens/account/create-workspace-screen.tsx`, and of the slug editor in `packages/app/src/settings/panes/slug-editor.tsx`.
- **Related:** The list below gives the links.
  - `plans/follow-ups/cli-form-create-project-lacks-undo-row.md` adds a row to the same `undoable-writes.ts` table.
  - The confirmation rows in `packages/app/src/_tests_/settings/undoable-choices.ts` assert the undo rule that this fix changes. The undo test at `writes.spec.ts:80-117` runs them through `writes` at `undoable-writes.ts:252`.
  - `plans/follow-ups/retry-removes-the-refusal.md` decides the other half of the same rule in `write.ts`: what a refused form shows while its retry runs. Its option B decides whether a failure leaves when the input first changes or at the next attempt. Option B for retries keeps a refusal until the retry answers. Both rules must agree. Neither item waits for the other.
  - Save limit's `useWrite` call in `packages/app/src/settings/panes/billing-limit.tsx` keeps the typed limit in its refused form. This fix changes that call too.
  - `plans/follow-ups/mockups-cannot-draw-nothing-to-send.md`: the same `useWrite` call of Save limit, at `billing-limit.tsx:49-52`. Its option F drops `String(typed) !== saved` from `sendable`, so under today's rule an undone amount keeps its refusal, and B here, which keys the failure on the input of the attempt, removes that cost. Neither item waits for the other.
  - `plans/follow-ups/team-read-without-limit-shows-zero.md` changes the props of `OverageLimitForm` in the same `billing-limit.tsx` with its option A. Neither item waits for the other.
  - `plans/follow-ups/pressed-writes-bypass-use-write.md` changes the same `useWrite` calls with its option H. Do both in one branch, or rebase one on the other.
  - `plans/follow-ups/config-path-branch-left-stale-pointers.md`: it corrects the stale pointers and facts of this item that the config path branch left. Read it before you work on this item.
  - `plans/follow-ups/create-project-sends-unseen-found-path.md`: the same read gate of **Create project**. Its option B extends that gate, which must stay out of the new key of B here.
  - `plans/follow-ups/downgrade-leaves-private-create-enabled.md`, the same cause on the setup forms: a plan refusal stays after the reader chooses Public. Its fix adds the visibility and the plan to the local workarounds of both forms. B replaces those workarounds too.
  - `plans/follow-ups/write-done-runs-after-unmount.md`, the same code. Its fix changes `run` of `useWrite`, and B here changes `useWrite` and each of its calls.
- **Recommendation:** B. It fixes the property where it lives.
- **Action:** ask the user, because no requirement says when a failure leaves after its input changes to another valid value, and B adds that rule for every write.

Source: [Milestone 12N](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/mokly-cloud-follow-ups.md?plain=1#L397-L438) of the deleted plan.
