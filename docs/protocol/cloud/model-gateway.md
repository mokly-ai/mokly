# Model Gateway

The model gateway stands between Claude in a session and the model provider.
It is the `runner-sidecar` gateway of
[`Firna-AI/agent-runner`](https://github.com/Firna-AI/agent-runner), which the
API serves. The agent-runner
[credential sidecar](https://github.com/Firna-AI/agent-runner/blob/ee58a2d042b150a5a563afc177205a4cb9d68d62/docs/credential-sidecar.md)
page owns the turn credential, the format of the turn token, the checks of
each request and the gateway routes. Its
[sidecar stores](https://github.com/Firna-AI/agent-runner/blob/ee58a2d042b150a5a563afc177205a4cb9d68d62/docs/sidecar-stores.md)
page owns the refresh of logins, turn revocation and the guarantees of a
store, and its
[model usage](https://github.com/Firna-AI/agent-runner/blob/ee58a2d042b150a5a563afc177205a4cb9d68d62/docs/model-usage.md)
page owns the usage records: the token counts, the provider's raw usage, and
the read of an answer that the agent leaves. This page holds only Mokly's
rules.
[Agent logins](./agent-logins.md) owns the logins, and
[Agent usage](./agent-usage.md) what the gateway meters.

Mokly sends no login into a Mokly sandbox. The gateway adds the login to each
model request, and the sandbox holds a turn token instead. The turn token works
only under `/gateway`, on the gateway routes and on Mokly's own
[Git credential route](#github-logins). It works only while its turn runs.
Decision: a token for each turn, rather than a login in the sandbox for the
whole session, or a token for each session, which would also work in later
turns.

Accepted risk: the gateway passes the body of each successful answer
unchanged, so an own endpoint that sends its key back in an answer can expose
that key to code in the branch sandbox, and to the session log when Claude
repeats it. Decision: those bodies stay unchanged, rather than a mask of the
key in each answer, because an endpoint that echoes its own key is not a
practical risk.

## Where Logins Live

- The gateway reads the logins of [Agent logins](./agent-logins.md) from
  Mokly's database, which every API replica shares.
- The gateway reads Mokly's own API key from the secret store of the API's
  environment. Every API replica reads the same key.
- Its login store and its revocation store keep each
  [guarantee of a store](https://github.com/Firna-AI/agent-runner/blob/ee58a2d042b150a5a563afc177205a4cb9d68d62/docs/sidecar-stores.md#guarantees-of-a-store)
  across every API replica.

## Subscription Tokens

- The gateway carries a stored Claude subscription token as a fixed token. It
  never refreshes or renews the token, because a `claude setup-token` token
  has no refresh token.
- When the provider answers a model request on a subscription token with a
  401, the gateway makes no new attempt. The request fails, and the gateway
  reports the refusal, as [Refused Logins](#refused-logins) says.

## Refused Logins

- The gateway reports to Mokly each refusal of a personal or a workspace
  login that lasts until the owner of the login acts, as agent-runner's
  [login refusals](https://github.com/Firna-AI/agent-runner/blob/ee58a2d042b150a5a563afc177205a4cb9d68d62/docs/sidecar-stores.md#login-refusals)
  define.
- Such a refusal is a 401 to a model request with an API key, the key of an
  own endpoint, or a subscription token.
- Mokly then marks the login, as
  [Agent logins](./agent-logins.md#refused-logins) says.
- The gateway also reports a refusal of one of Mokly's own keys. Mokly marks
  nothing then, and the login order does not change.
- An alert notifies Mokly's operators of refusals of one of Mokly's own keys,
  so that an operator puts a new key in place.
- An invalid stored value of Mokly's own key does not stop the API. The API
  then holds no Mokly key and serves no Mokly credits, and the same alert
  notifies the operators. Decision: the API goes on without Mokly credits,
  rather than failing at start, because an optional key must not stop every
  route of the API.
- Decision: an operator alert, rather than a mark that turns Mokly credits
  off, a second key, an email from the API, a status command, an alert on
  turns that end with no usage record, the provider account's guards alone, a
  timed test request, a failed-answer report from agent-runner, or a job that
  reads the provider's key list or usage report. Reason: only Mokly can
  replace its key, and a billing failure reaches Mokly's account owner through
  Anthropic's billing emails.

## GitHub Logins

- The login store also holds a GitHub login for each member's kept token, as
  [GitHub sign-in](./github-sign-in.md#web-flow) keeps it.
- A turn token names no GitHub login. So the gateway's Git route, which the
  agent-runner
  [GitHub credentials](https://github.com/Firna-AI/agent-runner/blob/ee58a2d042b150a5a563afc177205a4cb9d68d62/docs/credential-sidecar.md#github-credentials)
  define, answers no token to a turn.
- A turn's Git requests go to Mokly's own Git credential route. It answers
  the GitHub token of the turn, as
  [GitHub App requests](./github-app-requests.md#the-github-token-of-a-turn)
  says. Mokly makes that token from a fresh user token that it takes from the
  gateway, as for
  [Open pull request](./github-app-requests.md#open-pull-request). So the
  gateway stays the one place that refreshes a kept token.
- The login store names each kept token for renewal before its refresh token
  can expire.
- When GitHub refuses to refresh a token, the gateway reports the refusal.
  Mokly then marks the token as no longer usable.

## Turn Tokens

- The API signs one turn token for each turn with an Ed25519 key, in the
  format of the agent-runner
  [turn token](https://github.com/Firna-AI/agent-runner/blob/ee58a2d042b150a5a563afc177205a4cb9d68d62/docs/credential-sidecar.md#the-turn-token).
- A turn token expires a little after the 2-hour cap of a turn, which
  [Agent sessions: turns](./agent-sessions-turns.md#ends-of-a-turn) gives, so a turn never outlives
  its token.
- The API rotates its signing key with two key IDs at a time, so a rotation
  stops no running turn.
- At turn end the runner revokes the turn token. The gateway also refuses a
  request whose turn no longer runs in Mokly's records, so a lost revoke call
  leaves no usable token.
- A turn token names the login of its turn. The gateway refuses each model
  request of a turn whose login was replaced or removed, so the turn ends at
  that request, as [Agent logins](./agent-logins.md#login-order) says.
- When Mokly holds a usable GitHub user token of the turn's starter, the turn
  credential carries Mokly's Git credential route. So `git` and `gh` get the
  GitHub token of the turn while that turn runs, as
  [GitHub App requests](./github-app-requests.md#the-github-token-of-a-turn)
  says.

## Services

- The API serves the gateway on a Kubernetes Service of its own, apart from
  the REST API, with a request timeout that covers the longest model answer.

## Metering

- The API gives the gateway a usage sink, which takes the usage record of
  each answer of a metered route. [Agent usage](./agent-usage.md#the-meter)
  says which records charge a pool.
- The usage sink names the logins that it meters: Mokly's own keys. For those
  logins only, the gateway reads an answer of a metered route to its end,
  also when the agent leaves it, for example after a Stop, as
  [answers that the agent leaves](https://github.com/Firna-AI/agent-runner/blob/ee58a2d042b150a5a563afc177205a4cb9d68d62/docs/model-usage.md#answers-that-the-agent-leaves)
  says. For every other login, it cancels the upstream request at once. So a
  stopped turn on Mokly credits pays for the rest of its current answer, and
  a stopped turn on a personal or a workspace login pays for nothing more.
- Decision: only Mokly's own keys read a cut answer to its end, rather than
  every login or two gateways, because Mokly meters only its own keys, and
  the account of a member or a workspace pays for no answer that nobody
  reads.
- When the Mokly credits of a turn are spent, the gateway refuses each further
  request of the turn, and the API stops the turn.
  [Agent usage](./agent-usage.md#spent-pools) defines when the credits are
  spent.
- The API's Git credential route still answers the Git requests of such a
  turn, as
  [GitHub App requests](./github-app-requests.md#the-github-token-of-a-turn)
  says.
- The API gives the gateway the
  [request hooks](https://github.com/Firna-AI/agent-runner/blob/ee58a2d042b150a5a563afc177205a4cb9d68d62/docs/request-hooks.md)
  of agent-runner. With them, the gateway forwards a model request of a turn
  on Mokly credits only after Mokly holds the largest cost of the request, as
  [Agent credit holds](./agent-credit-holds.md) says.
