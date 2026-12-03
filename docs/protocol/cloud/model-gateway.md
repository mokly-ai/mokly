# Model Gateway

Status: Mokly serves no model gateway yet, and the gateway reads a cut answer to its end for every login. The [model gateway milestone](../../../plans/agents-panel.md#milestone-8-model-gateway) serves the gateway, and the [agent-runner changes milestone](../../../plans/agents-panel.md#milestone-27-agent-runner-changes-of-2026-12-03) lets its usage sink name the logins that it meters.

The model gateway stands between the agent of a session and the model
provider. It is the `runner-sidecar` gateway of
[`Firna-AI/agent-runner`](https://github.com/Firna-AI/agent-runner), which the
API serves. The agent-runner
[credential sidecar](https://github.com/Firna-AI/agent-runner/blob/b9bd2d688a75fdc523c689d951d3324d0a0ee5ed/docs/credential-sidecar.md)
page owns the turn credential, the format of the turn token, the checks of
each request and the gateway routes. Its
[sidecar stores](https://github.com/Firna-AI/agent-runner/blob/b9bd2d688a75fdc523c689d951d3324d0a0ee5ed/docs/sidecar-stores.md)
page owns the refresh of logins, turn revocation and the guarantees of a
store, and its
[model usage](https://github.com/Firna-AI/agent-runner/blob/b9bd2d688a75fdc523c689d951d3324d0a0ee5ed/docs/model-usage.md)
page owns the usage records: the token counts, the provider's raw usage, the
Codex price inputs, and the read of an answer that the agent leaves. This
page holds only Mokly's rules.
[Agent logins](./agent-logins.md) owns the logins, and
[Agent usage](./agent-usage.md) what the gateway meters.

No login enters a Mokly sandbox. The gateway adds the login to each model
request, and the sandbox holds only a turn token, which works only on the
gateway routes and only while its turn runs. Decision: a token for each turn,
rather than a login in the sandbox for the whole session, or a token for each
session, which would also work in later turns.

## Where Logins Live

- The gateway reads the logins of [Agent logins](./agent-logins.md) and
  Mokly's own API keys from Mokly's database, which every API replica shares.
- Its login store and its revocation store keep each
  [guarantee of a store](https://github.com/Firna-AI/agent-runner/blob/b9bd2d688a75fdc523c689d951d3324d0a0ee5ed/docs/sidecar-stores.md#guarantees-of-a-store)
  across every API replica.

## Turn Tokens

- The API signs one turn token for each turn with an Ed25519 key, in the
  format of the agent-runner
  [turn token](https://github.com/Firna-AI/agent-runner/blob/b9bd2d688a75fdc523c689d951d3324d0a0ee5ed/docs/credential-sidecar.md#the-turn-token).
- A turn token expires a little after the 2-hour cap of a turn, which
  [Agent sessions](./agent-sessions.md#turns) gives, so a turn never outlives
  its token.
- The API rotates its signing key with two key IDs at a time, so a rotation
  stops no running turn.
- At turn end the runner revokes the turn token. The gateway also refuses a
  request whose turn no longer runs in Mokly's records, so a lost revoke call
  leaves no usable token.
- A turn credential carries no Git credential route, so the agent gets no
  GitHub token.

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
  [answers that the agent leaves](https://github.com/Firna-AI/agent-runner/blob/b9bd2d688a75fdc523c689d951d3324d0a0ee5ed/docs/model-usage.md#answers-that-the-agent-leaves)
  says. For every other login, it cancels the upstream request at once. So a
  stopped turn on Mokly credits pays for the rest of its current answer, and
  a stopped turn on a personal or a workspace login pays for nothing more.
- Decision: only Mokly's own keys read a cut answer to its end, rather than
  every login or two gateways, because Mokly meters only its own keys, and
  the account of a member or a workspace pays for no answer that nobody
  reads.
- When the Mokly credits of a turn are spent, the gateway refuses the turn's
  next model request, as [Agent usage](./agent-usage.md#spent-pools) defines.
