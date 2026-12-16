# Agent Usage

Status: No member can start a Codex session until Milestone 4 (`plans/codex-sessions.md#milestone-4-domain-and-api-contract`) and Milestone 10 (`plans/codex-sessions.md#milestone-10-private-model-list-favourites-and-start-routes`) of the Codex sessions plan of the private repository `mokly-ai/mokly-cloud` make a start take the agent of its first message's model, and no turn runs Codex until Milestone 7 (`plans/codex-sessions.md#milestone-7-branch-sandbox-template`) of that plan installs Codex in the branch sandbox.

Mokly pays for the sandbox time of agent branches and for the model use of
turns on Mokly credits. A monthly pool on each plan bounds that work. This
page owns the pools, the overage and its limit.
Agent usage: meter (`docs/protocol/cloud/agent-usage-meter.md`) owns the
meter and the billing of the overage.
[Billing](./billing.md#agent-pools) owns the amount of each pool and the
overage price, [Agent logins](./agent-logins.md#login-order) owns which login
pays for a turn, and [Agent usage: notices](./agent-usage-notices.md) owns
what readers see of the pools.

## Terms

- **Session minutes:** the time that the
  [branch sandboxes](./agent-sessions-sandbox.md) run unpaused.
- **Mokly credit:** US dollars of model use at the provider's list price, with
  no markup. Mokly credits serve Claude turns only. A Codex turn runs only on
  a personal or a workspace login, as
  [Login Order](./agent-logins.md#login-order) says.
- **Pool:** the session minutes and the Mokly credits that a workspace can use
  in one period: a calendar month on Free, and a billing period on Team.
- **Overage:** the use of a Team workspace past its pool.
- **Payer:** the workspace of a turn on Mokly credits and the starter of its
  session, whose pool and trial credit pay for the turn.
- **Overage room:** what is left of a Team workspace's overage limit while
  Stripe can bill the overage, as [Spent pools](#spent-pools) says.

## Pools

- Free includes session minutes and no Mokly credits each calendar month.
- Each new account gets one trial credit. The trial credit belongs to the
  user, not to a workspace. It pays for that user's turns in any Free
  workspace, and it is spent once. Reason: every Free workspace would
  otherwise grant it again.
- Team includes session minutes and Mokly credits for each Editor seat each
  billing period, shared by the workspace.
- A trialing workspace gets the Team pool, with no overage room, as
  [Spent pools](#spent-pools) says.
- Decision: Free includes minutes and a trial credit but no monthly credits,
  so that a new user can try the agent at once, with no key and no payment.
  Free has no monthly credits, so an account made only to collect credits
  gets one trial credit. Team seats pay for the monthly credits, so the cost
  grows with revenue, as Amp's plans do. Monthly credits on both plans, Free
  without the trial credit, and sessions on Team only were not chosen.
- A Free pool resets on the first of each calendar month at midnight UTC. A
  Team pool resets at the start of each billing period. Neither rolls over.
- A Team pool follows a billing period of a live subscription when the
  current Stripe period, a saved Stripe pool or the next pool after a renewal
  covers the time. No other pool follows a billing period. So a pool has none
  on Free, on Team with no live subscription or with no period end, and while
  Mokly has not read the start of the current period and no saved Stripe pool
  covers the time.
- A Team pool follows the Editor count. Each read of the pool and each charge
  count the Editor seats that the workspace has at that time. So a removed
  Editor seat lowers the pool, also below what the period already used. An
  earlier charge keeps its split between the pool and the overage. The answer
  of a request that ran during the change still takes at least the pool that
  its hold (`docs/protocol/cloud/agent-credit-holds.md#the-end-of-a-hold`) counted.
- Decision: the pool follows the Editor count, rather than keeping its
  largest size within the period, so that each seat adds its share only while
  it exists, and no seat change between two reads is lost.
- Decision: a Team pool follows its billing period, rather than the calendar
  month, so that a Team workspace gets the pool of each period that it paid
  for.
- Decision: the amounts in [Billing](./billing.md#agent-pools) follow the
  rules of Amp's paid tier: included credits at the provider's list price,
  no roll-over, and minutes billed while a sandbox runs. The overage minute
  costs what E2B charges for a branch sandbox of 2 vCPUs and 4 GiB. A Team
  seat's pool then costs Mokly at most about 11.40 US dollars of its 20.
  Amounts from a measurement, or from a budget of unit costs, were not
  chosen.
- When a Team workspace returns to Free, it keeps its Team pool until the end
  of the period that it paid for, because its cancelled subscription stays
  live until then. From the end of that period, the Free pool applies, the
  minutes already used in that calendar month count against it, and overage
  stops. The answer of a request that started before then still charges the
  Team pool and its overage room, as
  Agent credit holds (`docs/protocol/cloud/agent-credit-holds.md#the-end-of-a-hold`) says.
  Decision: the Team pool lasts for the paid period, rather than until the
  calendar month ends, because the workspace paid for that period.

## Spent Pools

- When a Free workspace's session minutes are spent, it gets no new sandbox
  time until the next calendar month.
- A Team workspace goes on into overage at list price, up to a monthly limit
  that an owner sets. The next invoice bills the overage through the metered
  price of the Stripe billing catalogue (`docs/protocol/cloud/billing-catalogue.md#agent-overage`).
- Overage costs the overage minute price of
  [Billing](./billing.md#agent-pools) for each session minute past the pool,
  and the list price for each Mokly credit past the pool.
- Stripe can bill the overage only in a paid billing period of the
  workspace's subscription. The overage price must pass its check, and the
  subscription must hold a metered item on that price and its meter, which
  Mokly read back from Stripe. At any other time, the overage room is zero.
- A trial is not a paid period, because Stripe does not bill usage during a
  trial. So a trialing workspace stops at its pool.
- Decision: a workspace stops at its pool while Stripe cannot bill its
  overage, as it does when the overage price fails its check, rather than
  counting overage that no invoice bills.
- The pool of the
  [billing read](./billing-subscriptions.md#checkout-and-portal) names why
  its period accepts no overage. It names no cause while the period accepts
  overage, also when the overage limit is zero or spent. Otherwise it names
  the first cause that holds, in this order:
  1. `deletion-started`: an owner started to delete the workspace, which
     stopped its overage, as
     [Billing plan gates](./billing-plan-gates.md#plan-gated-writes) says. A
     failed deletion keeps the stop.
  2. `no-billing-period`: the pool does not follow a billing period of a live
     subscription, as [Pools](#pools) says.
  3. `price-unverified`: the overage price has not passed its check, as
     Billing subscriptions (`docs/protocol/cloud/billing-subscriptions-server.md#checkout-and-portal`)
     says.
  4. `trial`: the subscription is in its trial, or its trial end is still
     ahead.
  5. `metered-item-unconfirmed`: the subscription has no confirmed metered
     item on the verified overage price and its meter.
- [Billing](./billing.md#copy) gives the words of each cause.
- Decision: the read names the cause from the same checks that stop the
  overage, rather than only a flag that overage is unavailable, because an
  owner can act only on a named cause, such as a trial. A flag with no cause
  was rejected, because the owner still cannot learn why. An overage fact in
  the public configuration answer was rejected, because it covers only the
  price check. A null overage limit while overage is unavailable was
  rejected, because it hides a saved setting and still does not say why.
- When a Team workspace's session minutes are spent and no overage room is
  left, it gets no new sandbox time until its billing period renews or the
  room comes back. This holds at a spent limit, at the default limit of zero,
  and while Stripe cannot bill the overage.
- When a workspace gets no new sandbox time, each of its branch sandboxes
  that starts or runs pauses, and each running turn stops.
- Decision: sandbox time stops on Team as on Free, so that the one limit that
  the owner sets bounds what Mokly pays for. Mokly absorbing the minutes, a
  fixed allowance that Mokly absorbs, a stop of new turns only, and a second
  owner cap for the minutes were not chosen.
- A turn on a personal or a workspace login uses no Mokly credits, so it goes
  on when the Mokly credits are spent. It still uses session minutes. So a
  Codex turn uses session minutes and never Mokly credits.
- Decision: Mokly credits serve Claude only, rather than Codex too, so that
  Codex ships before Mokly meters model use at OpenAI's prices.
- When the Mokly credits of a turn are spent, the gateway refuses the turn's
  requests, as Model gateway (`docs/protocol/cloud/model-gateway.md#metering`) says, and the API
  stops the turn. On Team, they are spent when the pool's credits are spent
  and no overage room is left. On Free, they are spent when the member's
  trial credit is spent.
- Decision: a monthly pool with a hard stop on Free and a limited overage on
  Team, rather than a hard stop on every plan or credit packs, so that a Team
  keeps working within a limit that its owner chose. A count of turns was
  left out, because the cost of a turn varies about 100 times between models.
  Unlimited use under fair-use rules was left out, because nothing then
  bounds the cost.
- A turn that Mokly stops when the workspace's sandbox time ends ends in the
  log with "This turn stopped when the session minutes ran out.". A turn that
  Mokly stops at spent Mokly credits ends with "This turn stopped when the
  Mokly credits ran out.".

## The Minutes Refusal

- While a workspace gets no new sandbox time, the start of an agent branch,
  the start of a session and a message get `agent-minutes-spent`,
  `failed-precondition` 400, as the
  [reason catalogue](./rest-api.md#reason-catalogue) lists it.
- Its data gives the plan whose pool is spent, the time at which that pool
  resets, and the session minutes that the pool includes.
- It comes after the permission check and the `plan-required` check of
  [Agent sessions: routes](./agent-sessions-routes.md). It comes
  before every later refusal, such as `agent-login-required`, the refusal of a
  message that no login can run, and the
  [limit of two](./agent-sessions-sandbox.md#the-limit-of-two). A stop never
  gets it.
- While a workspace gets no new sandbox time, the read of one of its projects
  gives these three facts as its spent fact, `agentMinutesSpent`, to each
  reader who can start agent branches there. The spent fact is null for every
  other reader, in a list of projects, and while sandbox time is available.
- The project read writes nothing and never waits for a charge, so its spent
  fact can lag a charge that runs at the same time. The refusal stays the
  guard.
- Decision: a reason of its own, as the limit of two has, and a spent fact on
  the project read, so that each starter sees the
  [spent notice](./agent-usage-notices.md#the-spent-notice) before a send.
  `plan-required` with a new feature, a 429 with `Retry-After`, a branch that
  starts with no sandbox, a project read of every pool fact, and one code for
  every pool refusal were not chosen.

## Overage Limit

- Only an owner sets the overage limit, in whole US dollars a month. Admins
  read it as a fact.
- The limit of a Team workspace is zero until an owner sets it. Reason: no
  workspace pays overage that nobody chose.
- A lower limit applies to the requests that start after it. The answer of a
  request that runs still bills the overage room that its
  hold (`docs/protocol/cloud/agent-credit-holds.md#the-end-of-a-hold`) counted under the old
  limit.
