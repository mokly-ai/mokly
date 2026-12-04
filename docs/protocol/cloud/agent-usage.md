# Agent Usage

Status: No caller charges the pools yet, and no route refuses a spent pool. The [usage pools and overage milestone](../../../plans/agents-panel.md#milestone-19-usage-pools-and-overage) adds the refusal of a start or a message when a Free pool is spent, the [session sandbox milestone](../../../plans/agents-panel.md#milestone-9-session-sandbox) counts the minutes, the [model gateway milestone](../../../plans/agents-panel.md#milestone-8-model-gateway) meters each answer and refuses a spent pool, the [turns milestone](../../../plans/agents-panel.md#milestone-11-turns) stops a turn at a spent pool, the [agents panel milestone](../../../plans/agents-panel.md#milestone-13-agents-panel) adds the panel's credit notices, and the [usage screens milestone](../../../plans/agents-panel.md#milestone-20-usage-screens) shows the pool in Billing.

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

## Pools

- Free includes session minutes and no Mokly credits each calendar month.
- Each new account gets one trial credit. The trial credit belongs to the
  user, not to a workspace. It pays for that user's turns in any Free
  workspace, and it is spent once. Reason: every Free workspace would
  otherwise grant it again.
- Team includes session minutes and Mokly credits for each Editor seat each
  billing period, shared by the workspace.
- A trialing workspace gets the Team pool.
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
  can count in a saved Stripe pool that covers its occurrence time.
- A Team pool grows when an Editor seat is added, and it does not shrink
  within the period.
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
  stops. Decision: the Team pool lasts for the paid period, rather than until
  the calendar month ends, because the workspace paid for that period.

## Spent Pools

- At zero, a Free workspace stops: no new turn on Mokly credits and no new
  sandbox time until the next calendar month.
- A Team workspace goes on into overage at list price, up to a monthly limit
  that an owner sets. The next invoice bills the overage through the metered
  price of the [Stripe billing catalogue](./billing-catalogue.md#agent-overage).
- Overage costs the overage minute price of
  [Billing](./billing.md#agent-pools) for each session minute past the pool,
  and the list price for each Mokly credit past the pool.
- A turn on a personal or a workspace login uses no Mokly credits, so it goes
  on when the Mokly credits are spent.
- When the Mokly credits of a turn are spent, the gateway refuses the turn's
  next model request, and the API stops the turn. On Team, they are spent
  when the pool and the overage limit are both spent. On Free, they are spent
  when the member's trial credit is spent.
- Decision: a monthly pool with a hard stop on Free and a limited overage on
  Team, rather than a hard stop on every plan or credit packs, so that a Team
  keeps working within a limit that its owner chose. A count of turns was
  left out, because the cost of a turn varies about 100 times between models.
  Unlimited use under fair-use rules was left out, because nothing then
  bounds the cost.

## Overage Limit

- Only an owner sets the overage limit, in whole US dollars a month. Admins
  read it as a fact.
- The limit of a Team workspace is zero until an owner sets it. Reason: no
  workspace pays overage that nobody chose.

## The Meter

- The meter charges each answer of a turn on Mokly credits from the
  [usage record](https://github.com/Firna-AI/agent-runner/blob/08d8587ac4fda340f6c029109c3c68b1a4d0d613/docs/model-usage.md#the-record)
  that the gateway's usage sink takes: the token counts and the provider's
  raw usage. Mokly keeps nothing else of the answer.
- The meter charges the whole answer, also an answer that the agent left, as
  [Model gateway](./model-gateway.md#metering) says.
- Each price input of a record costs the provider's list price: each kind of
  token, and each other input that the raw usage reports, such as fast mode.
  A model with no known price costs the highest price of the Claude models.
- Session minutes come from the API's records of unpaused branch sandboxes,
  per second. The meter splits a recorded interval at each pool reset and
  charges each part to its period. A retry of the interval keeps its original
  allocation. Paused time and builds use no minutes.
- Mokly counts no use of a personal or a workspace login.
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
- A turn on a personal or a workspace login draws no line.
- When a Free workspace's minutes are spent, a notice takes the composer's
  place until the pool resets: "Sessions resume on {date}" and "This workspace
  used its {minutes} session minutes for {month}.". An owner gets
  **Upgrade to Team**. A starter who is not an owner reads "Ask an owner to
  upgrade to Team." in its place.
- When a Team workspace's Mokly credits and overage limit are both spent, a
  turn that no login of the member's own or of the workspace's can run gets
  the notice of [Agent logins](./agent-logins.md#login-order).
