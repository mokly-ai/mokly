# Agent Logins

A login pays for the model use of Claude's turns. This page owns the logins
that Mokly stores for sessions in Mokly sandboxes, where they live, the mark of
a refused login, and the order in which a turn picks one.
[Agent sessions](./agent-sessions.md) owns the sessions and their turns,
[Model gateway](./model-gateway.md) the gateway that adds a login to each model
request, [Agent usage](./agent-usage.md) the Mokly credits and their pools, and
[Agents settings panes](./settings-dialog-agents.md) the two Agents panes.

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
- A Claude subscription token is the token that `claude setup-token` prints.
  The member pastes it to connect a subscription, and pastes a new one when it
  stops working. The gateway never renews it, as
  [Model gateway](./model-gateway.md#subscription-tokens) says.
- Decision: a pasted `claude setup-token` token, rather than Claude Code's
  sign-in run from Mokly's servers, the three values of a second sign-in, or
  the token with a false refresh token. Reason: no recorded permission covers
  Claude Code's sign-in from Mokly's servers, a second sign-in asks the member
  for three values, and a false refresh token makes the gateway try to renew a
  token that cannot renew.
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

- Mokly stores each personal and each workspace login encrypted in its
  database.
- Every turn runs in a Mokly sandbox, and every turn reaches its model
  through the model gateway, whichever login it uses.
- Mokly sends no login into a Mokly sandbox. The gateway adds the login to
  each model request, as [Model gateway](./model-gateway.md) says.
- An own endpoint that sends its key back in a successful answer can expose
  that key to code in the branch sandbox. [Model gateway](./model-gateway.md)
  records this accepted risk.
- A read of a login returns its agent, its kind and its state, never its key,
  its token, its address or the host of its address. A pane shows only the
  kind and the state of each login.
- A stored login opens only as the login that it was stored as. A copy of the
  stored login of one owner does not open as the login of another owner, or as
  another login of the same owner.
- No change of a login writes back a secret that it read earlier, as the
  [guarantees of a store](./model-gateway.md#where-logins-live) of the gateway
  require.
- Mokly counts no use of a personal or a workspace login, as
  [Agent usage](./agent-usage.md#the-meter) says.

## Routes

The routes follow [REST transport](./rest-transport.md) for bodies, CSRF,
cache headers and error envelopes. `{agent}` is `claude`.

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
- `PUT` takes an API key with `kind` set to `api-key` and the `apiKey` field.
  For an own endpoint, it takes `kind` set to `endpoint` and the `url` and
  `apiKey` fields. On the account path, it also takes a subscription token
  with `kind` set to `subscription` and the `token` field. The workspace path
  takes no subscription token, and a subscription body there gets
  `validation-failed`. See the [OpenAPI document](../../api/openapi.json) for
  the exact request shape. A successful request returns 200 with the login.
- Each `PUT` stores the login under a new ID and deletes the login that it
  replaces.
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
  [Model gateway](./model-gateway.md#refused-logins) says.
- A replace clears the mark, because the new login has a new ID. A remove
  deletes the login with its mark.
- A report about a login that was replaced or removed marks nothing.
- The Agents panes show each refused login, as
  [Agents settings panes](./settings-dialog-agents.md#refused-logins) says.

## Login Order

- Each turn picks its login when it starts: the starter's personal login,
  then the workspace login, then Mokly credits.
- A message that starts a turn also picks its login at its send. The first
  message of a start does the same. A message that steers a running turn
  picks no login.
- When the order gives Mokly credits and the deployment holds none of Mokly's own API keys,
  no login can run the message. The same holds when the payer has no Mokly
  credits.
- A message that no login can run gets `agent-login-required`, as
  [Agent sessions: routes](./agent-sessions-routes.md) says. The
  [minutes refusal](./agent-usage.md#the-minutes-refusal) comes before it.
- Each turn picks its login again when it starts. When the order then gives
  Mokly credits and the deployment holds none of Mokly's own API keys, the turn fails with the
  error code `login-required`. Its waiting messages belong to that turn. A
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
  request, as [Model gateway](./model-gateway.md#turn-tokens) says. The next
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
  Mokly credits serve.
- Decision: a turn skips a refused login, rather than a mark that stops the
  next turns until a person acts, a cause named only in the failed turn, or no
  mark. Reason: a refused login then never blocks the workspace login or Mokly
  credits, and the member's work goes on.
- While the starter's personal login is refused, the panel's line for a
  skipped login stands over its composer. It says "Your Claude login stopped
  working". For a starter with no personal login, the line stands while the
  workspace login is refused. It then says "This workspace’s Claude login
  stopped working". The line has the look of the credit line, with the
  warning glyph in the warning ink.
- The line stands from the failed turn that marked the login, so that it also
  explains that failure. It goes with the mark, when that login is replaced or
  removed, as [Refused Logins](#refused-logins) says. When no login can run
  the next turn, the notice below takes the composer's place, with no line
  over it.
- Only the session's starter reads the line, as only the starter has the
  composer.
- The line also stands over the composer of each draft, for its reader, with
  the reader in the starter's place. A draft is the draft tab of the tab
  row's +, or the draft on a branch that Mokly did not make. There the line
  stands while the login is refused, because the draft has no failed turn.
  Reason: the draft's first message starts a turn that skips the refused
  login, so **Replace** helps before the send.
- [The Agent Tab](./viewer-chrome-agent.md#the-agent-tab) gives its place in
  the tab and the height of the sheet on a phone.
- **Replace** ends the line of the starter's personal login and opens the
  starter's Agents pane, because the starter can always replace their own
  login. The workspace login's line has no **Replace**, whatever the
  starter's role. Decision: no Replace there, rather than a Replace for owners
  and admins alone, because they replace that login in the workspace's Agents
  pane, which shows the mark.
- The line names no payer, because
  [product copy](./product-copy.md#minimum-necessary-copy) narrates no
  fallback.
- When no login can run the next turn, a notice takes the place of the
  panel's composer: "Keep going with your own Claude login", with
  **Connect Claude**, which opens the member's Agents pane. On Free, its line
  says "Your trial credit is used." when the member's trial credit is spent.
  While the workspace gets no new sandbox time, the spent notice of
  [Agent usage](./agent-usage-notices.md#the-spent-notice) takes the composer's
  place instead, because the minutes refusal comes first.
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
- The notice comes from the refusal of a send or a start. When the settings
  dialog closes over the Agent tab's notice, the composer comes back with the
  reader's message, and its field takes the focus. The next send asks Mokly
  again. A send that no login can run brings the notice back, with the
  message kept.
- Decision: the composer comes back when the settings dialog closes, rather
  than when a read says that a login can run the next turn, because no read
  says so, and the refusal at the send stays the check. The accepted cost:
  after the dialog closes with no change, the composer shows until the next
  send.
- In the New branch dialog, each way on of this notice and of the spent
  notice closes the dialog and keeps its message, its model and the start
  branch that the reader picked, while the viewer stays open under the
  settings dialog. The next opening of the dialog shows them once. The
  dialog's own close drops them.
