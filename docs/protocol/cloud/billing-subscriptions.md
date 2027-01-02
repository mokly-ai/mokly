# Billing Subscriptions

This document owns how the plan derives from the subscription, the trial, the
Checkout and Portal flows, and what the billing configuration changes for a
reader. The Stripe subscription shape, the provider requests and the
configuration settings are in Billing subscriptions: server
(`docs/protocol/cloud/billing-subscriptions-server.md`). The plan catalogue, seat counting, roles, and copy are in
[Billing](./billing.md); the writes a plan gates are in
[Billing plan gates](./billing-plan-gates.md); webhook processing, seat
reconciliation and overage reports are in Billing workers (`docs/protocol/cloud/billing-workers.md`).

## Plan Derivation

The plan derives only from the subscription status Stripe reports; the
architecture doc (`docs/architecture/cloud-data-flows.md#billing`) names the worker that applies
it:

| Subscription status                                                | Plan   |
| ------------------------------------------------------------------ | ------ |
| `trialing`, `active`, `past_due`                                   | `team` |
| `canceled`, `unpaid`, `incomplete`, `incomplete_expired`, `paused` | `free` |

`past_due` keeps
Team and shows the payment-failed state, whose one action opens the Portal.
A subscription with a scheduled end shows the date Team ends. Stripe names that
end in `cancel_at`, or sets `cancel_at_period_end` for the end of the period. A
cancellation in the Customer Portal can use either one. Stripe's own emails
carry receipts, trial-ending and failed-payment notices; the cloud sends no
billing mail.

### Trial

Checkout for a workspace that has never trialed starts the trial in the
catalogue with the payment method collected up front. Binding the subscription
that the session produced consumes the trial even when a delayed delivery
first observes it as `active`; an abandoned session does not. When the trial
ends Stripe charges the payment method; a failure follows the `past_due` rules
above.

## Checkout And Portal

`POST /v1/workspaces/{workspaceId}/billing/checkout` (owner) opens a Stripe
Checkout session for the workspace, with the trial when eligible. It
returns the session URL; a later press reuses that exact request and URL until
its one-hour provider expiry, so two payable sessions never overlap. `POST
/v1/workspaces/{workspaceId}/billing/portal` (owner) creates a Customer
Portal session and returns its URL.

The cloud never handles card data. Stripe-hosted Checkout collects the payment
method, and the Stripe-hosted Customer Portal holds payment methods, invoices,
receipts and cancellation. The app renders no payment form and lists no
invoices.

Return URLs are composed by the API from the app origin; the client never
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
subscription facts (status, trial end, the items' current period end, and
`endsAt`, the time when the subscription ends, null while no end is scheduled),
the current `agentPool`, whether the caller can manage billing, and
`checkoutAvailable`. Every value
comes from the database or the verified catalogue; the pane computes the
monthly total from the returned counts and amounts. The `agentPool` carries
`overageUnavailable`, the cause that
[Spent pools](./agent-usage.md#spent-pools) names, and leaves the field out
while its period accepts overage. The app reads a pool without the field as a
pool with no cause, also from an API of the earlier release, which lacks the
field. It reads a cause that it does not know in the same way. Decision: the
field is left out rather than sent as null, because a field that is always
present stays required, and the app must read the earlier API's pool.
`overageSpentCents` is rounded up to whole cents. So the `agentPool` also
carries `overageLimitReached`, which is true once the exact overage is at or
above an overage limit above zero. The reply leaves the field out until then,
and the app reads a pool without it as a pool below its limit. Decision: the
API says that the limit is reached, rather than the app comparing the two
amounts, because the rounded amount reaches the limit while less than one cent
of it is left.
`checkoutAvailable` is
true only when both seat prices are verified and no subscription is live.
Checkout is refused with `operation-unavailable` when seat price verification
is unavailable, and with `subscription-active` when a live subscription makes
Checkout unavailable.
Webhook recovery, Portal access and subscription cancellation remain available.

### Return To The Page

Each time the Billing pane or a plan line's [**Upgrade**](./billing.md#upgrade)
sends the reader to Checkout, the tab makes one Checkout record for that
workspace. A record that the pane makes holds the page that this visit of the
pane was opened over, in the same form as the
[opening record](./settings-dialog.md#history-and-entry-points). On a compact
surface, that is the page that the full-screen Billing route replaced. The
record holds no page when this visit was not opened over a page, such as a
visit from the compact settings index. A record that **Upgrade** makes holds
the page where the owner pressed it, in the same form, with that page's title.

A record is the signed-in account's, and it serves only that
[owner](./web-api-client.md#session-and-requests). A later Checkout record of
the account replaces an earlier one. A landing never makes a Checkout record.
A record lapses one hour after the tab makes it, which is the life of a stored
Checkout request.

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

A landing is for one workspace. While the plan is confirmed, the landing goes
along with the open settings to another page of that workspace, such as the
install step once the last GitHub account is removed. It never goes to a page
of another workspace. A reader who cannot open the landing's workspace reaches
the page that the URL grammar gives them without the landing.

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

## Agent Overage Limit

`PUT /v1/workspaces/{workspaceId}/billing/agent-overage-limit` lets an owner
save the workspace's limit in whole US dollars and returns its current
`AgentPool`. The `limitUsd` value accepts integers from 0 to 2147483647.
An invalid value returns `validation-failed`. An admin can read the limit
with the Team pool. The Free pool ignores the saved limit. See
[Agent usage](./agent-usage.md#overage-limit). The saved limit applies only
while the period accepts overage. An owner can save it also while the period
accepts none, and the pool that the write returns then names the cause, as
[Spent pools](./agent-usage.md#spent-pools) says.

## Webhooks

`POST /v1/billing/webhooks` is session-independent and has no CSRF or Origin
requirement. The router requires exactly one `Stripe-Signature` header and
reads at most 2 MiB; a missing or repeated header returns `validation-failed`,
as the GitHub route treats its headers. The header is `t=<unix seconds>`
followed by one or more `v1=<64 hex>` signatures, comma separated; other
schemes such as `v0` are ignored. A delivery is accepted only when `t` is
within five minutes of now and one `v1` signature verifies over the body. A
header with no `t` or no `v1`, a
non-numeric or stale `t`, a `v1` that is not 64 hex characters, or no matching
`v1` returns `webhook-signature-invalid`. A refused delivery has no effect.
`webhook-signature-invalid` is 401 and `validation-failed` is 400, as the
[REST reason catalogue](./rest-api.md#reason-catalogue) says.

Billing workers (`docs/protocol/cloud/billing-workers.md#webhooks`) defines
the durable effect of each event.

## Configuration

When billing is not configured, the five billing operations return
`operation-unavailable`, and the free plan's rules still apply except for
workspaces that a preview starts on Team. Those workspaces use Team
entitlements without a subscription.

The app learns it from `billing` of the
[configuration answer](./rest-api-surface.md#configuration-answer). The Billing
pane then opens with “Billing opens soon” and sends no billing read, also for a
workspace that a preview starts on Team. Each **Upgrade** of a plan line is
disabled under the same line before any press. Until that answer comes, and
when its read fails, the refusal of a billing operation says it. In the desktop
app, each focus of the window reads billing again.

Related: [Billing](./billing.md), [Billing plan gates](./billing-plan-gates.md),
Billing workers (`docs/protocol/cloud/billing-workers.md`), Stripe billing catalogue (`docs/protocol/cloud/billing-catalogue.md`),
[REST API](./rest-api.md), [Settings dialog](./settings-dialog.md),
Persistence (`docs/protocol/cloud/persistence-boundaries.md`).
