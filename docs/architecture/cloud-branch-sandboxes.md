# Architecture: Branch Sandboxes

Status: The branch sandboxes are not built yet. [Milestone 9 of the agents panel plan](https://github.com/mokly-ai/mokly/blob/calummoore/adding-agents-panel-plan-brrd/plans/agents-panel.md#milestone-9-session-sandbox) starts them with a connect code, [Milestone 10](https://github.com/mokly-ai/mokly/blob/calummoore/adding-agents-panel-plan-brrd/plans/agents-panel.md#milestone-10-sessions-on-the-link) carries their agent sessions on the link, and [Milestone 12](https://github.com/mokly-ai/mokly/blob/calummoore/adding-agents-panel-plan-brrd/plans/agents-panel.md#milestone-12-session-screens) adds the session host that sends their screen requests.

This page is part of the [architecture doc](./cloud.md). It describes the
branch sandbox and the flow of data across its link to the API.

## The connect link

A branch sandbox holds the checkout of one branch for the agents panel. It
runs the MIT `mokly connect` command, which starts `mokly serve` for the
checkout and the agent runner. The API is the host side of the public
[connect link](../protocol/mokly-connect-link.md), and the
[connected machines](../protocol/cloud/connected-machines.md) contract defines
it. Data crosses the boundary in this order:

1. The API creates a one-use code when it starts a branch sandbox, and passes
   it to the sandbox.
2. `mokly connect` exchanges the code at the API for a link token, and opens
   one outbound WebSocket to the API with that token.
3. The socket carries one HTTP/2 connection, on which the API opens streams.
   The runner channel carries the runner protocol of every agent session of
   the branch. The status channel carries the states of serve and the branch.
   Each screen request goes to the serve of the sandbox.
4. The replica that holds the socket writes the online state of the link to
   the database. A trigger sends a live notice for each change of a link.
5. Another replica sends a screen request to the holding replica through an
   internal route that only pods reach. It finds that replica in the link
   record, and its address in the heartbeat record of that replica.

The sandbox needs no open port. The API forwards no reader's cookies or
credential headers to the sandbox, and the sandbox sends screen requests only
to its own serve.
