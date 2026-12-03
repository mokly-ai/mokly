# Agent Logins

Status: Mokly stores no agent login yet. The [agent logins milestone](../../../plans/agents-panel.md#milestone-6-agent-logins) stores the logins, the [login panes milestone](../../../plans/agents-panel.md#milestone-7-login-panes) adds their panes, and the [turns milestone](../../../plans/agents-panel.md#milestone-11-turns) picks the login of each turn.

A login pays for the model use of an agent's turns. This page owns the logins
that Mokly stores for sessions in Mokly sandboxes, where they live, and the
order in which a turn picks one. [Agent sessions](./agent-sessions.md) owns the
sessions and their turns, [Model gateway](./model-gateway.md) the gateway that
adds a login to each model request, [Agent usage](./agent-usage.md) the Mokly
credits and their pools, and [Settings dialog](./settings-dialog.md#agents-panes)
the two Agents panes.

## Kinds Of Login

- A login connects one agent: Claude or Codex.
- A personal login belongs to one member. A member holds at most one personal
  login for each agent, in the Agents pane of the You section. Only that
  member's turns use it.
- A workspace login belongs to the workspace. A workspace holds at most one
  login for each agent, in the Agents pane of the Workspace section. Owners
  and admins connect, replace and remove it.
- A workspace login is an API key of the workspace's provider account or an
  own endpoint. Decision: a subscription is never a workspace login, because
  the vendors' consumer terms forbid sharing an account.
- An own endpoint is the address of a service that serves the provider API of
  its agent, with the key of that service. The provider API of Claude is the
  Anthropic Messages API, and that of Codex is the OpenAI Responses API.
- Mokly credits are Mokly's own API keys, which the gateway holds as hidden
  logins. They are API keys, never subscriptions. No pane shows them, and no
  read returns them.
- Mokly credits go only through the model gateway that the API serves,
  because Mokly's keys never leave Mokly.

## Where Logins Live

- Mokly stores each login encrypted in its database.
- No login reaches a Mokly sandbox. The gateway adds the login to each model
  request, as [Model gateway](./model-gateway.md) says.
- A read of a login returns its agent and its kind, never its secret. A pane
  shows only the kind of each login.
- Mokly counts no use of a personal or a workspace login, as
  [Agent usage](./agent-usage.md#the-meter) says.

## Login Order

- Each turn picks its login when it starts: the starter's personal login for
  the turn's agent, then the workspace login for that agent, then Mokly
  credits.
- A turn keeps its login until it ends.
- A session goes on after a member adds a login. The next turn picks the login
  in the same order.
- Decision: each turn picks its login, own logins first, rather than one
  login for the whole session, a login menu for each session, or Mokly
  credits first. It keeps Mokly's cost low, as Amp does, and a session
  survives an empty pool.
- When no login can run the next turn, a notice takes the place of the
  panel's composer: "Connect {agent} to send a message", with
  **Connect {agent}**, which opens the member's Agents pane. On Free, its
  line says "Your trial credit is used." when the member's trial credit is
  spent. On Team, its line says "This workspace reached its overage limit
  for {month}." when the Mokly credits and the overage limit are both spent.
- In that Team notice, an owner also gets **Open billing** in the secondary
  tone beside **Connect {agent}**. It opens Billing at the agent pool, where
  the owner can raise the limit. Everyone else gets **Connect {agent}** alone.
  Decision: Open billing for owners only, rather than Connect alone, or Open
  billing with a further line for everyone else, because only an owner can
  raise the limit.
