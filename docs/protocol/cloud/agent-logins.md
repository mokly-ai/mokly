# Agent Logins

Status: Mokly stores no agent login yet. The [agent logins milestone](../../../plans/agents-panel.md#milestone-6-agent-logins) stores the logins, the [login panes milestone](../../../plans/agents-panel.md#milestone-7-login-panes) adds their panes, and the [turns milestone](../../../plans/agents-panel.md#milestone-11-turns) picks the login of each turn.

A login pays for the model use of Claude's turns. This page owns the logins
that Mokly stores for sessions in Mokly sandboxes, where they live, and the
order in which a turn picks one. [Agent sessions](./agent-sessions.md) owns the
sessions and their turns, [Model gateway](./model-gateway.md) the gateway that
adds a login to each model request, [Agent usage](./agent-usage.md) the Mokly
credits and their pools, and [Settings dialog](./settings-dialog.md#agents-panes)
the two Agents panes.

## Kinds Of Login

- A login connects Claude, the one agent of sessions.
- A personal login belongs to one member. A member holds at most one personal
  login, in the Agents pane of the You section. Only that member's turns use
  it.
- A personal login is a Claude subscription token, an Anthropic API key, or an
  own endpoint.
- A workspace login belongs to the workspace. A workspace holds at most one
  login, in the Agents pane of the Workspace section. Owners and admins
  connect, replace and remove it.
- A workspace login is an Anthropic API key of the workspace's account or an
  own endpoint. Decision: a subscription is never a workspace login, because
  the vendors' consumer terms forbid sharing an account.
- An own endpoint is the address of a service that serves the Anthropic
  Messages API, with the key of that service.
- Mokly credits are Mokly's own API keys, which the gateway holds as hidden
  logins. They are API keys, never subscriptions. No pane shows them, and no
  read returns them.
- Mokly credits go only through the model gateway that the API serves,
  because Mokly's keys never leave Mokly.
- Decision: the gateway carries a member's stored Claude subscription, beside
  API keys, own endpoints and Mokly credits, rather than holding
  subscriptions back until Anthropic confirms Mokly in writing, so that a
  member who already pays for Claude uses that subscription in Mokly's
  sandboxes.

## Where Logins Live

- Mokly stores each login encrypted in its database.
- Every turn runs in a Mokly sandbox, and every turn reaches its model
  through the model gateway, whichever login it uses.
- No login reaches a Mokly sandbox. The gateway adds the login to each model
  request, as [Model gateway](./model-gateway.md) says.
- A read of a login returns its kind, never its secret. A pane shows only the
  kind of each login.
- Mokly counts no use of a personal or a workspace login, as
  [Agent usage](./agent-usage.md#the-meter) says.

## Login Order

- Each turn picks its login when it starts: the starter's personal login,
  then the workspace login, then Mokly credits.
- A turn keeps its login until it ends.
- A session goes on after a member adds a login. The next turn picks the login
  in the same order.
- Decision: each turn picks its login, own logins first, rather than one
  login for the whole session, a login menu for each session, or Mokly
  credits first. Mokly then pays for model use only when nobody has a login,
  which keeps its cost low, as Amp does. A member who already pays for Claude
  uses that login first. Each turn picks again, so a session goes on after an
  empty pool once a login is added.
- When no login can run the next turn, a notice takes the place of the
  panel's composer: "Connect Claude to send a message", with
  **Connect Claude**, which opens the member's Agents pane. On Free, its line
  says "Your trial credit is used." when the member's trial credit is spent.
- On Team, its line says "This workspace is at its overage limit until
  {date}." when the Mokly credits and the overage limit are both spent. The
  date is the day on which the billing period renews, because a Team pool
  follows its billing period.
- In that Team notice, an owner also gets **Open billing** in the secondary
  tone beside **Connect Claude**. It opens Billing at the agent pool, where
  the owner can raise the limit. Everyone else gets **Connect Claude** alone.
  Decision: Open billing for owners only, rather than Connect alone, or Open
  billing with a further line for everyone else, because only an owner can
  raise the limit.
