# Architecture: The API

This page is part of the [architecture doc](./cloud.md). It describes the API
process, the services that own each record, the workers that the process runs,
and its composition root.

The API is one process. Its HTTP surface is the REST API that the app and
the producer call, and the model gateway of [agent sessions](./cloud-agents.md).
The API's Rust types generate the OpenAPI document of the REST API; the REST
API serves exactly the document's operations, and the app's typed client is
generated from it. Its services own the behavior of each
record: the account and platform services own users, workspaces,
projects, grants, slugs, and API keys; the authentication service owns magic
links, sessions, OAuth codes, logins and tokens, and rate limits. The
GitHub integration service
owns installations, repository state, and webhook deliveries; the
publication service owns upload attempts, ready publications, branch
aliases, access grants, retention, blob collection, the check outbox, and
cloud builds with their attempts, logs, and build-scoped tokens; the billing
service owns customers, subscriptions, seat commands, plan entitlements, and
the usage ledger of the agent pools with its overage reports; the agent
session service owns agent branches, their sessions and the sessions' events,
the branch sandbox records, and the agent logins.

The REST authorization check resolves a session cookie, OAuth access token
or API key to one identity with scopes. It checks the route's required
scope before the services check roles. See [Scopes](../protocol/cloud/scopes.md)
and [OAuth server](../protocol/cloud/oauth-server.md).

The same process runs the workers that drain the durable queues in the
database: the GitHub delivery worker that applies webhook deliveries, the
billing delivery worker that applies Stripe events, the seat reconciler
that keeps seat counts and Stripe quantities equal, and, when the overage
price passed its startup check, the overage worker that sends whole cents of
agent overage to the Stripe meter. With GitHub configured,
every replica also runs the check delivery loop that creates and updates the
`Mokly` check runs of publications and builds. With builds configured, every
replica also runs the build worker, which claims queued builds, runs each
attempt in a sandbox, and reconciles the environment's sandboxes. With branch
sandboxes and GitHub configured, every replica also runs the branch sandbox
worker of `mkc-agent-sandboxes`. It claims the provider jobs of the sandbox
records, runs the idle, lost, renewal and meter passes each minute, and
reconciles the branch sandbox inventory. A shutdown waits for it to give back
the claims of its jobs, as it waits for the build hand-off. Every
replica also runs the session title worker, which claims each session with no
title in the database and gives it its title once. With GitHub configured
and the key list of stored secrets set, every replica also runs the revoke
loop of the turns' GitHub tokens. The loop revokes each token that its turn
no longer keeps, and each token of a turn that ended or that a deletion
removed, and then deletes its record. Publication cleanup and
blob collection are workers behind the same traits; the API binary runs them as
a daily maintenance command in each stable environment, using only the database
and the file store.

The API binary is a composition root. It constructs the concrete adapters
(Postgres, the file store, the GitHub, Stripe, and Postmark clients, the E2B
sandbox runner of the builds and the E2B provider of the branch sandboxes, the
Anthropic title model, and the upload memory budget) and
injects them into the services as trait objects. A service never names an
adapter.

## Related Docs

- [REST API](../protocol/cloud/rest-api.md) and
  [Persistence boundaries](../protocol/cloud/persistence-boundaries.md).
- [Billing workers](../protocol/cloud/billing-workers.md),
  [Changes check](../protocol/cloud/changes-check.md) and
  [Cloud build runner](../protocol/cloud/cloud-build-runner.md).
- [Repository Rust workspace](../protocol/cloud/repository-rust-workspace.md).
