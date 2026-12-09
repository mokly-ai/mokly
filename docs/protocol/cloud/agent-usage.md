# Agent Usage

Status: No turn runs on Mokly credits yet. The [turns milestone](../../../plans/agents-panel.md#milestone-11-turns) stops a turn at a spent pool and puts the minutes refusal before the no-login refusal, and the [agents panel milestone](../../../plans/agents-panel.md#milestone-13-agents-panel) adds the panel's credit and spent notices.

Mokly pays for the sandbox time of agent branches and for the model use of
turns on Mokly credits. A monthly pool on each plan bounds that work. This
page owns the pools, the meter, the overage and its limit.
[Billing](./billing.md#agent-pools) owns the amount of each pool and the
overage price, and [Agent logins](./agent-logins.md#login-order) owns which
login pays for a turn.

## Terms

- **Session minutes:** the time that the
  [branch sandboxes](./agent-sessions-sandbox.md) run unpaused.
- **Mokly credit:** US dollars of model use at the provider's list price, with
  no markup.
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
- If a continuing Team subscription renews before Mokly receives the new
  dates, the next pool starts at the last saved end. Its temporary end is one
  month later. The Stripe subscription update confirms that end. Late usage
  can count in a saved Stripe pool that covers its occurrence time. A new
  billing period ends each earlier saved Stripe pool that runs past its start
  at that start.
- A Team pool follows the Editor count. Each read of the pool and each charge
  count the Editor seats that the workspace has at that time. So a removed
  Editor seat lowers the pool, also below what the period already used. An
  earlier charge keeps its split between the pool and the overage. The answer
  of a request that ran during the change still takes at least the pool that
  its [hold](./agent-credit-holds.md#the-end-of-a-hold) counted.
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
  [Agent credit holds](./agent-credit-holds.md#the-end-of-a-hold) says.
  Decision: the Team pool lasts for the paid period, rather than until the
  calendar month ends, because the workspace paid for that period.

## Spent Pools

- When a Free workspace's session minutes are spent, it gets no new sandbox
  time until the next calendar month.
- A Team workspace goes on into overage at list price, up to a monthly limit
  that an owner sets. The next invoice bills the overage through the metered
  price of the [Stripe billing catalogue](./billing-catalogue.md#agent-overage).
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
  on when the Mokly credits are spent. It still uses session minutes.
- When the Mokly credits of a turn are spent, the gateway refuses the turn's
  requests, as [Model gateway](./model-gateway.md#metering) says, and the API
  stops the turn. On Team, they are spent when the pool's credits are spent
  and no overage room is left. On Free, they are spent when the member's
  trial credit is spent.
- Before the gateway forwards a model request of a turn on Mokly credits,
  Mokly holds the largest cost of the request for the turn's payer, as
  [Agent credit holds](./agent-credit-holds.md) says.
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
- It comes after the permission check and, on a start, the `plan-required`
  check of [Agent sessions: routes](./agent-sessions-routes.md). It comes
  before every later refusal, such as the
  [limit of two](./agent-sessions-sandbox.md#the-limit-of-two) and the
  refusal of a message that no login can run. A stop never gets it.
- While a workspace gets no new sandbox time, the read of one of its projects
  gives these three facts as its spent fact, `agentMinutesSpent`, to each
  reader who can start agent branches there. The spent fact is null for every
  other reader, in a list of projects, and while sandbox time is available.
- The project read writes nothing and never waits for a charge, so its spent
  fact can lag a charge that runs at the same time. The refusal stays the
  guard.
- Decision: a reason of its own, as the limit of two has, and a spent fact on
  the project read, so that each starter sees the notice before a send.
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
  [hold](./agent-credit-holds.md#the-end-of-a-hold) counted under the old
  limit.

## Billing The Overage

- Mokly reports the overage to Stripe in whole cents. Mokly absorbs the cents
  that miss the sending cutoff for their invoice.
- An operator command sends again each report that a temporary failure
  stopped, when the resend cannot bill a cent twice.
  [Overage reports](./billing-workers.md#overage-reports) gives both rules.
- A live subscription whose metered item bills another price or meter moves
  to the verified overage price, as
  [Seat reconciliation](./billing-workers.md#seat-reconciliation) says. Until
  Mokly reads the moved item back, the workspace has no overage room.
- When an owner deletes a Team workspace, the final Stripe invoice bills the
  overage that Stripe holds. Mokly absorbs the overage that it has not sent,
  as [Billing plan gates](./billing-plan-gates.md#plan-gated-writes) says.

## The Meter

- The meter charges each answer of a turn on Mokly credits from the
  [usage record](https://github.com/Firna-AI/agent-runner/blob/ee58a2d042b150a5a563afc177205a4cb9d68d62/docs/model-usage.md#the-record)
  that the gateway's usage sink takes: the token counts and the provider's
  raw usage. Mokly keeps nothing else of the answer.
- The meter charges the whole answer, also an answer that the agent left, as
  [Model gateway](./model-gateway.md#metering) says.
- Mokly charges each answer to the credits that its hold took, at the time of
  its request's start, as [The end of a hold](./agent-credit-holds.md#the-end-of-a-hold)
  says.
- Each price input of a record costs the provider's list price: each kind of
  token, and each other input that the raw usage reports, such as fast mode.
  A model with no known price costs the highest price of the Claude models.
- Session minutes come from the API's records of unpaused branch sandboxes,
  per second. Each minute, the meter charges the whole seconds that each
  unpaused sandbox ran since its last charge, and the rest of a period up to
  its pause or end. Reason: the pool sees the running time within a minute,
  and the ledger stays exact.
- A period ends no later than the provider's own pause of the sandbox, 15
  minutes after the later of the period's start and its timeout's newest
  renewal, as [Pause and resume](./agent-sessions-sandbox.md#pause-and-resume)
  says. A renewal after that time starts a new period.
- The meter splits each charge at each pool reset and charges each part to
  its period. A retry of a charge keeps its original allocation. Paused time
  and builds use no minutes.
- When a charge leaves the workspace with no sandbox time, each of its
  sandboxes that starts or runs pauses at once, as
  [Spent pools](#spent-pools) says.
- Mokly counts no use of a personal or a workspace login.
- A [session title](./agent-sessions-names-and-tabs.md#session-titles) uses
  no pool and no Mokly credits. Mokly pays for it with a title key of its own.
- Each month, an operator compares the usage records with the providers'
  reports, because a partial record can count less than the provider bills.

## Where Readers See It

- Owners and admins see the pool and the overage in the Billing pane, as
  [Billing](./billing.md#copy) gives their copy. Mokly sends no usage email.
- While a turn runs on Mokly credits, one line over the panel's composer says
  what is left of the period: "On Mokly credits · {amount} left until
  {date}". Low credits read "Mokly credits are low · {amount} left until
  {date}", and overage reads "On overage · {spent} of your {limit} limit".
  Both take the warning ink.
- On Team, each line that names the period of the pool, Billing's Overage
  fact included, names it by the day on which the billing period renews, as
  {date} does above, and never by a calendar month. Reason: a Team pool
  follows its billing period, which can span two calendar months.
- The line turns low when a tenth or less of the pool's Mokly credits is
  left. Decision: a tenth of the pool, rather than a fixed 5 US dollars or the
  cost of three typical turns, so that the warning grows with the pool, which
  grows with each Editor seat.
- On Free, the line names the member's own trial credit:
  "On your trial credit · {amount} left".
- A turn on a personal or a workspace login draws no credit line.
- When a Free workspace's minutes are spent, a notice takes the composer's
  place until the pool resets: "Sessions resume on {date}" and "This workspace
  used its {minutes} session minutes for {month}.". An owner gets
  **Upgrade to Team**. A starter who is not an owner reads "Ask an owner to
  upgrade to Team." in its place.
- When a Team workspace gets no new sandbox time, its notice takes the
  composer's place until sandbox time comes back: "Sessions resume on
  {date}", with the day on which the billing period renews, and "This
  workspace used its {minutes} session minutes.". An owner gets
  **Open billing**, which opens Billing at the agent pool, where the owner can
  raise the overage limit. A starter who is not an owner reads "Ask an owner
  to raise the overage limit." in its place.
- Decision: Team gets a spent notice of its own, rather than the no-login
  notice with **Connect Claude**, because a login brings back no sandbox
  time, and only an owner can raise the limit.
- A reader who can start sees the spent notice before a send, from the spent
  fact of the project read: in the Agent tab, in a draft tab of the tab row's
  +, and in the New branch dialog. A refused start or message shows the same
  notice from the refusal's data.
- The spent notice comes before the no-login notice of
  [Agent logins](./agent-logins.md#login-order), as the minutes refusal comes
  first.
- When a Team workspace's Mokly credits and overage limit are both spent, a
  turn that no login of the member's own or of the workspace's can run gets
  the notice of [Agent logins](./agent-logins.md#login-order).
