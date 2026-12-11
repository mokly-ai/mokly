# Architecture: Agent Sessions

This page is part of the [architecture doc](./cloud.md). It describes the
components that let a member change a project's mockups with Claude from the
viewer, their responsibilities and the boundaries between them.

## Agent Branches And Sandboxes

An agent branch is a branch that Mokly makes from a member's first message.
Its branch sandbox runs `agent-runner` of the public
[`Firna-AI/agent-runner`](https://github.com/Firna-AI/agent-runner) repository
beside Mokly serve, the Mokly MCP server, `git` and `gh` on the agent branch.
Each session of the branch is a runner thread in that one sandbox.

`mokly connect` is the outbound link of the Mokly CLI, which a separate plan
defines. It carries the runner protocol and the branch's screen requests
between the sandbox and the API. A command that any API replica takes reaches
the runner of the branch's sandbox: the command waits in Postgres, and a
Postgres notice wakes the replica that holds the link, which sends it on the
link. The API stores each event of a runner before it confirms it, so a
replica that stops loses no event. The sandbox worker of each API replica
starts, resumes, pauses and destroys the sandboxes, charges their time to the
pools, and destroys each sandbox that no agent branch holds, as
[Branch sandboxes](./cloud-branch-sandboxes.md#the-lifecycle-worker) says.

The diff read of a changed file does not wait in Postgres. The replica that
takes the read sends it to the replica that holds the link. That replica asks
the runner on the link and answers with the runner's reply.

## Turns

Each API replica runs the turn components. A projector turns the stored
runner events into the session log, in the order of each runner's events. A
dispatch pass starts the turns of the waiting messages when a sandbox runs or
a turn ends. The replicas share the turns, the waiting messages and a cursor
for each runner in Postgres.

Each replica also stops turns. A pass each minute stops each turn at the
2-hour cap, and ends each turn whose turn token expired. The model gateway
stops a turn whose Mokly credits are spent. The sandbox worker stops the turns
of a workspace whose session minutes are spent, and ends the turns of each
sandbox that ends.
The [turns contract](../protocol/cloud/agent-sessions-turns.md) holds the
requirements.

## The Model Gateway

The API serves the model gateway, the `runner-sidecar` gateway of
agent-runner, on a Kubernetes Service of its own. Mokly sends no stored
login into the sandbox, which holds a turn token instead. The gateway adds
the turn's login to each model request and meters the answers on Mokly
credits. An own endpoint that sends its key back in a successful answer can
still expose that key in the sandbox, an accepted risk of the
[model gateway](../protocol/cloud/model-gateway.md). Before it forwards a
request on Mokly credits, it holds the request's largest cost in the
database, so that the requests that run at once share the credits that are
left. Every API replica serves the gateway, and the replicas share the stored
logins and a record of each turn in the database. Each replica reads Mokly's
own Anthropic API key, which pays for Mokly credits, from the secret store of
its environment.

## GitHub Access

The API keeps each member's GitHub user token, encrypted. The model gateway is
the one place that refreshes a kept token, and it renews each kept token. The
user token never enters a sandbox.

In a turn, the runner's Git credential helper asks the API's own Git
credential route for a token, with the turn token. The route serves in front
of the gateway. It takes a fresh user token of the turn's starter from the
gateway, and GitHub makes from it a token for the repository of the branch
only. The API keeps that token, encrypted, for the rest of the turn. So the
agent commits and pushes with `git` and `gh`. Outside a turn, the sandbox has
no GitHub access.

A revoke loop of the API revokes each GitHub token that its turn no longer
keeps, and each GitHub token of a turn that ended or that a deletion removed.
It then deletes the token's record. Every API replica runs the route and the
loop, and the replicas share the kept tokens in the database.

When a member opens the pull request of an agent branch, the REST API asks the
model gateway, which it serves, for a fresh user token of the member.
The REST API then opens the pull request on GitHub with that token.

## The Panel And The Live Screens

The app shows the branch's sessions in the Agent tab of the viewer's right
panel. The session host of the catalogue server serves the branch's live
screens through the link, on a host of the catalogue domain for each agent
branch. The app's viewer follows that serve as a live source with credentials. The [agent sessions contract](../protocol/cloud/agent-sessions.md)
holds the requirements.

## Related Docs

- [Agent sessions](../protocol/cloud/agent-sessions.md),
  [Agent sessions: turns](../protocol/cloud/agent-sessions-turns.md),
  [Agent sessions: routes](../protocol/cloud/agent-sessions-routes.md),
  [Agent sessions: the pull request route](../protocol/cloud/agent-sessions-pull-request-route.md),
  [Agent sessions: diffs](../protocol/cloud/agent-sessions-diffs.md),
  [Branch sandboxes](../protocol/cloud/agent-sessions-sandbox.md), and the
  [session host](../protocol/cloud/catalogue-session-host.md).
- [Agent logins](../protocol/cloud/agent-logins.md),
  [Model gateway](../protocol/cloud/model-gateway.md),
  [Agent usage](../protocol/cloud/agent-usage.md) and
  [Agent credit holds](../protocol/cloud/agent-credit-holds.md).
- [GitHub sign-in](../protocol/cloud/github-sign-in.md) and
  [GitHub App requests](../protocol/cloud/github-app-requests.md).
