# Architecture

Status: The API stores agent branches and their sessions, serves their routes and serves the model gateway, but no branch has a sandbox and no session runs Claude yet. The [model gateway milestone](../../plans/agents-panel.md#milestone-8-model-gateway) adds Mokly credits and their meter to the gateway, the [session sandbox milestone](../../plans/agents-panel.md#milestone-9-session-sandbox) the branch sandbox, the [session screens milestone](../../plans/agents-panel.md#milestone-12-session-screens) the session host, the [agents panel milestone](../../plans/agents-panel.md#milestone-13-agents-panel) the panel, the [GitHub access milestone](../../plans/agents-panel.md#milestone-32-github-access-in-branch-sandboxes) the members' GitHub tokens in turns, and the [Mokly MCP server milestone](../../plans/agents-panel.md#milestone-33-the-mokly-mcp-server) the MCP server.

Mokly Cloud is the hosted companion to the open-source `@mokly/mokly` mockup
catalogue CLI. Teams author React mockups in their own repository; the cloud
publishes each branch's exported catalogue, hosts the viewer, posts a GitHub
check with the Changes count, can build the catalogue itself in a
one-shot sandbox, and runs an agent that changes a project's mockups on a
branch of its own, from the viewer. This doc describes the components, the
responsibility of each, the boundaries between them, and the flow of data
across those boundaries. It does not describe modules, files, or functions:
those live in each crate or package `README.md` under `### Key Code`. The
requirements at every boundary live in the
[protocol docs](../protocol/cloud/README.md).

## Components

| Component        | Runs as                                                                                                         | Responsibility                                                                                                              |
| ---------------- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Producer         | The `@mokly/mokly` CLI in the customer's CI or in a build sandbox                                               | Builds the catalogue, compares it with its base, and publishes the export through the upload exchange                       |
| Public site      | A static Astro build on Cloudflare Pages                                                                        | Marketing, documentation rendered from the installed Mokly package, changelog, and legal pages                              |
| Origin router    | A Cloudflare Worker on the public apex and preview hosts                                                        | Gives the site and the product one public origin and selects Pages or the app by path                                       |
| App              | The Expo web build, served by its own workload                                                                  | Account entry, onboarding, settings, and the viewer: the workspace `@mokly/viewer` with the cloud chrome in its slots       |
| Desktop app      | An Electron shell for macOS and Linux, released from a public releases repository                               | Ships the app's web export, serves it from its own origin, and adds the window, browser sign-in, and the updater            |
| API              | The `mkc-api` Rust binary                                                                                       | Accounts, sessions, workspaces, projects, GitHub integration, publication ingest, viewer reads, billing, and the workers    |
| Catalogue server | The `mkc-catalogue-server` Rust binary                                                                          | Serves a ready publication on that publication's own host, with exact bytes except the frame probe                          |
| Build sandbox    | A one-shot E2B sandbox per build attempt, from the environment's released build template                        | Checks out the head commit and runs the consumer's own `mokly publish` with a build-scoped token                            |
| Branch sandbox   | An E2B sandbox per agent branch, from the branch sandbox template, paused while idle                            | Runs `mokly connect` with the agent runner, Mokly serve, the Mokly MCP server, `git` and `gh` on the agent branch           |
| Database         | Postgres, one database per environment                                                                          | The platform, publication, GitHub, and billing records, and the durable queues the workers drain                            |
| Blob storage     | A GCS bucket per stable environment, a prefix of the shared preview bucket per PR preview, or a local directory | The content-addressed publication files, deduplicated within a project                                                      |
| Providers        | GitHub, Stripe, Postmark, E2B, Cloudflare, GCP, Anthropic                                                       | Identity and check runs, payments, email delivery, sandboxes, DNS and edge delivery, the cluster, cloud storage, and models |

The producer and the viewer are the open-source Mokly packages of this
repository, which the cloud uses from the workspace, not from published
releases. The cloud uses only their documented exports and artifacts:
the build output and its ownership marker, the artifact inventory, the upload
envelope and exchange, and the catalogue index and entry details that the
viewer reads. A field or a behavior that the cloud needs lands first in the
Mokly protocol docs, as the
[repository boundary](../protocol/repository-layout.md#boundary) defines.

### The API

The API is one process. Its HTTP surface is the REST API that the app and
the producer call, and the model gateway of [agent sessions](#agent-sessions).
The API's Rust types generate the OpenAPI document of the REST API; the REST
API serves exactly the document's operations, and the app's typed client is
generated from it. Its services own the behavior of each
record: the account and platform services own users, workspaces,
projects, grants, slugs, and publishing tokens; the authentication service
owns magic links, desktop grants, sessions, and rate limits; the GitHub integration service
owns installations, repository state, and webhook deliveries; the
publication service owns upload attempts, ready publications, branch
aliases, access grants, retention, blob collection, the check outbox, and
cloud builds with their attempts, logs, and build-scoped tokens; the billing
service owns customers, subscriptions, seat commands, plan entitlements, and
the usage ledger of the agent pools with its overage reports; the agent
session service owns agent branches, their sessions and the sessions' events,
and the agent logins.

The same process runs the workers that drain the durable queues in the
database: the GitHub delivery worker that applies webhook deliveries, the
billing delivery worker that applies Stripe events, the seat reconciler
that keeps seat counts and Stripe quantities equal, and, when the overage
price passed its startup check, the overage worker that sends whole cents of
agent overage to the Stripe meter. With GitHub configured,
every replica also runs the check delivery loop that creates and updates the
`Mokly` check runs of publications and builds. With builds configured, every
replica also runs the build worker, which claims queued builds, runs each
attempt in a sandbox, and reconciles the environment's sandboxes. Publication
cleanup and blob collection are workers behind the same traits; the API binary
runs them as a daily maintenance command in each stable environment, using
only the database and the file store.

The API binary is a composition root. It constructs the concrete adapters
(Postgres, the file store, the GitHub, Stripe, and Postmark clients, the E2B
sandbox runner, and the upload memory budget) and injects them into the
services as trait objects. A service never names an adapter.

### The live channel

The API also serves the live channel: one WebSocket for each project that a
member follows in the app, open only while a part of the app subscribes to it.
Each API replica runs a hub that holds its own
sockets and checks their access again while they stay open. The hubs share no
state. Postgres joins them through `LISTEN` and `NOTIFY` on two channels:

- Change notices. A trigger on each table with a notice kind sends a notice
  inside the write transaction, so every writer notifies. Postgres delivers
  the notice to every replica only after the commit. A notice names the
  changed record but carries no content. The app reads the change through the
  REST read of its kind, which keeps the access rule of that read.
- Client events. Each replica relays the client events of its sockets to the
  other replicas.

A replica that stops loses only its own sockets. Their readers reconnect to
another replica and read again. The
[live channel](../protocol/cloud/live-channel.md) holds the requirements.

### The catalogue server

The catalogue server reads a ready publication's file index from the database
and its bytes from blob storage, and serves them unchanged with the isolation
headers that the hosting contract requires. The one exception is the frame
probe, which it serves from its own deploy, as
[catalogue hosting](../protocol/cloud/catalogue-hosting.md#frame-probe) says. It evaluates no HTML and holds no
publication state of its own. Private publications are reached through a
one-use grant that the API issues and the catalogue host exchanges for its own
access cookie.

### The app

The app is a browser application. The viewer is the application: the
workspace `@mokly/viewer` owns Browse, Changes, and the catalogue tree, and
the app composes workspace and project switching, branch switching,
history, sharing, settings, and the account menu into the viewer's slots.
Settings are panes of one dialog over the working page on desktop and
full-screen routes on mobile. The desktop app serves the same web export
from its own `mokly-app://desktop` origin, so the product opens without the
network; iOS and Android host the web build in a web view with native chrome
around it.

### Agent sessions

An agent branch is a branch that Mokly makes from a member's first message.
Its branch sandbox runs `agent-runner` of the public
[`Firna-AI/agent-runner`](https://github.com/Firna-AI/agent-runner) repository
beside Mokly serve, the Mokly MCP server, `git` and `gh` on the agent branch.
Each session of the branch is a runner thread in that one sandbox.
`mokly connect`, the outbound link of the Mokly CLI that a separate plan
defines, carries the runner protocol and the branch's screen requests between
the sandbox and the API. A command that any API replica takes reaches the
runner of the branch's sandbox. The API serves the model gateway, the
`runner-sidecar` gateway of agent-runner, on a Kubernetes Service of its own:
the sandbox holds only a turn token, and the gateway adds the stored login to
each model request and meters the answers on Mokly credits. Every API replica
serves the gateway, and the replicas share the stored logins and a record of
each turn in the database. The API also
keeps each member's GitHub user token, and in a turn the runner's Git
credential helper gets the turn starter's token from the API, so the agent
commits and pushes with `git` and `gh`. Outside a turn, the sandbox has no
GitHub access. The app shows the branch's sessions in the Agent tab of the
viewer's right panel, and a session host on the catalogue domain serves the
branch's live screens through the link. A reconciler destroys each sandbox
that no agent branch holds. The
[agent sessions contract](../protocol/cloud/agent-sessions.md) holds the
requirements.

## Boundaries

### Three origins

| Origin           | Hosts                                                             | Serves                                                         |
| ---------------- | ----------------------------------------------------------------- | -------------------------------------------------------------- |
| Public origin    | `<domain>` in production; `<label>.preview.<domain>` in previews  | The site at its declared paths and the app at every other path |
| API origin       | `api.<domain>`; `<label>.preview.api.<domain>` in previews        | The REST API, the live channel and the model gateway           |
| Catalogue origin | `p-<publication id>.<catalogue domain>`, one host per publication | The publication's files                                        |

Published catalogues are user-authored HTML, so they are served only from
the catalogue origin. The app and the API never serve publication files, and
the viewer loads screen frames and catalogue data from the catalogue origin.
The live screens of an agent branch are user content too, so a session host
on the catalogue domain serves them.
The router sits in front of the public origin only: it passes the site's
declared paths to Pages and proxies every other path to the app workload,
and it holds no state. The API and the catalogue origins are reached
directly. The desktop app's page is cross-site to both, so they admit the
desktop origin beside the app origin only where the deployment enables the
desktop client.

### Crate layering

Rust crates carry their role in their suffix, and all but the two email
crates use the `mkc-` prefix.
An `-interface` crate holds the traits, the data transfer objects, and the
error contract that cross a boundary. An adapter crate implements one
interface against one provider: the Postgres store, the GCS and local file
stores, the GitHub client, the Stripe client, and the Postmark mailer. A
service crate (`mkc-auth`, `mkc-publications`, `mkc-billing`) depends on
interfaces, on `mkc-domain`, on `mkc-mokly-contract`, and on other service
crates, never on an adapter. `mkc-domain` is pure: typed identifiers, value types, validation, permissions, and the entry
path grammar. `mkc-mokly-contract` decodes and validates the producer's
artifacts within fixed limits and never touches HTTP, the database, or the
filesystem. `mkc-db` owns the migrations, the generated schema, and the
migration lock. The two binaries are the composition roots.

The dependency direction is one way: binaries depend on services and
adapters; services depend on interfaces, the domain, the artifact contract
crate, and other services;
adapters depend on interfaces, the domain, and the shared crates they wrap,
such as the migrations crate under the Postgres store and the generated
templates under the Postmark mailer; and the domain depends on nothing in
the Cargo workspace. Only the API crate maps the authentication, platform, and store
error contracts to HTTP, through the shared `rpc-error` envelope.

### Persistence

The store crates contain queries and row mappings only; a store never sends
mail, calls a provider, or orchestrates a workflow. Each table has one query
owner and one behavior owner, listed in
[Persistence boundaries](../protocol/cloud/persistence-boundaries.md). A write that
must be atomic runs as one serializable transaction whose callback holds
queries and policy only; hashing, clocks, identifier generation, and provider
calls happen outside it. A side effect such as an email is recorded during
the transaction and executed only after the commit, so a rolled-back write
sends nothing.

Blob storage is content addressed within a project: a file is one object per
project and hash, reference counted from the publication files that use it,
and marked durable in the database only after its bytes are stored. The
database is the index of blob storage, so the two are reset together.

### Design system and mockups

The dogfood mockup catalogue under `docs/mockups` is the design
specification. The app, the catalogue, and the site import the same design
tokens and stylesheets from the tokens package, and both the mockups and the
app render the pinned `@firna/ui` controls through one theme mapping. The
viewer drawings compose the workspace open-source `@mokly/ui` parts, from which
the viewer renders its own shell. Mockups complete before the
matching product screens change.

## Data Flows

[Data flows](./cloud-data-flows.md) describes how data crosses these
boundaries when the producer publishes, a reader views or signs in, an owner
pays, and a merge deploys.

## Environments

| Environment    | Public origin              | Database                  | Blob storage                  |
| -------------- | -------------------------- | ------------------------- | ----------------------------- |
| `production`   | `<domain>`                 | Cloud SQL                 | Its own bucket                |
| `main-preview` | `br-main.preview.<domain>` | Cloud SQL                 | Its own bucket                |
| `preview-pr-N` | `pr-N.preview.<domain>`    | Postgres in the namespace | A prefix in the shared bucket |

The [environment inventory](../ops/environment.md) records the concrete
resources, and [PR preview environments](../protocol/cloud/pr-preview-environments.md)
holds the preview lifecycle requirements.

## Related Docs

- [Repository layout](../protocol/cloud/repository-layout.md) and
  [Persistence boundaries](../protocol/cloud/persistence-boundaries.md).
- [Origin router](../protocol/cloud/origin-router.md),
  [Catalogue hosting](../protocol/cloud/catalogue-hosting.md), and
  [Viewer](../protocol/cloud/viewer.md).
- [Publication upload](../protocol/cloud/publication-upload.md),
  [Publication ingest](../protocol/cloud/publication-ingest.md),
  [Changes check](../protocol/cloud/changes-check.md), and
  [Retention](../protocol/cloud/retention.md).
- [Cloud builds](../protocol/cloud/cloud-builds.md),
  [Cloud build runner](../protocol/cloud/cloud-build-runner.md),
  [Cloud build sandbox](../protocol/cloud/cloud-build-sandbox.md), and
  [Cloud build API](../protocol/cloud/cloud-build-api.md).
- [Agent sessions](../protocol/cloud/agent-sessions.md),
  [Branch sandboxes](../protocol/cloud/agent-sessions-sandbox.md),
  [Names and tabs](../protocol/cloud/agent-sessions-names-and-tabs.md),
  [Agent logins](../protocol/cloud/agent-logins.md),
  [Model gateway](../protocol/cloud/model-gateway.md), and
  [Agent usage](../protocol/cloud/agent-usage.md).
- [REST API](../protocol/cloud/rest-api.md),
  [Live channel](../protocol/cloud/live-channel.md),
  [Platform model](../protocol/cloud/platform-model.md),
  [Authentication and sessions](../protocol/cloud/auth-sessions.md),
  [GitHub App](../protocol/cloud/github-app.md), [Email](../protocol/cloud/email.md), and
  [Billing](../protocol/cloud/billing.md).
- [Mokly artifact compatibility](../protocol/cloud/mokly-artifact-compatibility.md)
  and [Mockup catalogue](../protocol/cloud/mockups.md).
- [Infrastructure promotion](../protocol/cloud/infrastructure-promotion.md),
  [Foundation promotion](../protocol/cloud/foundation-promotion.md) and the
  [operations runbooks](../ops/README.md).
