# Architecture: Public Components

Mokly Cloud is the hosted companion to the open-source `@mokly/mokly` mockup
catalogue CLI. This page describes the components of Mokly Cloud whose source
is public: the producer, the public site, the app, and the desktop app. It
also describes the three origins that they use, the public crates, the design
system, and the flows for publishing, viewing, sign-in and billing. The
server, its storage, its sandboxes, and its environments are private components. The
requirements at every boundary live in the
[protocol docs](../protocol/cloud/README.md).

## Components

| Component   | Runs as                                                                                                                                          | Repository | Responsibility                                                                                                                                                      |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Producer    | The `@mokly/mokly` CLI on a developer's computer, in the customer's CI or in a build sandbox                                                     | Public     | Signs a computer in with `mokly login`, builds the catalogue, compares it with its base, and publishes the export through the upload exchange                       |
| Public site | A static Astro build on Cloudflare Pages                                                                                                         | Public     | Marketing, documentation rendered from the installed Mokly package, changelog, and legal pages                                                                      |
| App         | The Expo web build, served as its static build or by its Node server, under the [serving rules](../protocol/cloud/web-app.md#builds-and-serving) | Public     | Account entry, onboarding, settings, and the viewer: the workspace `@mokly/viewer` with the cloud chrome in its slots                                               |
| Desktop app | An Electron shell for macOS and Linux, released from a public releases repository                                                                | Public     | Ships the app's web export, serves it from its own origin, and adds the window, browser sign-in as an OAuth client, the store of its refresh token, and the updater |

The Repository column names the repository that holds the source of each
component. The producer and the viewer are the open-source Mokly packages of
the public repository. The private repository uses them at the pin, one public
commit, not published releases. The cloud uses only their documented exports
and artifacts:
the build output and its ownership marker, the artifact inventory, the upload
envelope and exchange, and the catalogue index and entry details that the
viewer reads. A field or a behavior that the cloud needs lands first in the
Mokly protocol docs, as the
[repository boundary](../protocol/repository-layout.md#boundary) defines.

### The app

The app is a browser application. The viewer is the application: the
workspace `@mokly/viewer` owns Browse, Changes, and the catalogue tree, and
the app composes workspace and project switching, branch switching,
history, sharing, settings, and the account menu into the viewer's slots.
For presence, the app sends the reader's place, pointer, view and selection
on the live channel. It passes the other readers to the viewer's presence
props and to the people in its bar slot. The frame probe forwards the pointer
over each frame to the viewer.
Settings are panes of one dialog over the working page on desktop and
full-screen routes on mobile. The app also serves the approval page and the
code page of the OAuth server. The desktop app serves the same web export
from its own `mokly-app://desktop` origin, so the product opens without the
network. It signs in as the known OAuth client `mokly-desktop` and sends a
bearer token in place of the cookie. iOS and Android host the web build in a
web view with native chrome around it.

### The Panel And The Live Screens

The app shows the branch's sessions in the Agent tab of the viewer's right
panel. The session host of the catalogue server serves the branch's live
screens through the link, on a host of the catalogue domain for each agent
branch. The app's viewer follows that serve as a live source with credentials. The [agent sessions contract](../protocol/cloud/agent-sessions.md)
holds the requirements.

## Boundaries

### Three origins

| Origin                 | Hosts                                                                                                                                          | Serves                                                           |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Public origin          | `<domain>` in production                                                                                                                       | The site at its declared paths and the app at every other path   |
| Public origin, preview | `<label>.preview.<domain>` for the app of a pull request; the site preview keeps its own Pages alias                                           | The app at every path                                            |
| API origin             | `api.<domain>`; `<label>.preview.api.<domain>` in previews                                                                                     | The REST API, the live channel and the model gateway             |
| Catalogue origin       | `p-<publication id>.<catalogue domain>`, one host per publication; `s-<agent branch id>.<catalogue domain>`, one session host per agent branch | The publication's files, and the live screens of an agent branch |

Published catalogues are user-authored HTML, so they are served only from
the catalogue origin. The app and the API never serve publication files, and
the viewer loads screen frames and catalogue data from the catalogue origin.
The live screens of an agent branch are user content too, so a session host
on the catalogue domain serves them.
The API and the catalogue origins are reached directly. The desktop app's
page is cross-site to both, so they admit the desktop origin beside the app
origin only where the deployment enables the
desktop client. The API admits it without credentials, because the desktop
app sends bearer tokens. The catalogue server admits it with credentials
for its access cookie.

### Public crates

Rust crates carry their role in their suffix, and every cloud crate has the
`mkc-` prefix. The public `mkc-api-contract` holds the REST contract: the
operations, the data types, the error reasons, and the OpenAPI document writer.
The private API crate implements it.
The public contract crate's Rust types generate the OpenAPI document of the
REST API. The REST API serves exactly the document's operations. The app
generates its typed client from the document.
An `-interface` crate holds the traits, the data transfer objects, and the
error contract that cross a boundary.
`mkc-domain` is pure: typed identifiers, value types, validation, permissions, and the entry
path grammar. `mkc-mokly-contract` decodes and validates the producer's
artifacts within fixed limits and never touches HTTP, the database, or the
filesystem.

### Design system and mockups

The dogfood mockup catalogue under `docs/mockups` is the design
specification. The app, the catalogue, and the site import the same design
tokens and stylesheets from the tokens package, and both the mockups and the
app render the pinned `@firna/ui` controls through one theme mapping. The
viewer drawings compose the workspace open-source `@mokly/ui` parts, from which
the viewer renders its own shell. Mockups complete before the
matching product screens change.

## Data Flows

### Publishing

1. The producer runs `mokly publish`: by hand with the login that
   `mokly login` stored, in CI with an API key, or in a build sandbox with a
   build-scoped token. With a login or a key and no Plan URL, it first asks
   the API which project the checkout publishes to. It builds the catalogue
   and sends the plan: the upload envelope, the ownership marker, and the
   catalogue index, whose records carry the Changes against the branch's base.
2. The producer uploads the missing blobs by hash.
3. The producer completes the upload.

### Viewing

1. The browser requests the public origin. The private origin router sends a
   product path to the app on every host. On the production host it hands the
   site's paths to Pages.
2. The app resolves the readable address to a workspace, a project, and
   a selection, and reads branches, pull requests, history, and screens from
   the API. The web app uses the session cookie. The desktop app uses a
   bearer token.
3. The app reads the catalogue index and the entry details from the
   publication's host on the catalogue origin and passes them to the viewer.
   The viewer loads the screen frames from the same host. For a
   private project the app first obtains a one-use grant from the API, and the
   catalogue host exchanges it for its own cookie.
4. The viewer's chrome writes the selection back to the address, so a link
   or a browser history entry reopens the same view.

### Sign-In And Accounts

A reader signs in with a magic link or with GitHub OAuth. Either path
issues one session cookie. Browser mutations also carry a CSRF token.
The desktop app and the CLI sign in on the approval page in the browser, as
known clients of the API's OAuth server. The desktop app receives a one-use
code through the `mokly` scheme, and the CLI receives it on its loopback
listener or as a pasted code. Each exchanges the code for an access token and
a refresh token and sends the access token as a bearer. The desktop app's
GitHub setup opens on the web. Scripts and CI use API keys, which people
create in the settings dialog. A workspace connects a GitHub installation.
Its repositories become projects.

### Billing

An owner starts Stripe Checkout or the Portal from the settings dialog.

## Related Docs

- [Mokly artifact compatibility](../protocol/cloud/mokly-artifact-compatibility.md)
  and [Mockup catalogue](../protocol/cloud/mockups.md).
