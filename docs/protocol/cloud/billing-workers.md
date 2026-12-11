# Billing Workers

This document owns Stripe webhook acceptance and reconciliation, seat
reconciliation, overage report delivery, delivery retry, and the way the
workers use verified prices.
[Billing](./billing.md) owns the plan catalogue, seat model, roles, and product
copy; [Billing plan gates](./billing-plan-gates.md) owns the plan-gated writes;
[Billing subscriptions](./billing-subscriptions.md) owns the subscription
shape, Checkout and Portal flows, and configuration; the
[Stripe billing catalogue](./billing-catalogue.md#runtime-resolution) owns
startup price verification.

## Webhooks

`POST /v1/billing/webhooks` is session-independent and has no CSRF or Origin
requirement. The router requires exactly one `Stripe-Signature` header and
reads at most 2 MiB; a missing or repeated header returns `validation-failed`,
as the GitHub route treats its headers. The header is `t=<unix seconds>`
followed by one or more `v1=<64 hex>` signatures, comma separated; other
schemes such as `v0` are ignored. Compute HMAC-SHA256 of `<t>.<raw body>` with
the configured secret and accept the delivery when `t` is within five minutes
of now and any `v1` value equals the result under constant-time comparison.
Stripe signs with two secrets while a rolled secret's predecessor is still
active, so one matching `v1` suffices. A header with no `t` or no `v1`, a
non-numeric or stale `t`, a `v1` that is not 64 hex characters, or no matching
`v1` returns `webhook-signature-invalid`. Verify before decoding or writing
anything.

Commit the original body, the Stripe event ID, the event type and the receive
time before 202. A duplicate event ID with identical bytes returns 202 without
duplicate effects; mismatched reuse returns `validation-failed`. Unknown event
types are stored, acknowledged and marked ignored, and so is a known event
whose customer the cloud does not know, which is how the deliveries that
follow a workspace's deletion settle. Malformed known events are retained
and marked failed.

| Event                           | Durable effect                                                           |
| ------------------------------- | ------------------------------------------------------------------------ |
| `checkout.session.completed`    | Bind the customer and subscription to the workspace named in the session |
| `customer.subscription.created` | Reconcile the subscription, its items and the plan                       |
| `customer.subscription.updated` | Reconcile the subscription, its items, the plan and the ending date      |
| `customer.subscription.deleted` | Reconcile to `canceled`; the plan becomes `free`                         |
| `invoice.paid`                  | Clear the payment-failed fact                                            |
| `invoice.payment_failed`        | Record the payment-failed fact                                           |

Every handler verifies the provider object ID against the ID already bound to
the workspace before writing. Subscription reconciliation checks staleness
before the live-binding conflict guard: an event older than the stored provider
update is completed without changing the binding. When a current event names a
different subscription while the bound subscription is live, the live binding
is retained and the delivery is failed as `conflict`; a non-live binding may be
replaced. A replacement starts with no payment-failure fact or payment ordering
timestamp from the previous provider subscription.

Handlers that retrieve the current subscription expand its items and latest
invoice. Subscription facts reject events older than their provider update
time. Payment facts use an independent provider event time, and an
equal-second invoice event is still applied; its paid or failed value comes
from the canonical latest invoice rather than the event name. Delayed,
out-of-order, or equal-second delivery cannot regress either state.

Retry transient, rate-limited and internal failures up to eight attempts with
delays `5, 10, 20, 40, 80, 160, 320` seconds, honoring a longer provider retry
delay. A provider refusal Stripe will repeat (an HTTP 400, 401, 403, 404 or
422 response) and a conflicting live subscription are retained after one
attempt with their typed failure.

Exhausted deliveries stay inspectable by event ID with a typed failure and are
requeued with `mkc-api requeue-billing-delivery --event <id>`.

## Seat Reconciliation

Once per minute, one bounded pass examines the least recently checked live
subscriptions, so successive passes rotate through the complete live set. The
pass compares each workspace's seat counts with the item quantities Stripe
last reported and adds, updates or removes a kind's item so the subscription
matches.

Before a seat item write, one durable command per workspace and seat kind
records the create, update or delete operation and every provider parameter.
Its key is `seats:{workspace}:{kind}:{command_id}`. At most one worker
executes a command at a time.

A success or outcome-unknown response retains the exact command and makes it
due one hour later until a webhook confirms its requested quantity. Rate limits
retain it until at least the provider's retry time. A changed desired count
waits behind that command; once reconciliation confirms or removes it, the next
pass reserves a fresh command for the newest count. A worker that lost its
claim cannot overwrite its successor's outcome. Create and update are Stripe
`POST` requests and reuse the command key. Stripe ignores idempotency keys on
`DELETE`, so deletion sends none; a missing item on a repeated deletion means
the requested state is already complete. Proration follows the subscription's
Stripe default. The seat worker never changes the workspace's plan.

A create command Stripe refuses as invalid (an HTTP 400 or 422 response) is
deleted, so the next pass can reserve a fresh command with the current
verified price. Every other failure keeps the retry behavior above.

When a live subscription's saved period has no start, the pass reads its
licensed items from Stripe to fill the dates. The webhook and seat pass confirm
the end of an existing Stripe pool when the period start matches. The pool
keeps its reported cents when the end changes.

While the [metered writes](./billing-subscriptions.md#configuration) are on and
the shared overage verification is verified, the pass reads a live
subscription from Stripe when its saved metered item is missing, unconfirmed,
or on a different price or meter. If the item is absent, the pass adds the
[overage](./billing-catalogue.md#agent-overage) item with the verified price
and no quantity. It uses the key `agent-overage-item:{subscription}:{price}`
and reads the subscription again to confirm the item. While the metered writes
are off, the pass neither adds nor moves a metered item.

An incompatible item moves to the verified price with
`proration_behavior=create_prorations`. A flexible subscription moves on the
current pass. A classic subscription waits for a Stripe read that shows its
next period has started. Overage becomes available after a later subscription
read confirms the new price and meter. Failed reads and writes wait for
another pass. Licensed seat commands leave the metered item alone.

## Overage Reports

The API keeps the exact overage of a Team workspace. It records each whole
cent of that overage as a report for the next invoice. It drops the rest below
one cent at the end of the billing period. Only a paid Stripe period with a
confirmed metered item on the verified price and meter can incur an overage
report. A report worker runs only while the overage price and its meter are
verified. It sends each due report to the
[overage meter](./billing-catalogue.md#agent-overage) as one meter event for
the workspace's Stripe customer. The event carries the report's occurrence
time and uses the report's UUID as its identifier. Each attempt uses its own
request key and keeps the same meter event identifier. A lost claim cannot
overwrite its successor's outcome.

The worker retries a timeout, a 5xx response, or a rate limit. The backoff
starts at five seconds, doubles up to 30 minutes, and honors a longer Stripe
retry delay. The retry window closes 24 hours after the start of the first
attempt whose outcome is unknown. An expired claim with no saved outcome
counts as unknown. A rate limit does not start that window.

A definite refusal stops the report on its first refusal and stores a typed
failure. A report also stops if its event is older than 35 days, its identifier
window has closed, or its workspace has no Stripe customer. The send cutoff
is the report's billing period end plus the configured Stripe invoice
finalization grace, less five minutes. At the cutoff the worker logs and
saves `missed-invoice`. If the grace is five minutes or less, the cutoff is
the period end.

A stopped report stays inspectable with its failure. The database-only
`mkc-api requeue-overage-reports` command makes it due again if its event
time, identifier window, and invoice cutoff still allow delivery. Reports
already marked `missed-invoice` stay stopped. See
[Overage report recovery](../../ops/check-recovery.md#overage-report-recovery).

## Price Integrity

Startup verification of the two seat prices is defined in
[Runtime Resolution](./billing-catalogue.md#runtime-resolution), and that of
the overage price and its meter in
[Agent Overage](./billing-catalogue.md#agent-overage). A verified seat price
records its `price_` identifier as that seat kind's verified identity; an
unverified seat price stays unverified until restart. An unanswered overage
read leaves overage unavailable while a background pass retries it with
backoff. A field mismatch leaves overage unavailable until restart.

Reconciliation first sets the metered item apart: an item whose price holds
the overage lookup key or is a metered price with a meter, so an earlier
overage price is still recognized. The metered item is not a seat and has no
quantity. Reconciliation records its price and meter for the overage check.
Every other item maps to a seat kind in this order: the embedded
price's recognized `lookup_key`, equality with a verified price identity, the
embedded price's `metadata[mokly_seat_kind]` naming a catalogue seat kind, then
the seat kind already stored for that provider item ID. No match is malformed.
Superseded and archived prices retain the metadata, so a delayed first webhook
for a subscription sold before a replacement still reconciles. The webhook and
seat pass use one metered-line resolver. It prefers the verified price and
meter, then one line on that meter, then one stale line for a move, and rejects
duplicate lines on the verified meter.

Seat reconciliation updates or removes an existing item regardless of which
price it carries and uses the verified identity only when adding a kind's item.
Seat commands compare existing state by seat kind and provider item, not price
identity, so a subscription on a replaced price keeps reconciling.

The pane offers Upgrade without an amount and links the site's pricing page
rather than showing a number Stripe would not charge when a seat price is
unverified. Verified identities are the only ones Checkout and price-bearing
seat writes use. If either seat price is unavailable, neither writer runs;
webhook reads, Portal sessions and cancellation still recover existing
subscriptions. An unanswered overage read stops new overage room until a later
read passes. A field mismatch keeps it stopped until restart. The shared
verified result then enables report delivery and, while the metered writes are
on, the metered item of Checkout and of the seat pass.
Checkout availability and its refusal reasons are defined in
[Checkout And Portal](./billing-subscriptions.md#checkout-and-portal), and
Stripe identity is defined in the
[Stripe billing catalogue](./billing-catalogue.md).
