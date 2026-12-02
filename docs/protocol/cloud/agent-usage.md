# Agent Usage

Status: Mokly meters no agent use yet. The [usage pools and overage milestone](../../../plans/agents-panel.md#milestone-19-usage-pools-and-overage) adds the pools, the ledger, the overage and its limit, the [session sandbox milestone](../../../plans/agents-panel.md#milestone-9-session-sandbox) counts the minutes, the [model gateway milestone](../../../plans/agents-panel.md#milestone-8-model-gateway) meters each answer and refuses a spent pool, the [turns milestone](../../../plans/agents-panel.md#milestone-11-turns) stops a turn at a spent pool, the [agents panel milestone](../../../plans/agents-panel.md#milestone-13-agents-panel) adds the panel's credit notices, and the [usage screens milestone](../../../plans/agents-panel.md#milestone-20-usage-screens) shows the pool in Billing.

Mokly pays for the sandbox time of agent sessions and for the model use of
turns on Mokly credits. A monthly pool on each plan bounds that work. This
page owns the pools, the meter, the overage and its limit.
[Billing](./billing.md#agent-pools) owns the amount of each pool and the
overage price, and [Agent logins](./agent-logins.md#login-order) owns which
login pays for a turn.

## Terms

- **Session minutes:** the running time of the Mokly sandboxes of sessions.
- **Mokly credit:** US dollars of model use at the provider's list price, with
  no markup.
- **Pool:** the session minutes and the Mokly credits that a workspace can use
  in one month.
- **Overage:** the use of a Team workspace past its pool.

## Pools

- Free includes session minutes and no Mokly credits each month.
- Each new account gets one trial credit. The trial credit belongs to the
  user, not to a workspace. It pays for that user's turns in any Free
  workspace, and it is spent once. Reason: every Free workspace would
  otherwise grant it again.
- Team includes session minutes and Mokly credits for each Editor seat, shared
  by the workspace.
- A trialing workspace gets the Team pool.
- Decision: Free includes minutes and a trial credit but no monthly credits.
  Monthly credits on both plans, Free without the trial credit, and sessions
  on Team only were not chosen.
- Pools reset on the first of each month at midnight UTC and do not roll over.
- A Team pool grows when an Editor seat is added, and it does not shrink
  within the month.

## Spent Pools

- At zero, a Free workspace stops: no new turn on Mokly credits and no new
  sandbox time until the next month.
- A Team workspace goes on into overage at list price, up to a monthly limit
  that an owner sets. The next invoice bills the overage through a metered
  Stripe price.
- Overage costs the overage minute price of
  [Billing](./billing.md#agent-pools) for each session minute past the pool,
  and the list price for each Mokly credit past the pool.
- A turn on a personal or a workspace login uses no Mokly credits, so it goes
  on when the Mokly credits are spent. A session on a member's own machine
  uses no session minutes, so it goes on when the minutes are spent.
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
  [usage record](https://github.com/Firna-AI/agent-runner/blob/b9bd2d688a75fdc523c689d951d3324d0a0ee5ed/docs/model-usage.md#the-record)
  that the gateway's usage sink takes: the token counts, the provider's raw
  usage, and the service tier and the web search count of a Codex answer.
  Mokly keeps nothing else of the answer.
- The meter charges the whole answer, also an answer that the agent left, as
  [Model gateway](./model-gateway.md#metering) says.
- Each price input of a record costs the provider's list price: each kind of
  token, each web search, and each other input that the raw usage or the
  Codex service tier reports, such as fast mode. A model with no known price
  costs the highest price of its agent.
- Session minutes come from the API's records of running Mokly sandboxes, per
  second. Paused time, builds and members' own machines use no minutes.
- Mokly counts no use of a personal or a workspace login.
- Each month, an operator compares the usage records with the providers'
  reports, because a partial record can count less than the provider bills.

## Where Readers See It

- Owners and admins see the pool and the overage in the Billing pane, as
  [Billing](./billing.md#copy) gives their copy. Mokly sends no usage email.
- While a turn runs on Mokly credits, one line over the panel's composer says
  what is left this month: "On Mokly credits · {amount} left this month".
  Low credits read "Mokly credits are low · {amount} left this month", and
  overage reads "On overage · {spent} of your {limit} limit". Both take the
  warning ink.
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
