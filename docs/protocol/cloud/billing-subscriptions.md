# Billing Subscriptions

Status: On a wide surface, a successful Checkout return still ends after a failed confirmation read or when the bounded wait ends, and closing the dialog does not end it yet. [The delayed Checkout item](../../../plans/follow-ups/delayed-checkout-offers-upgrade-again.md) ends it only at a read that reports Team or at Close.

This document owns the Stripe subscription shape, how the plan derives from
the subscription, the trial, the Checkout and Portal flows, and the billing
configuration. The plan catalogue, seat counting, roles, and copy are in
[Billing](./billing.md); the writes a plan gates are in
[Billing plan gates](./billing-plan-gates.md); webhook processing, seat
reconciliation and overage reports are in [Billing workers](./billing-workers.md).

## Subscription Shape And Plan Derivation

One Stripe customer and at most one Stripe subscription per workspace. The
subscription has at most one item per seat kind and at most one metered item
for [agent overage](./billing-catalogue.md#agent-overage). Checkout and newly
added seat items use that kind's
[catalogue-resolved price](./billing-catalogue.md#runtime-resolution); existing
items can remain on a historical price as
[Price Integrity](./billing-workers.md#price-integrity) defines. Checkout carries
the Editor item at the live Editor count and the Collaborator item only when that
count is positive. While the [metered writes](#configuration) are on and the
shared overage verification is verified, a new Checkout request also carries
the metered item on that price, with no quantity, and
[Seat Reconciliation](./billing-workers.md#seat-reconciliation) adds the same
item to a live subscription that lacks one. Under the pinned API version, the
seat items hold the start and end of their shared billing period. The
workspace uses these dates for its [Team agent pool](./agent-usage.md#pools).

The plan derives only from the subscription status Stripe reports; the
[architecture doc](../../architecture/cloud-data-flows.md#billing) names the worker that applies
it:

| Subscription status                                                | Plan   |
| ------------------------------------------------------------------ | ------ |
| `trialing`, `active`, `past_due`                                   | `team` |
| `canceled`, `unpaid`, `incomplete`, `incomplete_expired`, `paused` | `free` |

A status outside this table is a malformed known event: the delivery is
retained and marked failed and the plan is left unchanged. `past_due` keeps
Team and shows the payment-failed state, whose one action opens the Portal.
`cancel_at_period_end` shows the date Team ends. Stripe's own emails carry
receipts, trial-ending and failed-payment notices; the cloud sends no billing
mail.

### Trial

Checkout for a workspace that has never trialed starts the trial in the
catalogue with the payment method collected up front. Binding the subscription
that the session produced consumes the trial even when a delayed delivery
first observes it as `active`; an abandoned session does not. When the trial
ends Stripe charges the payment method; a failure follows the `past_due` rules
above.

## Checkout And Portal

`POST /v1/workspaces/{workspaceId}/billing/checkout` (owner) creates the
customer when absent, then a Checkout session in `subscription` mode with
flexible billing and the
trial when eligible, automatic tax with billing-address collection saved to
the customer, the line items above, `client_reference_id` and metadata naming
the workspace and the Checkout request, and the composed return URLs. It
returns the session URL; a later press reuses that exact request and URL until
its one-hour provider expiry, so two payable sessions never overlap. `POST
/v1/workspaces/{workspaceId}/billing/portal` (owner) creates a Customer
Portal session and returns its URL.

The cloud never handles card data. Stripe-hosted Checkout collects the payment
method, and the Stripe-hosted Customer Portal holds payment methods, invoices,
receipts and cancellation. The app renders no payment form and lists no
invoices.

Return URLs are composed by the API from `MKC_APP_ORIGIN`; the client never
supplies one:

| Return        | URL                                                                  |
| ------------- | -------------------------------------------------------------------- |
| Checkout done | `<app origin>/{workspaceSlug}/-/settings/billing?checkout=success`   |
| Checkout left | `<app origin>/{workspaceSlug}/-/settings/billing?checkout=cancelled` |
| Portal return | `<app origin>/{workspaceSlug}/-/settings/billing`                    |

A return URL never changes the plan. The success landing shows the confirming
state and re-reads billing until the webhook has landed or a bounded wait of
thirty seconds ends with one retry. After a read that reports Team, switching
panes or closing settings uses the reconciled plan without a page reload. The
cancelled landing is the pane as it was. A return URL names only the Billing
pane, so the landing brings the reader back to the page where Checkout
started, as [Return to the page](#return-to-the-page) defines.

The desktop app's window opens Checkout in the system browser, so the return
lands there, not in the window. The window's first focus after it opened
Checkout re-reads billing every two seconds until a read reports Team or the
same thirty seconds pass. It shows no confirming state, and a failed read ends
the wait with the pane's ordinary read. Any other focus re-reads billing once.

Decision: the window waits for the webhook on its next focus, because a reader
who comes back first would read Free and could press **Upgrade to Team** again.
A return from Stripe into the window was rejected, because it needs an API
field, a second `mokly://` address and an operating-system prompt.

`GET /v1/workspaces/{workspaceId}/billing` (owner, admin) returns the
plan, both seat kinds' counts in use with their verified unit amounts, the
subscription facts (status, trial end, the items' current period end, ending),
the current `agentPool`, whether the caller can manage billing, and
`checkoutAvailable`. Every value
comes from the database or the verified catalogue; the pane computes the
monthly total from the returned counts and amounts. `checkoutAvailable` is
true only when both seat prices are verified and no subscription is live.
Checkout is refused with `operation-unavailable` when seat price verification
is unavailable, and with `subscription-active` when a live subscription makes
Checkout unavailable. Seat writes use the same verified price identities;
failed seat price verification starts neither Checkout nor the seat worker.
Failed overage verification stops neither of them.
An unanswered overage read leaves overage unavailable while the background
check retries. A field mismatch leaves it unavailable until restart. When the
shared check passes, the report worker uses its one verified price and meter,
and so do Checkout and the seat worker while the metered writes are on.
Webhook recovery, Portal access and subscription cancellation remain available.

## Agent Overage Limit

`PUT /v1/workspaces/{workspaceId}/billing/agent-overage-limit` lets an owner
save the workspace's limit in whole US dollars and returns its current
`AgentPool`. The `limitUsd` value accepts integers from 0 to 2147483647.
An invalid value returns `validation-failed`. An admin can read the limit
with the Team pool. The Free pool ignores the saved limit. See
[Agent usage](./agent-usage.md#overage-limit).

Webhook processing, seat reconciliation and overage reports are defined in
[Billing workers](./billing-workers.md); startup price verification is defined
in the [Stripe billing catalogue](./billing-catalogue.md#runtime-resolution)
and its [Agent Overage](./billing-catalogue.md#agent-overage) section.

### Return To The Page

Each time the Billing pane or a setup form's **Upgrade** sends the reader to
Checkout, the tab makes one Checkout record for that workspace. A record that
the pane makes holds the page that this visit of the pane was opened over, in
the same form as the
[opening record](./settings-dialog.md#history-and-entry-points). On a compact
surface, that is the page that the full-screen Billing route replaced. The
record holds no page when this visit was not opened over a page, such as a
visit from the compact settings index. A record that **Upgrade** makes holds
the setup form, with the form's title.

A later Checkout record replaces an earlier one. A landing never makes a
Checkout record. A record lapses one hour after the tab makes it, which is
the life of a stored Checkout request.

A Checkout landing, success or cancelled, for the workspace of a live Checkout
record uses the record's page. The landing keeps the record until the return
ends, so a reload or a change of width during the confirmation keeps the page.

- On a wide surface, the landing redirects to the recorded page with the
  recorded dialog keys, the pane open and the landing's query, in place of the
  project's viewer or the workspace's destination. The pane confirms the plan
  of the workspace whose Checkout ended, over that page. The return ends when
  the pane removes the landing from the address, once a read reports Team or
  at once for a cancelled landing, or when the reader closes the dialog.
- On a compact surface, the full-screen pane confirms the plan. Once a read
  reports Team, or at once for a cancelled landing, the app replaces the
  landing's address with the recorded page, without adding a history entry.
  The return ends there.

A landing without a live Checkout record that holds a page, such as one in the
browser where the desktop app opened Checkout, follows the
[URL grammar](./settings-dialog.md#url-grammar) of the settings routes.

Decision: the tab, not the API, remembers the page, so the client supplies no
return URL. A return path sent with the Checkout request was rejected, because
a press that reuses a stored Checkout request keeps the first press's URLs.

Decision: each Checkout makes its own record, which its landing keeps until
the return ends. A landing that takes the opening record and removes it was
rejected, because a Checkout from the settings index could then return to an
older page, and a reload or a change of width during the confirmation lost
the page.

## Configuration

| Setting                                 | Meaning                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------ |
| `MKC_BILLING`                           | `stripe` enables billing; unset disables every billing operation               |
| `MKC_STRIPE_SECRET_KEY`                 | Restricted or secret key for the account's test or live mode                   |
| `MKC_STRIPE_WEBHOOK_SECRET`             | Signing secret of the registered webhook endpoint                              |
| `MKC_STRIPE_API_ORIGIN`                 | Defaults to `https://api.stripe.com`; loopback only under development          |
| `MKC_STRIPE_FINALIZATION_GRACE_SECONDS` | Stripe subscription invoice finalization grace in seconds. Defaults to `3600`. |
| `MKC_BILLING_OVERAGE_WRITES`            | `true` turns the metered writes on; absent or `false` keeps them off           |

The metered writes are Checkout's metered item and the seat pass's add of
that item. A new Checkout request carries the metered item only while the
writes are on and the shared overage verification is verified. A saved
Checkout request keeps its metered item each time Checkout reuses it, also
after the writes go off or the verification fails, because Stripe refuses a
changed request under the same key. The rules at the end of this section say
when a press reuses a saved request and when that request ends. While the writes are off, the seat pass adds or moves no
metered item, but the startup overage check, the report worker, webhook
reconciliation, workspace deletion and the overage room of each pool use the
shared verification as usual. So a paid Team subscription with a confirmed
metered item keeps its overage room and keeps billing overage while the writes
are off.
Any other value of the setting fails startup. Decision:
a values change turns the writes on only after a deploy of a release that
reads metered items has passed in both stable environments, because Stripe
keeps a metered item after a rollback and an older API cannot read one. A
compatibility API that reads metered items before any release writes them was
rejected, because it needs a separate release first.

When `MKC_BILLING` is unset the five billing operations return
`operation-unavailable`, the Billing pane says billing opens soon where it
says the same for GitHub, and the free plan's rules still apply except for
workspaces created by the preview account with `MKC_PREVIEW_SIGN_IN_PLAN=team`.
Those workspaces use Team entitlements without a subscription; the Billing
pane still reads “Billing opens soon”. When it is `stripe`, the secret key and
webhook secret are required, while prices
[resolve by lookup key](./billing-catalogue.md#runtime-resolution).
Validation fails before startup otherwise; secrets never appear in configuration
errors. PR preview environments run unconfigured. Every Stripe request sends the pinned
`Stripe-Version` from the catalogue, a bearer key, and on every write an
`Idempotency-Key`, except subscription-item `DELETE`, for which Stripe ignores
that header. The customer key derives from the workspace and the cancellation
key from the subscription, so a retried create or cancel replays one result. A
Checkout key derives from the identity of its Checkout request. The exact
stored request is replayed after an outcome-unknown response, provider success
that could not be recorded, or another press. A definite refusal (an HTTP 400,
401, 403, 404, 422 or 429 response) removes only that same uncompleted request
so a later press can reserve a new one. Permission denial does not change any
API HTTP response.

A stored provider session is returned without another provider call. It is
replaced only after the exact `expires_at` instant or when its resulting
subscription binds. Portal session keys are unique per request.

Related: [Billing](./billing.md), [Billing plan gates](./billing-plan-gates.md),
[Billing workers](./billing-workers.md), [Stripe billing catalogue](./billing-catalogue.md),
[REST API](./rest-api.md), [Settings dialog](./settings-dialog.md),
[Persistence](./persistence-boundaries.md).
