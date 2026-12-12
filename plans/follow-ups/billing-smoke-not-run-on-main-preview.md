# Main-preview billing smoke has no recorded result

- **Severity:** Medium (estimate). **Effort:** Small (estimate). **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-10-30, from the post-merge tasks of the deleted `plans/billing.md` and `plans/stripe-catalogue-sync.md`, on the branch `calummoore/plans-skill-update`. On 2026-10-31 the validity audit merged the duplicate item `stripe-archive-dry-run-not-run.md` into it. On 2026-11-01 the merge of `main` into `calummoore/maseru` merged the duplicate items `billing-walkthrough-not-run.md` and `catalogue-archive-dry-run-not-run.md` into it.
- **Location:** `docs/ops/billing-smoke.md`, `docs/ops/deploy.md`, `crates/mkc-billing-stripe/src/bin/stripe-catalogue/stripe_catalogue/archive.rs` and `docs/protocol/cloud/billing-catalogue-operations.md`.
- **Reason:** The smoke needs the deployed `main-preview` with billing on and the Stripe test mode, not a branch checkout.
- **Checked:** 2026-10-31, at commit `f568853e`. The audit could not verify whether the smoke ran. The repository holds no dated result of a complete live walk, and the audit read no Stripe state.

- **Terms:**
  - **Billing smoke:** The end-to-end procedure in `docs/ops/billing-smoke.md`: price verification, Checkout, webhooks, seats, the Portal and plan gates.
  - **Catalogue sync:** `cargo xtask stripe-catalogue sync`, which creates and checks the Stripe products and prices that the plans sell.
  - **Archive command:** `cargo xtask stripe-catalogue archive`, the optional manual command that archives superseded prices after a rollout.
  - **Agent overage item:** the Stripe subscription item on the agent overage price, with no quantity, that bills the overage of a Team workspace. Other items call it the metered line.
  - **Release value:** a Helm chart value that turns a behaviour of a release on or off with a values change and a deploy. Here it is `api.billingOverageWrites`, `false` at `infra/helm/mokly-cloud/values.yaml:79`, which renders `MKC_BILLING_OVERAGE_WRITES`.
- **Background:**
  - On 2026-10-30 the operator added the `main-preview` test-mode secrets and catalogue key and enabled billing there.
  - On 2026-10-30 one deploy created the test catalogue, and the next deploy reported every object `validated`.
  - The Billing Activation section of `docs/ops/deploy.md` records the `main-preview` Stripe objects, the deploy runs and the webhook checks of 2026-10-30. It says that the walkthrough has not run.
  - The user chose on 2026-10-30 to enable production billing before this smoke.
  - The user decided on 2026-09-27 to remove the automatic archive jobs. `archive` stays an optional manual command with a 24-hour hold. No deployment job runs it.
  - The first step of the smoke shows that the API verifies both prices. The plans sell one price for each of the two seat kinds.
  - The catalogue step of the smoke runs `archive` without `--apply`. This dry run must report one `current` line per seat and nothing else.
  - The catalogue validation and the deployment smoke do not prove Checkout, the Portal, seats, payments or the failure paths.
  - The repository records no complete live walk. An absent record does not prove that nobody ran it.
  - Cal's answer of 2026-12-11: the release value `api.billingOverageWrites` keeps the Agent overage item off in the first deploy of the merge of the agents work in both stable environments. A values pull request turns it on after both Deploy jobs of that merge pass. For `main-preview`, that pull request sets `api.billingOverageWrites: true` in `infra/helm/mokly-cloud/environments/main-preview.yaml`. Until then, Checkout and the seat worker add no Agent overage item. So the walkthrough checks of that item, in steps 1 and 2, and step 8, which bills a meter event on it, need the value on in `main-preview`. The task needs it on in `main-preview` only.
- **Task:**
  1. Run `docs/ops/billing-smoke.md` end to end on `main-preview`, with the failure and cancellation paths. Or collect the dated result of an earlier complete run.
  2. In the catalogue step, run `cargo xtask stripe-catalogue archive --environment main-preview` without `--apply`. Confirm that it lists both current prices and nothing to archive.
  3. Record the date, the workspace and Stripe object identifiers, and the result of each step in the Billing Activation section of `docs/ops/deploy.md`. Replace its sentence that says the walkthrough has not run.
- **Impact if no action:** A billing defect that only real Stripe shows can reach production customers first. The first real use of `archive` happens without a proof that it keeps the current prices.
- **Needs:** The `main-preview` environment with billing on, Stripe test-mode access, a test card, and a restricted test-mode catalogue key. Only the deploy identity can read the stored key version, so create a temporary key with the same permissions and delete it after the dry run. Do not use `--apply` for the archive proof. The paired Stripe CLI (`stripe ... -p mokly`) can do the Stripe-side steps of the smoke, such as ending a trial early or attaching a failing card. Step 6 also needs the `main-preview` API logs. The checks of the Agent overage item need the release value `api.billingOverageWrites` on in `main-preview`, through `infra/helm/mokly-cloud/environments/main-preview.yaml`.
- **Done when:** `docs/ops/deploy.md` records a dated complete billing smoke, and its archive dry run lists both current prices and nothing to archive.
- **Related:**
  - `plans/follow-ups/workspace-deletion-drops-unbilled-overage.md`: the same final invoice. Step 8 of `docs/ops/billing-smoke.md` checks the overage line of the final invoice of a deletion, so the run here also answers the overage half of the open Stripe question of that item: whether the deletion cancel, with `invoice_now=true` and `prorate=false`, bills the overage at all. Neither item waits for the other.
  - `plans/follow-ups/metered-line-repair-replays-a-deleted-line.md`: the same repair walk. Task step 1 runs the walkthrough, whose step 2, at `docs/ops/billing-smoke.md:236-238`, deletes the Agent overage item that Checkout made and waits for the seat worker to add a new one. That first repair passes. A rerun of that step on the same subscription within a day meets the replay of that item, so rerun it on a new workspace. Neither item waits for the other.
  - `plans/follow-ups/catalogue-archive-ignores-rollout-time.md`, a weak link: the same archive command. Task step 2 runs it as a dry run on `main-preview`, and a change of the archive decision there changes what that dry run must report. Neither item waits for the other.
  - `plans/follow-ups/provider-writes-outrun-the-rollback-reader.md`, a weak link: the same release value. Its option C replaces the values pull request after both Deploy jobs with a second upgrade in each deploy. Under C, the checks of the Agent overage item here can run after a deploy of `main-preview`, with no values pull request. Neither item waits for the other.

Before the merge, the archive item graded its dry run Low severity and Small effort (estimate).

Source: [the billing post-merge tasks](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/billing.md?plain=1#L1090-L1106) and [the catalogue sync post-merge tasks](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/stripe-catalogue-sync.md?plain=1#L548-L569) of the deleted plans.

- `plans/follow-ups/values-rollout-checks-the-serving-reader.md`, a weak link: the same values pull request. The overage checks of this smoke run after the values pull request of `main-preview`, which first checks the serving release. Neither item waits for the other.
- `plans/follow-ups/saved-checkout-replays-ignore-the-writes-value.md`, a weak link: the same runbook. It edits the overage sentences of `docs/ops/billing-smoke.md` that the price step of this smoke reads. Neither item waits for the other.
