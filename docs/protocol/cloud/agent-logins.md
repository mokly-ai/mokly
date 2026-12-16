# Agent Logins

Status: No Codex login exists yet. In the Codex sessions plan of the private repository `mokly-ai/mokly-cloud`, Milestone 4 (`plans/codex-sessions.md#milestone-4-domain-and-api-contract`) adds `codex` to the routes, and Milestone 6 (`plans/codex-sessions.md#milestone-6-private-api-and-gateway`) stores Codex logins and gives each agent its own login order.

A login pays for the model use of the turns of Claude or Codex. This page owns
the logins that Mokly stores for sessions in Mokly sandboxes, their routes,
the mark of a refused login, and the order in which a turn picks one.
[Agent logins: notices](./agent-logins-notices.md) owns the line for a skipped
login and the no-login notice of the agents panel.
Agent logins: storage (`docs/protocol/cloud/agent-logins-storage.md`) owns
where they live.
[Agent sessions](./agent-sessions.md) owns the sessions and their turns,
Model gateway (`docs/protocol/cloud/model-gateway.md`) the gateway that adds a login to each model
request, [Agent usage](./agent-usage.md) the Mokly credits and their pools, and
[Agents settings panes](./settings-dialog-agents.md) the two Agents panes.

## Kinds Of Login

- A login connects one agent: Claude or Codex.
- A personal login belongs to one member. A member holds at most one personal
  login for each agent, in the Agents pane of the You section. Only that
  member's turns use it.
- A personal Claude login is a Claude subscription token, an Anthropic API
  key, or an own endpoint. A personal Codex login is an OpenAI API key or an
  own endpoint.
- A workspace login belongs to the workspace. A workspace holds at most one
  login for each agent, in the Agents pane of the Workspace section. Owners
  and admins connect, replace and remove it.
- A workspace login is an API key of the workspace's account, an Anthropic
  key for Claude and an OpenAI key for Codex, or an own endpoint. Decision: a
  subscription is never a workspace login, because the vendors' consumer terms
  forbid sharing an account.
- An own endpoint is the address of a service that serves the API of the
  agent, with the key of that service: the Anthropic Messages API for Claude,
  and the OpenAI Responses API for Codex.
- A Claude subscription token is the token that `claude setup-token` prints.
  The member pastes it to connect a subscription, and pastes a new one when it
  stops working. The gateway never renews it, as
  Model gateway (`docs/protocol/cloud/model-gateway.md#subscription-tokens`) says.
- Decision: a pasted `claude setup-token` token, rather than Claude Code's
  sign-in run from Mokly's servers, the three values of a second sign-in, or
  the token with a false refresh token. Reason: no recorded permission covers
  Claude Code's sign-in from Mokly's servers, a second sign-in asks the member
  for three values, and a false refresh token makes the gateway try to renew a
  token that cannot renew.
- No Codex login is a subscription. Decision: a ChatGPT plan serves Codex only
  after OpenAI approves Mokly in writing, because Mokly has no such approval.
  Its sign-in is then a device-code sign-in with Codex's own sign-in client,
  rather than a pasted `auth.json` of a second sign-in, as the Codex ChatGPT
  sign-in item (`plans/follow-ups/codex-chatgpt-sign-in.md`) says.
- Mokly credits are Mokly's own API keys, which the gateway holds as hidden
  logins. They are API keys, never subscriptions. No pane shows them, and no
  read returns them. They serve Claude only, as
  [Agent usage](./agent-usage.md#terms) says.
- Decision: the gateway carries a member's stored Claude subscription, beside
  API keys, own endpoints and Mokly credits, rather than holding
  subscriptions back until Anthropic confirms Mokly in writing, so that a
  member who already pays for Claude uses that subscription in Mokly's
  sandboxes.

## Routes

The routes follow [REST transport](./rest-transport.md) for bodies, CSRF,
cache headers and error envelopes. `{agent}` is `claude` or `codex`.

- The API checks the caller's credential and its
  [Agents scope](./scope-routes.md#agents) before these routes check roles.
  Setting or removing the workspace login is a workspace-wide change.
- `GET /v1/account/agent-logins` lists the reader's personal logins.
  `PUT /v1/account/agent-logins/{agent}` connects or replaces the reader's
  personal login, and `DELETE` on the same path removes it.
- `GET /v1/workspaces/{workspaceId}/agent-logins` lists the workspace's login.
  Every member of the workspace reads it, reviewers included. `PUT` and
  `DELETE /v1/workspaces/{workspaceId}/agent-logins/{agent}` connect, replace
  and remove it. Owners and admins write it. Members and reviewers get
  `permission-denied`. A reader with no access to the workspace gets
  `not-found`.
- A list answers a page of logins, each with `agent`, `kind` and `state`.
  `kind` is `subscription`, `api-key` or `endpoint`. `state` is `refused` for
  a login that Mokly marked, as [Refused Logins](#refused-logins) says, and
  `ready` for every other login.
- A read of a login returns its agent, its kind and its state, never its key,
  its token, its address or the host of its address. A pane shows only the
  kind and the state of each login.
- `PUT` takes an API key with `kind` set to `api-key` and the `apiKey` field.
  For an own endpoint, it takes `kind` set to `endpoint` and the `url` and
  `apiKey` fields. On the account path, it also takes a subscription token
  with `kind` set to `subscription` and the `token` field. The workspace path
  takes no subscription token, and a subscription body there gets
  `validation-failed`. A Codex body with `kind` set to `subscription` gets
  `validation-failed` on both paths, because no Codex login is a subscription.
  See the [OpenAPI document](../../api/openapi.json) for
  the exact request shape. A successful request returns 200 with the login.
- `DELETE` answers 204, also when no login exists.
- A key and a subscription token each have 1 to 4096 visible ASCII
  characters. Mokly checks no prefix, so a new format of the vendor needs no
  change.
- The address of an own endpoint has at most 2048 bytes. It uses `https`
  and a DNS host name with a dot. It has no IP address, no user name, no
  password, no query and no fragment. Its host is no special-use name and no
  name under one, such as `api.localhost`. The special-use names are
  `localhost`, `local`, `test`, `invalid`, `onion`, `alt`, `internal`,
  `home.arpa` and `example`. A development API also takes `http` on a
  numeric loopback address. Any other body gets `validation-failed`.
- Decision: these nine names, which never resolve on the public internet,
  rather than every name of the IANA special-use registry, because
  `example.com`, `example.net` and `example.org` resolve publicly. Decision:
  the save checks the spelling of the host only, rather than a DNS lookup,
  because the address of a name can change before a request uses it.
- Without the key that seals logins, every login route answers
  `operation-unavailable`, and the
  [configuration answer](./rest-api-surface.md#configuration-answer) says
  `agentLogins: false`.

## Refused Logins

- Mokly marks a personal or a workspace login as refused when the gateway
  reports a refusal of the login that lasts until its owner acts, as
  Model gateway (`docs/protocol/cloud/model-gateway.md#refused-logins`) says.
- A replace clears the mark, because the new login has a new ID. A remove
  deletes the login with its mark.
- A report about a login that was replaced or removed marks nothing.
- The Agents panes show each refused login, as
  [Agents settings panes](./settings-dialog-agents.md#refused-logins) says.

## Login Order

- Each turn picks a login of its session's agent when it starts: the
  starter's personal login, then the workspace login, then Mokly credits.
  Each agent has its own order. Mokly credits serve Claude only, so the order
  of a Codex turn ends at the workspace login.
- A message that starts a turn also picks its login at its send. The first
  message of a start does the same. A message that steers a running turn
  picks no login.
- When the order gives Mokly credits and the deployment holds none of Mokly's own API keys,
  no login can run the message. The same holds when the payer has no Mokly
  credits. For a message of a Codex session, no login can run it when neither
  the starter nor the workspace has a Codex login.
- A message that no login can run gets `agent-login-required`, as
  [Agent sessions: routes](./agent-sessions-routes.md) says. The
  [minutes refusal](./agent-usage.md#the-minutes-refusal) comes before it.
- Each turn picks its login again when it starts. When the order then gives
  Mokly credits and the deployment holds none of Mokly's own API keys, the turn fails with the
  error code `login-required`. A Codex turn whose order then gives no login
  fails the same way. Its waiting messages belong to that turn. A
  turn on spent Mokly credits starts, and the
  [credits stop](./agent-sessions-turns.md#ends-of-a-turn) ends it.
- Reason: only a login removed in the seconds between a send and the turn's
  start meets this, and the next message gets the refusal.
- The login order is for turns only. A
  [session title](./agent-sessions-names-and-tabs.md#session-titles) uses no
  personal login, no workspace login and no Mokly credits, because Mokly pays
  for it with a title key of its own.
- A turn keeps its login until it ends.
- A session goes on after a member adds a login. The next turn picks the login
  in the same order.
- Decision: each turn picks its login, own logins first, rather than one
  login for the whole session, a login menu for each session, or Mokly
  credits first. Mokly then pays for model use only when nobody has a login,
  which keeps its cost low, as Amp does. A member who already pays for Claude
  uses that login first. Each turn picks again, so a session goes on after an
  empty pool once a login is added.
- A running turn whose login is replaced or removed ends at its next model
  request, as Model gateway (`docs/protocol/cloud/model-gateway.md#turn-tokens`) says. The next
  message starts a turn that picks its login again.
- Decision: the turn ends, rather than moving to the new key, keeping the old
  key until it ends, or stopping at once. Reason: a turn never moves to
  another key in its middle, and a key that its owner replaced or removed pays
  for no later request.
- A Claude subscription at its usage limit is not a refused login. The
  provider's answer at that limit does not last until the owner acts, so
  Mokly marks nothing.
- The turn then ends as Claude Code ends it. The log shows Claude's reply, or
  the failed turn with the runner's error. The next turn picks the same
  subscription.
- Decision: no skip of a subscription at its usage limit, rather than a skip
  until its reset, or a line over the composer. Reason: a member's own login
  stays first, so Mokly pays for no model use while the member has a login.
- A skip needs a new refusal class in agent-runner and moves the member's
  turns to the workspace login or Mokly credits. A line over the composer
  needs a usage limit that the pinned gateway does not report.
- The order counts a refused login as none. A refused personal login lets the
  workspace login or Mokly credits serve, and a refused workspace login lets
  Mokly credits serve a Claude turn.
- A Codex turn has nothing after the workspace login. So when the starter has
  no Codex login, a refused workspace Codex login lets no login serve: the
  turn that meets the refusal fails, and the next message gets
  `agent-login-required` and the
  [no-login notice](./agent-logins-notices.md#the-no-login-notice).
- Decision: a turn skips a refused login, rather than a mark that stops the
  next turns until a person acts, a cause named only in the failed turn, or no
  mark. Reason: a refused login then never blocks the workspace login or Mokly
  credits, and the member's work goes on.
