# Architecture: Branch Sandboxes

Status: [Milestone 12](https://github.com/mokly-ai/mokly/blob/calummoore/adding-agents-panel-plan-brrd/plans/agents-panel.md#milestone-12-session-screens) adds the session host that sends their screen requests.

This page is part of the [architecture doc](./cloud.md). It describes the
branch sandbox, the worker that runs its lifecycle, and the flow of data across
its link to the API.

## The lifecycle worker

The API keeps one sandbox record for each sandbox of an agent branch: its
state, its setup step, its pending provider job, and one interval for each
period in which it ran. The API's routes insert, resume and read the records
inside their own transactions, and they never call the provider. Each API
process runs one sandbox worker, which does all the provider work:

| Component  | Responsibility                                                                                                                                              |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Jobs       | Claim the due create, resume, pause and destroy jobs of the records, up to a cap for each process, and run each with a lease that any replica can take over |
| Passes     | Each minute, pause idle sandboxes, settle sandboxes whose link stays offline, renew the provider timeout, and charge the sandbox time to the pools          |
| Reconciler | Every five minutes, destroy each provider sandbox that no record holds, and pause one that runs while its record is paused                                  |
| Provider   | A provider-neutral boundary over the E2B backend: create, check out, start `mokly connect`, install, resume, pause, inspect, destroy and list               |

A job writes a record only while the job is still the record's, so a route or
a pass that gives the record another job stops it. A job is re-entrant: a new
claim continues from the record's state, so the work of a replica that stops
goes on in another one. Every replica runs the passes, and each pause or end
checks the record again first, so two replicas never pause or end it twice.

A start crosses these boundaries in this order:

1. A route inserts the record with its create job and its first interval.
2. The worker creates the provider sandbox and applies the repository access
   rule. It mints a Contents read token at GitHub, and the provider checks out
   the branch with it.
3. The worker asks the API's connect service for a one-use code, and the
   provider starts `mokly connect` with it. The provider then installs the
   dependencies.
4. `mokly connect` exchanges the code and opens the link, as the next section
   says.
5. The worker reads the link's online state from the database, and the record
   runs.

The meter charges each interval through the billing entitlements of its
workspace, in the same transaction that moves the interval's charge mark. A
charge that leaves the workspace with no sandbox time pauses the workspace's
sandboxes in that transaction.

## The connect link

A branch sandbox holds the checkout of one branch for the agents panel. It
runs the MIT `mokly connect` command, which starts `mokly serve` for the
checkout and the agent runner. The API is the host side of the public
[connect link](../protocol/mokly-connect-link.md), and the
[connected machines](../protocol/cloud/connected-machines.md) contract defines
it. Data crosses the boundary in this order:

1. The API creates a one-use code when the worker starts `mokly connect`, and
   the provider passes it to the sandbox.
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
6. A runner command of any replica waits in Postgres until the end of its
   turn or of the sandbox record. A notice on the listening session of the
   live relay wakes the holding replica, which sends each waiting command on
   the runner channel. The holding replica stores each event of the runner in
   Postgres before it confirms the event.

The sandbox needs no open port. The API forwards no reader's cookies or
credential headers to the sandbox, and the sandbox sends screen requests only
to its own serve.
