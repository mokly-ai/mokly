# Billing

Billing puts every workspace on a plan and lets its owners pay for Team
through Stripe. This document owns the plan catalogue, seat counting, the
billing roles, and the copy each billing state shows.
[Billing plan gates](./billing-plan-gates.md) owns the writes a plan gates and
the downgrade; [Billing subscriptions](./billing-subscriptions.md) owns how the
plan derives from the subscription, the trial, the Stripe Checkout and Portal
flows, and what billing does while it is not configured. Billing
subscriptions: server (`docs/protocol/cloud/billing-subscriptions-server.md`)
owns the Stripe subscription shape and the configuration settings. Entities
and roles are in
[Platform model](./platform-model.md); the HTTP surface is in
[REST API](./rest-api.md) and the [OpenAPI document](../../api/openapi.json);
the pane is in [Settings dialog](./settings-dialog.md). Tables are in
Persistence boundaries (`docs/protocol/cloud/persistence-boundaries.md`).

## Plan Catalogue

This table is the one source of truth for plans, seat kinds, prices and the
trial. Prose never repeats a value the table carries.

| Plan   | For                           | Projects       | Seats                                            | Price                                                 |
| ------ | ----------------------------- | -------------- | ------------------------------------------------ | ----------------------------------------------------- |
| `free` | Open-source catalogues        | Public only    | Unlimited                                        | Free                                                  |
| `team` | Teams with private catalogues | Public/private | Editor and Collaborator, billed monthly per seat | Editor `2000` USD cents, Collaborator `500` USD cents |

| Setting            | Value               |
| ------------------ | ------------------- |
| Billing interval   | `month`             |
| Seat usage type    | `licensed`          |
| Overage usage type | `metered`           |
| Currency           | `usd`               |
| Trial              | `7` days, once      |
| Stripe API version | `2026-08-26.dahlia` |

New workspaces start on `free`, except that a preview can start the
workspaces of its shared [preview account](./preview-sign-in.md) on `team`.
Existing workspaces keep their plan; only billing changes it after
creation. The preview Team workspace has no subscription. Its new projects
default to private and private uploads are allowed by the existing entitlement
rules in [Billing plan gates](./billing-plan-gates.md). Seat counting is unchanged.

Stripe product and price identity is defined in [Identity](#identity) below.

Prices are tax-exclusive; Stripe Tax adds tax at Checkout. Customers pay in
USD; the Stripe account settles in its own default currency and the cloud
never sees or shows the converted amount. There is no annual price.

### Identity

| Plan   | Product lookup key | Product name | Seat kind      | Price lookup key                    | Price nickname      |
| ------ | ------------------ | ------------ | -------------- | ----------------------------------- | ------------------- |
| `team` | `mokly_team`       | `Mokly Team` | `editor`       | `mokly_team_editor_usd_month`       | `Editor seat`       |
| `team` | `mokly_team`       | `Mokly Team` | `collaborator` | `mokly_team_collaborator_usd_month` | `Collaborator seat` |

| Identity setting     | Value                                       |
| -------------------- | ------------------------------------------- |
| Product metadata key | `mokly_lookup_key`                          |
| Price metadata key   | `mokly_seat_kind` (`editor`/`collaborator`) |
| Tax behavior         | `exclusive`                                 |
| Key grammar          | `^mokly_[a-z0-9_]+$`                        |

Keys are unique by identity across the table; repeated `mokly_team` cells refer
to one product, and the free plan has no Stripe object. Stripe products have no
lookup key, so product identity is `metadata[mokly_lookup_key]`; price identity
is Stripe's `lookup_key`.

Agent overage bills through one metered price and one meter, which
Agent overage (`docs/protocol/cloud/billing-catalogue.md#agent-overage`) defines. The seat prices stay licensed.

| Object | Identity                                          | Owned fields                   |
| ------ | ------------------------------------------------- | ------------------------------ |
| Meter  | `event_name` `mokly_agent_overage`                | `display_name` `Agent overage` |
| Price  | `lookup_key` `mokly_team_agent_overage_usd_month` | `nickname` `Agent overage`     |

The typed catalogue, these tables and Billing's tables are the one source of
the catalogue. A separate JSON catalogue file was rejected, because it would be
a second source.

### Agent Pools

Each plan includes a pool for agent sessions, which renews each period.
[Agent usage](./agent-usage.md) owns the rules of the pools, the trial credit
and the overage.

| Plan   | Session minutes                                  | Mokly credits                                               | Overage                                                                         |
| ------ | ------------------------------------------------ | ----------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `free` | `300` each calendar month, for the workspace     | None; a trial credit of `500` USD cents, once for each user | None                                                                            |
| `team` | `1200` each billing period, for each Editor seat | `800` USD cents each billing period, for each Editor seat   | Credits at list price and minutes at `0.3` USD cents each, to the owner's limit |

A Team pool is shared by the workspace. The overage bills through one metered
price on the next invoice.

## Seats

A seat kind is derived from role and is never a separate setting. Owners,
admins and members occupy Editor seats; reviewers occupy Collaborator seats.
A direct project grant occupies a seat the same way: admin and member are
Editors, reviewer is a Collaborator. One user occupies one seat per
workspace, the stronger kind when they hold several roles across the
workspace and its projects. Pending invitations occupy no seat. A seat kind
chosen apart from role was rejected: the role already separates administering
and publishing from reading, so a second setting would have no permission
behind it until review features land.

The seat count never races a write that changes it. It counts distinct active users with a workspace membership or a
direct grant in that workspace, grouped by derived kind. It never counts an
invitation, a user twice, or a grant whose project belongs to another
workspace.

Inviting a member on Team names the seat it adds and its monthly price beside
the control. A project-grant control will name the seat and monthly price the
same way when one exists.

## Roles

| Action                                       | Owner | Admin | Member | Reviewer |
| -------------------------------------------- | ----- | ----- | ------ | -------- |
| Read billing status, seats and renewal facts | Yes   | Yes   | No     | No       |
| Read the agent pool and its overage          | Yes   | Yes   | No     | No       |
| Start Checkout, open the Customer Portal     | Yes   | No    | No     | No       |
| Set the overage limit                        | Yes   | No    | No     | No       |

Members and reviewers see the plan name as a fact on the Workspace pane
and do not see the Billing pane.

## Copy

| State                      | Headline and action                                                                                                                                                   |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Free plan                  | "Free for open-source catalogues" · **Upgrade to Team**                                                                                                               |
| Team                       | Seats in use and the monthly total · **Manage billing**                                                                                                               |
| Trial                      | "Team until <date>, then billed monthly" · **Manage billing**                                                                                                         |
| Confirming after Checkout  | "Confirming your subscription…"                                                                                                                                       |
| Confirmation delayed       | "Still confirming your subscription" · **Check again**                                                                                                                |
| Billing read failed        | "Billing couldn’t load" with its reference · **Try again**                                                                                                            |
| Payment failed             | "Payment failed" · **Update payment method** (opens the Portal)                                                                                                       |
| Ending                     | "Team ends <date>" · **Manage billing**                                                                                                                               |
| Billing unavailable        | "Billing opens soon", before any press; a plan line shows it above a disabled **Upgrade**                                                                             |
| Unverified price           | Team section without amounts · **Upgrade to Team** · **Pricing** link                                                                                                 |
| Admin reads                | "An owner manages billing." beside the facts, with no action                                                                                                          |
| Private visibility on free | "Private projects are on Team" · owner: **Upgrade**; others: "Ask an owner to upgrade to Team."                                                                       |
| Private at setup on free   | "Private projects are on Team" · owner: **Upgrade**; others: "Ask an owner to upgrade to Team."                                                                       |
| Private upload on free     | "Publishing to private projects is on Team" · owner: **Upgrade**; others: "Ask an owner to upgrade to Team."                                                          |
| Delete workspace on Team   | Confirmation adds "Team ends now. There is no refund for the remaining days. Your final invoice includes this period’s seat changes and the overage Stripe received." |
| Agent pool on Team         | **Agents**: Session minutes, Mokly credits, Overage, and Resets on the day the period renews                                                                          |
| Overage limit on Team      | Owner: **Overage limit** with **Save limit**; admin: the limit as a fact                                                                                              |
| Agent pool on Free         | **Agents**: Session minutes, and Resets on the first of the next month                                                                                                |
| Overage limit field        | "Whole US dollars a month. Overage costs <price> a minute and the list price of credits."                                                                             |
| Saving the overage limit   | **Saving…**, heard as "Saving the overage limit…"; a refusal draws the write failure with **Try again**                                                               |
| Overage held: deletion     | "Overage stopped when an owner started to delete this workspace." (`deletion-started`)                                                                                |
| Overage held: no period    | "Overage is on hold until Mokly can confirm this workspace’s billing period." (`no-billing-period`)                                                                   |
| Overage held: price check  | "Overage is on hold until Mokly confirms its overage billing." (`price-unverified`)                                                                                   |
| Overage held: trial        | "Overage is on hold until the trial ends." (`trial`)                                                                                                                  |
| Overage held: metered item | "Overage is on hold until Mokly sets it up for this workspace." (`metered-item-unconfirmed`)                                                                          |
| Private session on free    | "Agent sessions on private projects are on Team" · the actions of a private upload on free                                                                            |

Copy follows [Product copy](./product-copy.md): the outcome, then the one
action, and Stripe, price identifiers and subscription statuses stay out of
headline text.

### Upgrade

Each plan line that offers an owner a way to Team offers **Upgrade**: the
setup forms, the Project pane's visibility question after a plan refusal, the
Workspace pane, the viewer's Team card and build card, and the Agent tab's
Team card. **Upgrade** starts Stripe Checkout in one press, as the Billing
pane's **Upgrade to Team** does, and the tab leaves for Checkout. The Checkout
landing returns to the page where the owner pressed it, as
[Return to the page](./billing-subscriptions.md#return-to-the-page) defines. A
refused start shows its cause above **Upgrade**, which reads **Try again**
where the same start can succeed. Where billing is not configured, the start
is refused with `operation-unavailable`, and the line shows “Billing opens
soon.” in place of a cause, with no retry, and **Upgrade** stays disabled. In
the desktop app's window, **Upgrade** carries the external glyph and opens
Checkout in the system browser. The page then reads the plan again when the
window gets focus, with the bounded wait of
[Checkout and Portal](./billing-subscriptions.md#checkout-and-portal) after
Checkout. Every other reader gets “Ask an owner to upgrade to Team.”

Decision: each plan line's **Upgrade** starts Checkout in one press. **Open
billing**, which opens the Billing pane over the page first, was rejected,
because the owner must then press **Upgrade to Team** as a second step before
Checkout. The agent pool's **Open billing** stays, because it opens the
overage limit of a Team workspace, not an upgrade.

### Billing Pane

The pane offers Upgrade without an amount and links the site's pricing page
rather than showing a number Stripe would not charge when a seat price is
unverified.

The billing read carries the agent pool, so the Billing pane waits for the
pool with the plan and draws it under the plan.

On Team, the Overage fact reads "{spent} of your {limit} limit" once the
overage [reached the limit](./billing-subscriptions.md#checkout-and-portal),
and "{spent} until {date}" before that and at a limit of zero.

On Team, the line of the pool's
[overage cause](./agent-usage.md#spent-pools) stands directly under the
overage limit, with the same words for an owner and an admin. For an owner it
stands under the limit field, before **Save limit**. For an admin it stands
under the limit fact. The pane draws no such line on Free.

Related: [Billing plan gates](./billing-plan-gates.md),
[Billing subscriptions](./billing-subscriptions.md),
Billing workers (`docs/protocol/cloud/billing-workers.md`), Stripe billing catalogue (`docs/protocol/cloud/billing-catalogue.md`),
Stripe billing catalogue operations (`docs/protocol/cloud/billing-catalogue-operations.md`),
[Platform model](./platform-model.md), [REST API](./rest-api.md),
[Settings dialog](./settings-dialog.md), Persistence (`docs/protocol/cloud/persistence-boundaries.md`),
Publication ingest (`docs/protocol/cloud/publication-ingest.md`), [Site](./site.md).
