# Billing Plan Gates

This document owns the writes that a workspace's plan gates and what
happens when a Team workspace returns to `free`. The plan catalogue, seat
counting, roles, and copy are in [Billing](./billing.md); the subscription
shape, plan derivation, Checkout, Portal, and configuration are in
[Billing subscriptions](./billing-subscriptions.md).

## Plan-Gated Writes

The plan gates project creation, a visibility change, an upload, a build
request, the start of an agent session, a message of an agent session and
Checkout, and workspace deletion
ends a live subscription. Every
check reads the workspace's current plan, and a plan change never races a
gated write: the write observes the plan either before or after the change.

| Write                                         | On `free`                                                      | On `team`                                 |
| --------------------------------------------- | -------------------------------------------------------------- | ----------------------------------------- |
| Create project                                | `public` by default; `private` is refused with `plan-required` | `private` by default; `public` is allowed |
| Change project visibility to `private`        | Refused with `plan-required`                                   | Allowed                                   |
| Upload a publication to a `private` project   | Refused with 403 `upload-plan-required` before the body        | Allowed                                   |
| `requestBuild` for a `private` project        | Refused with `plan-required`                                   | Allowed                                   |
| Start an agent session on a `private` project | Refused with `plan-required`                                   | Allowed                                   |
| Send a session message on a `private` project | Refused with `plan-required`                                   | Allowed                                   |
| Start Checkout with a live subscription       | Refused with `subscription-active`                             | Same                                      |
| Delete a workspace with a live subscription   | Cancels the subscription at Stripe, then deletes               | Same                                      |

Decision: a private project on Free starts no agent session, as it requests no
build, rather than a session from the Free pool, so that no workspace runs
sessions where it cannot publish. The monthly pools of
[Agent usage](./agent-usage.md) bound the agent work of each plan.

`plan-required` is `failed-precondition` 400 with
`data: {requiredPlan: "team", feature: "private-projects"}`. A refused create
creates nothing. For a visibility change, it is reported inside the visibility
modal through the write-failure composition, immediately above the **Make
private** confirmation. An owner gets **Upgrade**, which starts Checkout from
the pane, and everyone else gets “Ask an owner to upgrade to Team.”
On Free, choosing Private on the repository step or the CLI form shows the
“Private at setup on free” copy of [Billing](./billing.md#copy) under the
choice, before any write. An owner gets **Upgrade**, and everyone else gets
“Ask an owner to upgrade to Team.” Each form keeps **Create project** disabled
while the plan that it read is Free and Private is chosen. The API still
refuses a private create on Free with `plan-required`, also one that a form
sends after the plan changed while the form was open. After that refusal the
form reads the workspace again and keeps its answers. Once it reads Free, it
shows the same line, action and disabled **Create project** as before a write,
in place of the refusal. Choosing Public also removes the refusal. Decision:
the form reads the workspace again only after a refusal, because a read before
each create costs a request, and the plan can still change after it.
Each **Upgrade** starts Checkout in one press, as
[Billing](./billing.md#upgrade) defines.
Invitations, grants and project counts are not limited on either plan.
Publication retention does not depend on the plan.

A live subscription is one whose status is `trialing`, `active` or
`past_due`; one with a scheduled end stays live until Stripe ends it.
`subscription-active` is `failed-precondition` 400 with no data and is returned
only by Checkout.

When an owner deletes a workspace with a live subscription, Mokly stops new
overage. Stripe cancels the subscription immediately and creates a
final invoice with no credit for the remaining days. The invoice includes the
seat changes of the period that no earlier invoice billed, and the period's
overage that Stripe holds. Mokly absorbs the reports still unsent. The
remaining days carry no refund. Decision: the final invoice collects the
pending seat changes, rather than a deletion of them before the cancel, so
that one rule bills all that Stripe holds for the period, with no new Stripe
right. Refusing the deletion until a Portal cancellation ends was rejected,
because the Portal cancels at period end and would hold the owner for up to a
billing period.

A subscription that Stripe already canceled counts as done. A failed provider
call or an overage attempt still in progress returns `unavailable`. The
workspace stays available for a deletion retry, with overage closed.
Unconfigured billing returns `operation-unavailable`. A subscription that
becomes live after cancellation and before deletion commits also returns
`unavailable`. The Stripe customer record stays in place. The
worker contract (`docs/protocol/cloud/billing-workers.md#webhooks`) defines how later deliveries
settle.

## Downgrade

When a Team workspace returns to `free`, nothing is deleted or made public:
private projects stay private and their existing publications stay readable to
the people who could read them. New uploads to a private project are refused
with `upload-plan-required`, which the CLI reports through its existing 403
category. The project's viewer stage and the Workspace pane name the
situation, give an owner **Upgrade** and everyone else one sentence to ask an
owner. Public projects are unaffected. The workspace keeps its Team
agent pool until the scheduled end of its subscription, and then the Free
pool applies, as [Agent usage](./agent-usage.md#pools) defines.

Related: [Billing](./billing.md),
[Billing subscriptions](./billing-subscriptions.md),
Billing workers (`docs/protocol/cloud/billing-workers.md`),
Publication ingest (`docs/protocol/cloud/publication-ingest.md`),
[Settings dialog](./settings-dialog.md), [Viewer chrome](./viewer-chrome.md).
