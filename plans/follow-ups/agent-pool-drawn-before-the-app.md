# Billing drawings show the agent pool first

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from item 34 of the mockup report of `plans/agents-panel.md`, on the branch `calummoore/adding-agents-panel-plan-brrd`.
- **Location:** `docs/mockups/src/_tests_/app-parity-allowances.ts:138-150`, the seven "Save limit" entries of `allowedAhead`; `docs/mockups/src/screens/product/settings/billing-pool.tsx:1-120`; `docs/mockups/src/screens/product/settings/billing-plans.tsx:130`, `:162` and `:207`; `docs/mockups/src/screens/product/settings/billing-overage.tsx`; `docs/mockups/src/fixtures/agent-usage.ts:10-21` and `:114-129`; `docs/mockups/src/_tests_/owners/billing.ts:9-16`, `:50-61`, `:91-94` and `:101-104`; `docs/mockups/src/_tests_/owners/agent-logins.ts:27-30`; `docs/mockups/src/_tests_/settings-write-cases.ts:137-160`; `packages/app/src/settings/panes/billing-plans.tsx:31`, `:57`, `:95` and `:176`; `packages/app/src/settings/panes/billing-pane.tsx:140` and `:169-170`; `packages/app/src/_tests_/write-failure-places.ts:118-128`.
- **Reason:** The app's Billing pane can show the pool only once the backend keeps the pools and the overage, which Milestone 19, "Usage pools and overage", of `plans/agents-panel.md` adds before Milestone 20, "Usage screens", adds the pool to the pane.

- **Terms:**
  - **Parity suite:** The mockup tests in `docs/mockups/src/_tests_/app-parity.test.ts`, which check that each drawn control label is a quoted string in an app file of the drawing's owner entry.
  - **Owner entry:** The entry of a drawing in `docs/mockups/src/_tests_/owners/*.ts`, which names the files under `packages/app/src` that draw it.
  - **Allowance:** One entry in `docs/mockups/src/_tests_/app-parity-allowances.ts` that lets one known label difference pass until the item that it names removes it.
  - **Agent pool:** What a workspace can spend on agent sessions each month: session minutes on Free, and on Team session minutes, Mokly credits and overage up to an owner's limit.
- **Background:** The app's Billing pane in the settings dialog shows the workspace's plan from `packages/app/src/settings/panes/billing-pane.tsx` and `billing-plans.tsx`, and it shows no agent pool yet. On 2026-12-02 the mockup milestone of the agents panel drew the pool in every Billing drawing that shows a plan, before the app has it, with allowances that the app work removes. The drawings draw an "Agents" section under the plan from `billing-pool.tsx`. On Team it has the rows "Session minutes", "Mokly credits", "Overage" and "Resets", then the "Overage limit" field with Save limit for an owner, or the limit as a fact for every other reader. On Free it has only "Session minutes" and "Resets", and the pane's waits draw the Team section with bars, the field's waiting form and a placeholder of Save limit's width.
- **Problem:** The app's Billing files do not write "Save limit". Seven allowances let the label pass on `product/settings/billing` and on its situations `trial`, `past-due`, `ending`, `portal-opening`, `desktop/team` and `overage`. Six of their owner entries name only `settings/panes/billing-plans.tsx`, and the entry of `product/settings/billing` names `settings/panes/billing-pane.tsx`, `settings/panes/billing-plans.tsx`, `components/resource-state.tsx` and `settings/write.ts`.
- **Impact if no action:** The suite does not report a change of the Save limit label on those seven screens.
- **Root question:** How does the app's Billing pane take the agent pool, so that the seven allowances can go?
- **Options:**
  - **A.** Draw the pool in the app's pane as the drawings draw it, and remove the allowances in the same change. Effort: Medium.
    - Write "Save limit" in `packages/app/src/settings/panes/billing-plans.tsx`, which all seven owner entries name. If the pool goes in a new file, add that file to the `files` of those seven entries only. A listed file that writes no label of a screen fails with "owner writes nothing this screen draws" (`docs/mockups/src/_tests_/app-parity-owners.ts:79-83`).
    - Use the words of `poolCopy` in `docs/mockups/src/fixtures/agent-usage.ts`. Its amounts, in `poolAmounts`, are placeholders, because the pool amounts are not fixed yet. The pane shows the amounts of the billing read.
    - The limit's field takes whole US dollars (`agent-usage.ts:71` and `:123-126`). A Team workspace's limit starts at zero until an owner sets it. The pools reset on the first of each month at midnight UTC, and a trialing workspace gets the Team pool.
    - Save limit writes the owner's limit with the request that Milestone 19 adds. The pane's other writes start in `billing-pane.tsx` with `useWrite`, at `:140` and `:169-170`. Add the write to the Billing places of `write-failure-places.ts:118-128`.
    - The catalogue draws neither a working nor a refused form of Save limit yet. Draw both first, as `settings-write-cases.ts:137-160` gives each other Billing write a drawing while it runs. The rule "Write in progress" of `docs/protocol/cloud/folio-chrome.md:117-130` gives the working form: the pressed control keeps its place, shows its working word with the busy spinner, and a screen reader hears the operation.
    - If the pane stores the saved limit with the resource's `set`, keep an older read from replacing it, as `plans/follow-ups/resource-set-loses-to-older-read.md` says.
    - Draw the waits as `docs/mockups/src/_tests_/settings-waits.test.ts` and `docs/mockups/src/_tests_/settings-session-waits.test.ts` expect: the four rows as bars, the field's waiting form, and a placeholder for Save limit.
    - In the same change, remove the seven allowances and delete this item. The suite fails with "the application caught up; drop the allowlist line" on a stale allowance. It fails with "Save limit: names no follow-up file in plans/follow-ups/" on an allowance whose item is gone.
- **Left out:** Removing the pool from the drawings until the app draws it, because the drawings show the product's intended screens. No other approach exists, because the plan's design puts the pool in the Billing pane, and the suite decides when an allowance goes.
- **Wider fix:** None. The parity suite already reports each drawn label that the app does not write, and its owner rule ties each allowance to an item.
- **Previous examples:** `plans/follow-ups/magic-link-mockups-miss-write-states.md`, whose allowances in the same file cover labels that the app does not write.
- **Related:**
  - `plans/follow-ups/agent-control-drawn-before-the-app.md`: the same kind of allowance, for the Agent control in the viewer bar drawings. Both close in the app work of the agents panel.
  - `plans/follow-ups/parity-skips-pane-facts-and-links.md`: the suite compares only Save limit of the pool. The pool's rows and the limit as a fact are pane facts that it skips until that item widens the comparison.
  - `plans/follow-ups/write-failure-places-seed-their-refusals.md`: it rewrites `write-failure-places.ts`, where the Save limit write adds a place.
  - `plans/follow-ups/resource-set-loses-to-older-read.md`: an older read of the pane can replace a limit that `set` stored.
  - `plans/follow-ups/magic-link-mockups-miss-write-states.md`, `plans/follow-ups/share-screen-load-failure-lacks-mockup.md`, `plans/follow-ups/switcher-truncated-list-lacks-mockup.md`, `plans/follow-ups/viewer-unresolved-project-lacks-mockup.md` and `plans/follow-ups/viewer-projects-without-workspaces-lacks-mockup.md`: their allowances share `app-parity-allowances.ts`.
- **Recommendation:** A. The allowances exist only while the app lacks the pool.
- **Action:** fix after merge, apply A, because the pane can show the pool only after the backend keeps the pools.

Checks for the work:

- Run `npm run build`, then `npm run mockups:build` and `npm run mockups:test`, which run the parity suite, the write drawings and the wait tests.
- Run `npm run test --workspace @mokly-cloud/app`: the logic tests, the web build, then the browser tests, with `packages/app/src/_tests_/billing.spec.ts`, `packages/app/src/_tests_/billing-mobile.spec.ts`, `packages/app/src/_tests_/billing.test.ts` and `packages/app/src/_tests_/settings/panes/billing-pane.test.ts`.
