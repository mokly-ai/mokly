# Architecture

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

| Component        | Runs as                                                                                                         | Responsibility                                                                                                                                                                                                        |
| ---------------- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Producer         | The `@mokly/mokly` CLI on a developer's computer, in the customer's CI or in a build sandbox                    | Signs a computer in with `mokly login`, builds the catalogue, compares it with its base, and publishes the export through the upload exchange                                                                         |
| Public site      | A static Astro build on Cloudflare Pages                                                                        | Marketing, documentation rendered from the installed Mokly package, changelog, and legal pages                                                                                                                        |
| Origin router    | A Cloudflare Worker on the public apex and preview hosts                                                        | Gives the site and the product one public origin and selects Pages or the app by path                                                                                                                                 |
| App              | The Expo web build, served by its own workload                                                                  | Account entry, onboarding, settings, and the viewer: the workspace `@mokly/viewer` with the cloud chrome in its slots                                                                                                 |
| Desktop app      | An Electron shell for macOS and Linux, released from a public releases repository                               | Ships the app's web export, serves it from its own origin, and adds the window, browser sign-in as an OAuth client, the store of its refresh token, and the updater                                                   |
| API              | The `mkc-api` Rust binary                                                                                       | Accounts, sessions, the OAuth server, scopes and API keys, workspaces, projects, GitHub integration, publication ingest, viewer reads, billing, and the workers                                                       |
| Catalogue server | The `mkc-catalogue-server` Rust binary                                                                          | Serves a ready publication on that publication's own host, with exact bytes except the frame probe, and the live screens of each agent branch on its session host                                                     |
| Build sandbox    | A one-shot E2B sandbox per build attempt, from the environment's released build template                        | Checks out the head commit and runs the consumer's own `mokly publish` with a build-scoped token                                                                                                                      |
| Branch sandbox   | An E2B sandbox per agent branch, from the branch sandbox template, paused while idle                            | Runs `mokly connect` on the agent branch, which holds one outbound link to the API, serves the live screens with Mokly serve, and runs the agent sessions with the agent runner, the Mokly MCP server, `git` and `gh` |
| Database         | Postgres, one database per environment                                                                          | The platform, publication, GitHub, and billing records, and the durable queues the workers drain                                                                                                                      |
| Blob storage     | A GCS bucket per stable environment, a prefix of the shared preview bucket per PR preview, or a local directory | The content-addressed publication files, deduplicated within a project                                                                                                                                                |
| Providers        | GitHub, Stripe, Postmark, E2B, Cloudflare, GCP, Anthropic                                                       | Identity and check runs, payments, email delivery, sandboxes, DNS and edge delivery, the cluster, cloud storage, and models                                                                                           |

The producer and the viewer are the open-source Mokly packages of this
repository, which the cloud uses from the workspace, not from published
releases. The cloud uses only their documented exports and artifacts:
the build output and its ownership marker, the artifact inventory, the upload
envelope and exchange, and the catalogue index and entry details that the
viewer reads. A field or a behavior that the cloud needs lands first in the
Mokly protocol docs, as the
[repository boundary](../protocol/repository-layout.md#boundary) defines.

### The API

[The API](./cloud-api.md) describes the API process, the services that own
each record, the workers that it runs, and its composition root.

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

### The connect link

A branch sandbox runs `mokly connect` for the checkout of one branch. It holds
one outbound link to the API, which carries the agent sessions and the screen
requests of the branch. [Branch sandboxes](./cloud-branch-sandboxes.md)
describes the link and the flow of data across it.

### The catalogue server

The catalogue server reads a ready publication's file index from the database
and its bytes from blob storage, and serves them unchanged with the isolation
headers that the hosting contract requires. The one exception is the frame
probe, which it serves from its own deploy, as
[catalogue hosting](../protocol/cloud/catalogue-hosting.md#frame-probe) says. It evaluates no HTML and holds no
publication state of its own. Private publications are reached through a
one-use grant that the API issues and the catalogue host exchanges for its own
access cookie.

The catalogue server also runs the session host of each agent branch, on a
host of its own. The session host serves the live screens of the branch from
the serve in its branch sandbox. A screen grant of the API gives a reader the
host's own access cookie, and the session host checks member access on each
request. It reads the branch's sandbox, its current link and the replica that
holds that link from the database. It sends each screen request to that
replica's internal screen route, and it passes back an allowed part of the
answer. The [session host](../protocol/cloud/catalogue-session-host.md)
contract holds the requirements.

### The app

The app is a browser application. The viewer is the application: the
workspace `@mokly/viewer` owns Browse, Changes, and the catalogue tree, and
the app composes workspace and project switching, branch switching,
history, sharing, settings, and the account menu into the viewer's slots.
Settings are panes of one dialog over the working page on desktop and
full-screen routes on mobile. The app also serves the approval page and the
code page of the OAuth server. The desktop app serves the same web export
from its own `mokly-app://desktop` origin, so the product opens without the
network. It signs in as the known OAuth client `mokly-desktop` and sends a
bearer token in place of the cookie. iOS and Android host the web build in a
web view with native chrome around it.

### Agent sessions

[Agent sessions](./cloud-agents.md) describes the agent branches, their branch
sandboxes, the model gateway and the GitHub access of agent turns. The API
also calls Anthropic directly, with a title key of Mokly's own and outside the
model gateway, to name each session from its first message.

## Boundaries

### Three origins

| Origin           | Hosts                                                                                                                                          | Serves                                                           |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Public origin    | `<domain>` in production; `<label>.preview.<domain>` in previews                                                                               | The site at its declared paths and the app at every other path   |
| API origin       | `api.<domain>`; `<label>.preview.api.<domain>` in previews                                                                                     | The REST API, the live channel and the model gateway             |
| Catalogue origin | `p-<publication id>.<catalogue domain>`, one host per publication; `s-<agent branch id>.<catalogue domain>`, one session host per agent branch | The publication's files, and the live screens of an agent branch |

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
desktop client. The API admits it without credentials, because the desktop
app sends bearer tokens, and the catalogue server admits it with credentials
for its access cookie.

### Crate layering

Rust crates carry their role in their suffix, and all but the two email
crates use the `mkc-` prefix.
An `-interface` crate holds the traits, the data transfer objects, and the
error contract that cross a boundary. An adapter crate implements one
interface against one provider: the Postgres store, the GCS and local file
stores, the GitHub client, the Stripe client, and the Postmark mailer.
`mkc-build-sandbox` and `mkc-branch-sandbox` run the provider steps of the
build and branch sandboxes over the provider-neutral `sandbox-interface`.
`mkc-agent-sandboxes` uses the provider trait of `mkc-branch-sandbox`, and only
the API binary constructs the E2B backends. `mkc-session-host` holds the
screen access and the client of the internal screen route, which both
binaries use. A service crate
(`mkc-auth`, `mkc-publications`, `mkc-billing`, `mkc-agent-sandboxes`,
`mkc-session-host`) depends
on interfaces, on `mkc-domain`, on `mkc-mokly-contract`, and on other service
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
queries and policy only; provider calls happen outside it. A value that the
callback makes, such as an identifier, a digest or a time, does not leave the
database before the commit, so a retry may make a new one. The runner store
writes at READ COMMITTED under a row lock, as
[Atomic Work](../protocol/cloud/persistence-transactions.md#atomic-work) says.
A side effect such as an email is recorded during the transaction and executed
only after the commit, so a rolled-back write sends nothing.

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
  [Catalogue hosting](../protocol/cloud/catalogue-hosting.md),
  [Session host](../protocol/cloud/catalogue-session-host.md), and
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
  [Diffs](../protocol/cloud/agent-sessions-diffs.md),
  [Agent logins](../protocol/cloud/agent-logins.md),
  [Model gateway](../protocol/cloud/model-gateway.md),
  [Agent usage](../protocol/cloud/agent-usage.md), and
  [Agent credit holds](../protocol/cloud/agent-credit-holds.md).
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
