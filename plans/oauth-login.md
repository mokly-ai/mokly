# OAuth login and scoped API keys

Status: Active. On branch `calummoore/add-login-cli-browser-bnbo`, no pull
request yet. The pull request that completes the work deletes this plan, as
the `plans` skill says.

Today `mokly publish` needs an endpoint and an `mkc_` project token, which a
project admin creates in the app and a person copies into the shell. The app
shows no endpoint. The desktop app signs in through the browser with its own
desktop grant, which returns a session cookie.

This change adds an OAuth 2.1 authorization server to Mokly Cloud for known
clients only. `mokly login` opens the approval page in the browser, and the
CLI receives an access token and a refresh token that act as the user,
limited by scopes. The desktop app moves from its desktop grant to the same
OAuth server. Project tokens become project API keys, and people can also
create personal API keys. Browser sessions, OAuth tokens and API keys pass
one check point in the API, which checks the scope of the credential and then
the role of the user, so the cloud has one credential and scope system. The
change does not add third-party clients, client self-registration, OpenID
Connect, or a consent screen for unknown apps. The web app keeps its
`HttpOnly` session cookie.

Contract owners:

- [Catalogue upload v3](../docs/protocol/mokly-upload.md), for the CLI.
- [Terminal help](../docs/protocol/mokly-terminal-help.md).
- [Package boundary](../docs/architecture/package-boundary.md).
- [Authentication and sessions](../docs/protocol/cloud/auth-sessions.md).
- [Authentication callbacks](../docs/protocol/cloud/auth-callbacks.md).
- [Desktop sign-in](../docs/protocol/cloud/desktop-sign-in.md) and
  [Desktop application](../docs/protocol/cloud/desktop-app.md).
- [Live channel](../docs/protocol/cloud/live-channel.md).
- [Platform model](../docs/protocol/cloud/platform-model.md).
- [REST API](../docs/protocol/cloud/rest-api.md) and its reason catalogue.
- [Settings dialog](../docs/protocol/cloud/settings-dialog.md) and
  [Product copy](../docs/protocol/cloud/product-copy.md).
- The guides under `docs/guides/cli` and `docs/guides/ci`.

Replaced ways:

- Project tokens → project API keys. Consumers: the `project_tokens` table
  and its store code in `mkc-store-pg`, `crates/mkc-api/src/platform/tokens.rs`,
  the routes `/v1/projects/{projectId}/tokens`, the upload credential parser
  in `crates/mkc-publications/src/upload_authorization.rs`, the tokens pane of
  the settings dialog in `packages/app`, the tokens mockups under
  `docs/mockups/src/screens/product/settings/tokens-*.tsx`, the preview seed,
  the platform docs and the CI guides. Moved in Milestones 4 and 7. Deleted in
  Milestone 4 for the backend and Milestone 7 for the pane.
- Desktop grants → OAuth with the known client `mokly-desktop`. Consumers:
  `crates/mkc-api/src/desktop_grant_*.rs`,
  `crates/mkc-api/src/contract/account/desktop_grant.rs`, the desktop grant
  code of `mkc-auth` and `mkc-store-pg` and its table, the
  `/connect/desktop` page and the desktop landing in `packages/app`,
  `packages/desktop/src/handoff.ts`, the connect-desktop mockup, the desktop
  sign-in tests, and the docs that the contract owners list. Moved in
  Milestone 9. Deleted in Milestone 10.
- The desktop session cookie with `SameSite=None` → bearer tokens on the
  desktop. Consumers: the cookie code of `mkc-api`, the CORS credential rule
  for the desktop origin, and `auth-sessions.md`. Deleted in Milestone 10.

## Decisions

Cal answered these in the brainstorm of this workspace. Its notes are in
`.context/cli-browser-login/`. The item numbers are the numbers of the
brainstorm.

1. **How the CLI gets the right to publish.** 2026-12-10. Chosen: **D**, an
   OAuth server in Mokly Cloud, with the CLI as a standard OAuth client.
   Rejected: **A**, a project token per computer, because only admins could
   log in and the token outlives its owner. **B**, our own personal CLI login,
   because a standard server serves more clients. **C**, a browser approval
   for each publish, because scripts cannot use it.
2. **What one login may do.** 2026-12-11. Chosen: **G**, Cal's option: the
   login acts as the user, limited by scopes, and the cloud and API keys use
   the same login and scopes, so there is one system. Rejected: logins for
   one project (**A**, **B**, **C**, **F**), every project with `publish`
   only (**D**), and account scopes without one shared system (**E**).
3. **A browser on another machine.** 2026-12-11. Chosen: **B**, the loopback
   redirect plus a pasted code. Rejected: **A**, loopback only, because remote
   machines get no login. **C**, the device grant, because a phishing link
   can make a person approve an attacker's CLI.
4. **Where the CLI keeps a login.** 2026-12-11. Chosen: **B**, the Keychain
   on macOS and the Credential Manager on Windows, with a file of mode `0600`
   on Linux and when the store refuses. Rejected: **A**, the file only, and
   **C**, a memory-only helper process.
5. **How `mokly login` finds the server.** 2026-12-11. Chosen: **B**, the CLI
   uses `https://api.mokly.ai` when no `--endpoint` or `MOKLY_ENDPOINT` is
   set. Rejected: **A**, a required endpoint, and **C**, a field in
   `mokly.config.json`.
6. **Which apps log in.** 2026-12-10. Chosen: **B**, Mokly's own known
   clients in a list. This plan adds `mokly-cli` and `mokly-desktop`.
   Rejected: **A**, the CLI only, and **C**, self-registered third-party
   clients.
7. **Build or adopt the server.** 2026-12-11. Chosen: **A**, our own code in
   `mkc-auth` and `mkc-api`. Rejected: **B**, Ory Hydra, and **C**, a hosted
   provider, because each adds infrastructure for the few parts that known
   clients need.
8. **A CI token command.** 2026-12-11. Chosen: **A**, none. A token in
   `MOKLY_TOKEN` always wins, and CI sets an API key there. Rejected: **B**,
   `mokly login --print-token`.
9. **What "the same login in the cloud" covers.** 2026-12-11. Chosen: **B**:
   one scope model for every credential, and the desktop app becomes a known
   OAuth client in place of its desktop grant. The web app keeps cookies.
   Rejected: **A**, the desktop app keeps its grant, and **C**, tokens in the
   web app too, because page scripts could read them.
10. **API key owners.** 2026-12-11. Chosen: **C**, one key system with two
    owners. A personal key acts as its user. A project key acts for one
    project. Today's project tokens become project keys with `publish`.
    Rejected: **A**, scoped project tokens only, and **B**, personal keys
    only, because CI then breaks when a person leaves.
11. **The first scopes.** 2026-12-11. Chosen: **B**, a read and a write scope
    for each area. Rejected: **A**, three broad scopes, and **C**, `publish`
    and `read` only.
12. **How long a login lasts.** 2026-12-11. Chosen: **A** with Cal's limit:
    the refresh token ends after 30 days without use, and every login ends at
    the latest 12 months after **Allow**. Rejected: **C**, no end, and **F**,
    a fixed 30-day end.

## Design

Each item is my call of 2026-12-11 unless it says otherwise.

### Scopes and the check point

- **One check point.** The dispatcher checks availability before it validates
  the credential headers. The request authorization step resolves the credential to one identity:
  the user, or the project of a project key, the credential kind, and its
  scopes. Each route names exactly one scope in an exhaustive `match`, so a
  new route cannot compile without one. A credential without that scope gets
  403 `scope-missing`. The role checks of the services stay as they are.
  Reason: the API already has one place that resolves the caller.
- **The scope list.** `account:read`, `account:write`, `workspaces:read`,
  `workspaces:write`, `members:read`, `members:write`, `projects:read`,
  `projects:write`, `publications:read`, `publish`, `builds:read`,
  `builds:write`, `reviews:read`, `reviews:write`, `github:read`,
  `github:write`, `billing:read`, `billing:write`, `keys:read`, `keys:write`.
  `publish` covers the plan, blob and completion routes. Milestone 3 maps
  every route of `docs/api/openapi.json` and records the table in the scope
  protocol doc. Reason: decision 11 B, with the areas of the current routes.
- **Credential-only routes.** The auth exchanges, `/v1/session`, the OAuth
  routes and the anonymous routes name no scope, because they are not reached
  through a scope.
- **What each credential holds.** A browser session holds every scope. An
  OAuth login holds the scopes that the person approved, within the scopes
  that its client may ask for. A personal key holds the scopes chosen at
  creation, except `keys:write`. A project key may hold only `publish`,
  `publications:read`, `projects:read`, `builds:read` and `builds:write`, for
  its own project. Reason: a token never creates tokens, so a leaked key
  cannot make itself permanent.
- **No CSRF for bearer credentials.** A request with `Authorization: Bearer`
  needs no CSRF token and no admitted Origin, because the browser never sends
  it by itself. A request that carries both a cookie and a bearer is refused
  with 400 `validation-failed`.

### OAuth server

- **Known clients** are a static list in `mkc-auth`, not a table, because no
  route registers clients:
  - `mokly-cli`: redirect `http://127.0.0.1:{any port}/callback`, as RFC 8252
    allows, or the app page `/oauth/code`. It may ask for every scope except
    `keys:write`.
  - `mokly-desktop`: redirect `mokly://auth/desktop/callback`. It may ask for
    every scope, because the desktop app is the full product.
- **Routes.** The discovery document `GET /.well-known/oauth-authorization-server`
  on the API origin (RFC 8414). The approval page `/oauth/authorize` on the
  app origin. `POST /v1/oauth/authorizations` with the session and its CSRF
  token issues a code after **Allow**. `POST /v1/oauth/token` accepts the
  `authorization_code` and `refresh_token` grants, form-encoded, for public
  clients with PKCE `S256` only. `POST /v1/oauth/revoke` follows RFC 7009.
  Errors use the OAuth error shape on the token and revoke routes.
- **Codes** are single use, expire after 5 minutes, and bind the user, the
  client, the redirect URI, the challenge and the scopes, as desktop grants
  do now. The API stores only their SHA-256.
- **Tokens.** An access token is `mka_` plus 64 lowercase hex digits and
  lasts 1 hour. A refresh token is `mkr_` plus 64 lowercase hex digits. The
  API stores only SHA-256 digests. Opaque tokens, not JWTs, so a revoke takes
  effect at once and the API keeps one hashing rule for every secret.
- **Logins.** Each approval creates one login: user, client, scopes, device
  label, creation time, last use, the 12-month end, and the revoke time. Each
  refresh rotates the refresh token. A refresh token used a second time
  revokes the login. A refresh token unused for 30 days, and every token of a
  login past its 12-month end, are refused (decision 12). A lost membership
  takes effect through the role checks at once.
- **The device label** is a name that the CLI sends. It is a label in lists
  only, never proof of anything.
- **Rate limits.** The authorization, token and revoke routes use the
  persistent windows of `crates/mkc-store-pg/src/rate_limit.rs`: 20 attempts
  for each peer IP in 60 seconds, as desktop grants have now.
- **Pruning.** The authentication pruning job removes codes and logins on
  the magic-link retention after their end.

### API keys

- One `api_keys` table replaces `project_tokens`. A key has a name, an owner
  that is a user or a project, scopes, an optional list of projects for a
  personal key, an optional end, creation and last-use times, and a revoke
  time. Keys keep the `mkc_` format, so the migration moves each project
  token in place with the scope `publish` and no end.
- Any signed-in user creates personal keys for themselves under
  `/v1/account/api-keys`. Project admins create project keys under
  `/v1/projects/{projectId}/api-keys`, which replaces `/tokens`. Both need
  `keys:write`, so only a browser session or the desktop app creates keys.
- The creator picks the end: 30, 90 or 365 days, or none. The default is 90
  days.
- The upload routes resolve `mkc_`, `mka_` and `mkb_` bearers through the
  check point. Build grants keep their own table and scope, because a build
  sandbox is not a user.

### The CLI

- A new MIT crate, `mokly-login`, holds the discovery client, PKCE, the
  loopback listener, the token client, the refresh, and the store. It names
  no cloud code, so a self-hosted receiver can run any OAuth server that
  serves the discovery document.
- `mokly login` reads `--endpoint` or `MOKLY_ENDPOINT`, or else
  `https://api.mokly.ai`, and reads the discovery document from that origin.
  It asks for `projects:read`, `publications:read` and `publish` by default,
  and `--scope` asks for others. It opens the browser with the loopback
  redirect. When no browser can open, or with `--no-browser`, it prints the
  address with the `/oauth/code` redirect and reads the pasted code without
  echo (decision 3).
- `mokly logout` revokes the login on the server and deletes it locally.
  `mokly login --status` prints the account, the receiver, the scopes and the
  end of the login, never a secret.
- The store keeps one entry for each receiver origin. It uses the `keyring`
  crate with only its `apple-native` and `windows-native` features. Linux
  always uses the file `mokly/credentials.json` in the user's config folder,
  mode `0600`, written atomically. Reason: decision 4 B, and the Linux secret
  service backend adds a D-Bus library against the native runtime floors.
  The `dependencies` skill checks the crate before it lands.
- `publish` takes its credential in this order: `--token`, `MOKLY_TOKEN`,
  then the stored login for the receiver. It ignores the stored login when
  `CI` is set. A stored login refreshes before the build, so a long build
  does not end in a refused upload.
- With a stored login, a personal key or a project key, `publish` no longer
  needs the full Plan URL. It sends the repository identity and the config
  path of the checkout to `GET /v1/publish-targets`, which answers with the
  projects that this credential may publish to. One match is used. Several
  matches need `--project {slug}`. A full Plan URL in `--endpoint` still
  works, so self-hosted receivers and existing CI keep working.
- With no credential, `publish` fails as today, and its line adds
  `Run mokly login`. It never opens a browser by itself.
- The redactor also gets every stored token. No child process receives one.

### The desktop app

- The entry screen keeps **Continue in browser**. The browser opens
  `/oauth/authorize` for the client `mokly-desktop`, which replaces
  `/connect/desktop`. The `mokly://` return carries the code, and the landing
  exchanges it with the verifier at `POST /v1/oauth/token`.
- The shell's main process keeps the refresh token with Electron
  `safeStorage` and refreshes it. The renderer holds the access token in
  memory only and gets it through the preload bridge. The app's API client
  sends `Authorization: Bearer` on the desktop and the cookie on the web.
- The live channel accepts a bearer from the desktop as a second
  `Sec-WebSocket-Protocol` value, `mokly.bearer.{token}`, beside
  `mokly.live.v1`, and it answers with `mokly.live.v1` only. Reason: a
  browser socket cannot set `Authorization`, and a query credential would
  reach access logs.
- CORS keeps credentials for the app origin. The desktop origin gets CORS
  without credentials, because it sends bearer tokens.

### Calls from the mockups

The mockups of Milestone 1 raised these questions. Each item is my call of
2026-12-11, unless it says that it waits for Cal.

- **The end of the CLI flow.** After **Allow**, the browser leaves the app
  for the CLI's loopback listener. The listener answers with its own small
  page that sends the person back to the terminal. The app draws no done
  state for the CLI. The desktop client keeps its done state. Reason: the
  CLI then needs no cloud address, and it works with any OAuth server.
  Rejected: a redirect from the listener back to the app, and a Mokly-only
  discovery field, because each ties `mokly-login` to Mokly Cloud.
- **Refusals reach the client.** The approval page sends each request error
  back to a valid redirect, as RFC 6749 says. It shows its invalid state only
  for an unknown client or an unknown redirect. A quiet **Cancel** returns
  `access_denied`. Reason: a waiting CLI then stops at once and can say why.
- **The device label stays out of the approval page.** The page shows only
  facts that the server knows: the account, the client and the scopes. The
  device label shows only in Signed-in apps, as the design above says.
  Reason: a client chooses its label, so a phishing link could show the
  person's own computer name where the person decides.
- **The desktop app sends a device label,** the computer's name, so that a
  person can tell two computers apart in Signed-in apps.
- **The projects of a personal key** use the Firna `ComboboxMultiSelect`,
  registered in the catalogue and in `shared-controls.md`. Reason: it scales
  to large workspaces, and the app can use the same control. Rejected: one
  switch for each project, which gets long, and one project only, which drops
  the limit to several projects.
- **The current sign-in.** Signed-in apps marks the login of the calling
  credential as **This app**. Revoking it warns that this app signs out. The
  API returns a `current` flag on the login of the calling token.
- **What leads the CLI project page.** Waits for Cal: item 13.
- **The legal text names publishing tokens.** Waits for Cal: item 14.

### Calls from the documentation

The protocol docs of Milestone 2 raised these questions. Each item is my call
of 2026-12-11, unless it says that it waits for Cal.

- **Who publishes with their own credential.** Owners, admins and members of
  the project, as for a build request, which also publishes. Reviewers may
  not. Reason: the same rule as builds, and decision 1 rejected a login for
  admins only.
- **A project key's rights** come from its scopes alone, inside its own
  project. It passes no role check. Reason: the plan already limits it to
  five scopes on one project, as build grants authorize with no role.
- **Who sees a project's API keys.** Waits for Cal: item 15.
- **Signed-in apps routes.** `GET /v1/account/logins` with `keys:read`, and
  `DELETE /v1/account/logins/{loginId}` with `keys:write`. Reason: a login is
  a credential like a key, so a leaked CLI token cannot revoke other logins.
- **`/v1/session` with a bearer.** `GET` answers a bearer with the user and
  workspace IDs and no CSRF token. `POST` and `DELETE` refuse a bearer with
  `validation-failed`. Reason: one read for both kinds of client.
- **What `mokly login --status` reads.** The token answer carries optional
  extra fields for the account and the end of the login, as RFC 6749 allows.
  The CLI prints them when they are present. Reason: no extra call, and no
  Mokly-only route in the CLI.
- **The device label** is the extra query parameter `device_label` of the
  authorization request. The server removes control characters and cuts it
  to 100 UTF-8 bytes, as for the `mokly connect` machine label.
- **The publish-target answer** is `{targets: [{workspaceSlug, projectSlug,
planUrl}]}`. `--project` takes `{workspace}/{project}`, or a project slug
  that is unique in the answer. It needs the `publish` scope.
- **`--scope`** adds to the default scopes, separated by commas. Reason: a
  person who asks for more still wants to publish, and commas need no shell
  quotes.
- **The approval page knows the clients** from a generated fixture of the
  known clients that `mkc-auth` and the app both read, as the desktop origin
  fixture is shared. It adds no route.
- **The code page** removes the code from its address before its router
  starts, as the sign-in landings do.
- **OAuth details that the RFCs leave open.** A code is 64 lowercase hex
  digits, as desktop grants are. A request without `scope` gets
  `invalid_scope`. A 429 on the token and revoke routes answers
  `{"error": "temporarily_unavailable"}` with `Retry-After`. A refused bearer
  request carries no `WWW-Authenticate`.
- **CLI failures** get their own codes in the terminal error table, such as
  `login-failed` and `publish-target-invalid`. `logout` warns and still
  deletes the local login when the revoke fails.
- **Last use.** A login records its last code exchange or refresh. On the
  upload routes, a key keeps the rule of project tokens: its last use changes
  only on a ready commit or a plan replay. On every other route, a key records
  its use at most once every five minutes, as session activity does. Reason:
  the upload rule is on `origin/main`, and this keeps it.
- **Catalogue access grants.** A grant stays bound to a user. Its issue
  accepts the session, an OAuth login or a personal key with
  `publications:read`, and refuses a project key with `permission-denied`.
  Reason: the desktop app sends a bearer after Milestone 9 and still opens
  private catalogues.
- **GitHub setup routes take only a session.** `POST /v1/github/connection`,
  `POST /v1/github/installations` and `POST /v1/github/installations/callback`
  tie their flow record to the browser session, because the flow sends the
  browser to GitHub and back. A bearer gets 403 `permission-denied`, the
  answer for a valid credential that a route does not accept. Reason:
  `unauthenticated` means a missing or ended credential.
- **A desktop without encryption.** When Electron `safeStorage` cannot
  encrypt, as on a Linux desktop with no secret service, the shell keeps the
  refresh token in memory only, and the sign-in lasts until the app quits.
  Reason: the shell never writes a refresh token that it cannot encrypt, and
  the window stays usable.
- **Rollout compatibility.** Review finding 19, 2026-12-12: the previous
  release must keep working on the new schema during a rollout and after a
  rollback. So `project_tokens` stays as a view over `api_keys`, and
  `desktop_grants` stays as a table. The follow-up item
  `plans/follow-ups/drop-rollout-compatibility-tables.md` drops both after
  a later release deploys.
- **Scopes of the agents panel routes.** 2026-12-12, at the merge of
  `origin/main` with the agents panel. Decision 11 gives each area a read and
  a write scope, so the agents panel is one new area, Agents, with
  `agents:read` and `agents:write`. Reads of agent branches, sessions,
  events, diffs, start branches and agent logins need `agents:read`. Every
  other agent route, agent logins included, needs `agents:write`. A project
  key cannot hold either scope. The workspace agent-login writes act on the
  whole workspace, so a key with a project list cannot use them. The agent
  overage limit is a billing write. Reason: existing scopes keep their
  meaning, and agent access needs its own grant. Rejected: folding agent
  routes into Account, Workspaces and Projects, because a `projects:read`
  key would then read agent logs and diffs.
- **The reason catalogue test.** `rest-api.md` names `scope-missing` before
  the code does, so the reason catalogue test of `mkc-api` fails until
  Milestone 3 adds the reason. Milestone 3 follows at once.

### Round 2 review choices

On 2026-12-12, the review fix brief chose the source-table lock, explicit
OpenAPI reasons, scope-based live notice delivery, and availability before
credential header refusals. It also chose a one-second grace period for the
browser opener and a separate Unix process group. The follow-up about
OpenAPI scope reasons records the choice that still needs a decision.

## Dependency record

The 2026-12-12 review measured the normal and build graphs with
`crate-growth.sh origin/main`. The merge base was `51f6b6d9b`.

### Login crate

- **Dependency:** The private workspace crate `mokly-login` 0.14.0. The
  root manifest defines the path and `mokly-cli` declares it as a normal
  dependency.
- **Need:** Share the receiver login, token exchange and credential store
  behind a CLI interface. The CLI owns the terminal interaction.
- **Candidates:** Put the client and store directly in `mokly-cli`. A
  library lets the login flow and storage run with test doubles.
- **Signals:** Workspace code. There is no registry release or maintainer
  outside this repository.
- **Brings:** The new crate builds 117 packages on Linux and 120 on macOS
  and Windows. The Linux x64 CLI moves from 440 to 441 packages and Linux
  ARM64 from 439 to 440. `mokly-login` is the only addition on Linux.
  The Keyring record gives the net changes on macOS and Windows. The login
  crate uses the CLI's existing bundled AWS-LC C library for TLS.
- **Artifact needs:** The native stores listed under Keyring. Linux uses
  an operating-system file and has the same native runtime floor.
- **Licence:** MIT for `mokly-login`. The reused-dependencies record gives
  the obligations for the TLS code and root certificates.
- **Consumers inherit:** The workspace Rust toolchain and the login
  dependencies. The crate is private to the workspace.

### Reused Rust dependencies

- **Dependency:** Direct declarations that use the same locked releases as
  an existing shipped build. The table gives the declared version floors
  and features.

  | Crate         | Direct dependency             | Declared features                                                                                                     | Use                                                         |
  | ------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
  | `mkc-auth`    | `serde` 1.0.229               | `derive`, defaults off                                                                                                | Serialize the registered OAuth client table.                |
  | `mkc-auth`    | `serde_json` 1.0.151, dev     | `std`, defaults off                                                                                                   | Generate and verify the client fixture.                     |
  | `mokly-login` | `async-trait` 0.1.92          | None                                                                                                                  | Use the browser, store, and HTTP interfaces through traits. |
  | `mokly-login` | `base64` 0.23.1               | `alloc`, defaults off                                                                                                 | Encode OAuth state and PKCE values.                         |
  | `mokly-login` | `http-body-util` 0.1.5        | None                                                                                                                  | Send the loopback callback body.                            |
  | `mokly-login` | `hyper` 1.12.0                | `http1`, `server`                                                                                                     | Serve the loopback callback.                                |
  | `mokly-login` | `hyper-util` 0.1.21           | `tokio`                                                                                                               | Run Hyper on the Tokio listener.                            |
  | `mokly-login` | `rand` 0.10.3                 | Default `std`, `std_rng`, `sys_rng`, `thread_rng`                                                                     | Draw random OAuth values from the OS.                       |
  | `mokly-login` | `reqwest` 0.13.5              | `rustls`, defaults off                                                                                                | Send OAuth requests with the existing TLS stack.            |
  | `mokly-login` | `serde` 1.0.229               | `std`, `derive`                                                                                                       | Decode OAuth replies and read and write stored logins.      |
  | `mokly-login` | `serde_json` 1.0.154          | `std`                                                                                                                 | Read JSON replies and stream the file store.                |
  | `mokly-login` | `sha2` 0.11.1                 | Default `alloc`, `oid`                                                                                                | Calculate the PKCE S256 challenge.                          |
  | `mokly-login` | `tempfile` 3.27.0             | Default `getrandom`                                                                                                   | Stage a private replacement file.                           |
  | `mokly-login` | `thiserror` 2.0.21            | `std`                                                                                                                 | Define errors that the CLI can report.                      |
  | `mokly-login` | `tokio` 1.53.3                | `macros`, `net`, `rt`, `sync`, `time`                                                                                 | Run the callback and coordinate store access.               |
  | `mokly-login` | `tokio` 1.53.3, dev           | `io-util`                                                                                                             | Read and write callback test streams.                       |
  | `mokly-login` | `url` 2.5.8                   | `std`                                                                                                                 | Check endpoints and encode form and query fields.           |
  | `mokly-login` | `webpki-root-certs` 1.0.10    | None                                                                                                                  | Use the Mozilla trust roots of the upload client.           |
  | `mokly-cli`   | `windows-sys` 0.61.2, Windows | `Win32_Foundation`, `Win32_System_WindowsProgramming`, `Win32_UI_Shell`, `Win32_UI_WindowsAndMessaging`, defaults off | Open the default browser and read the computer name.        |

- **Need:** Use the existing HTTP, TLS, JSON, async and OS stacks for
  receiver login and the registered client table. The standard library
  supplies no HTTPS client, JSON codec, PKCE hash or Windows shell binding.
- **Candidates:** A second HTTP, TLS or JSON stack adds packages for work
  these releases already do. Hand-written Windows bindings duplicate the
  existing binding crate. `base64` 0.22.1 can encode PKCE, but 0.23.1 is
  already in the Windows CLI through `reqwest`. Unix still uses 0.22.1
  through other crates. Both versions use the same upstream maintainers.
- **Signals:** Each release is already locked and built by a shipped
  artifact. Crates.io links `base64` to `marshallpierce/rust-base64` and
  lists Marshall Pierce and Alice Maz as owners. Version 0.23.1 shipped
  on 2026-08-04, with the last upstream commit on 2026-11-19. On 2026-12-12
  the registry showed 192 million downloads for 0.23.1, 850 million for
  0.22.1, and about 23,600 reverse dependencies for the crate. GitHub showed
  746 stars. Neither release is yanked. RustSec lists one advisory,
  RUSTSEC-2017-0004, fixed since 0.5.2. The 0.22.1 release shipped on
  2024-04-30. See the [registry](https://crates.io/crates/base64) and
  [source](https://github.com/marshallpierce/rust-base64).
- **Brings:** The normal and build graph of `mkc-auth` stays at 62 packages
  on Linux x64. Its `serde_json` declaration is for development targets.
  Every reused crate, including `windows-sys` 0.61.2, was already in the
  shipped platform graph that uses it. The CLI retains the bundled AWS-LC
  provider that `reqwest` uses through Rustls.
- **Artifact needs:** The Windows browser and host name use `shell32.dll`
  and `kernel32.dll` from Windows. These fit the native runtime floor.
- **Licence:** The reused code crates offer MIT. The existing Mozilla
  trust roots use CDLA-Permissive-2.0. The existing
  bundled AWS-LC uses Apache-2.0, ISC, MIT and BSD-3-Clause. Distribution
  requires the applicable licence texts. The existing
  [native binary notices item](./follow-ups/native-binary-notices-hand-kept.md)
  tracks the packaging work.
- **Consumers inherit:** The declared features in the table. `base64`
  0.23.1 requires Rust 1.71, and 0.22.1 requires 1.48. The workspace
  already requires Rust 1.98.1.

### Keyring

- **Dependency:** Rust crate `keyring` 3.6.3 in `mokly-login` on macOS and
  Windows. It enables only `apple-native` and `windows-native`, with
  defaults off.
- **Need:** Save receiver credentials in Keychain or Credential Manager.
  The Rust standard library and the existing Mokly crates have no store API.
- **Candidates:** Keyring 4.2.0 uses a new API and defaults to a Linux D-Bus
  backend. Direct platform calls would need separate credential-store logic.
- **Signals:** Crates.io links to the Open Source Cooperative repository.
  Version 3.6.3 shipped on 2025-07-27 and was not yanked at review time.
  The latest repository commit at review time was 2026-11-30. The review
  recorded 48.3 million downloads, 790 stars, and no local RustSec advisory
  for `keyring`. Its `security-framework` dependency is past the 2017 fix.
- **Brings:** The macOS x64 CLI moves from 443 to 445 packages and ARM64
  from 442 to 444, with `mokly-login` and `keyring`. Windows x64 moves from
  415 to 418, with both crates and `byteorder` 1.5.0. Keyring adds no Linux
  package. Its macOS wrapper uses `security-framework` and CoreFoundation.
  Its Windows wrapper uses the existing `windows-sys`, `windows-targets`,
  `windows_x86_64_msvc`, `log`, and `zeroize`.
- **Artifact needs:** Keyring links system Security and CoreFoundation on
  macOS and `advapi32.dll` on Windows. These libraries fit the native
  runtime floors. The Linux x64 debug build kept its four shared libraries.
  Its highest GLIBC symbol version stayed at 2.39. The packed release
  binaries still need inspection.
- **Licence:** Keyring, its native bindings, log, and zeroize offer MIT or
  Apache-2.0. Byteorder offers MIT or the Unlicense. The native APIs use
  system libraries. Keyring adds no bundled C code or new C notices.
- **Consumers inherit:** Keyring requires Rust 1.75. The workspace already
  requires Rust 1.98.1. Its extra older Security Framework lock entry applies
  to iOS, which Mokly does not ship.

## Milestone 1: Mockups

Tags: mockup

Depends on: none

Draw every screen that changes, in the cloud mockup catalogue under
`docs/mockups`, with a mobile and a web variant each.

- [x] Add the approval page `/oauth/authorize` under
      `docs/mockups/src/entries/product/account/`: the confirmation with the
      account, the client name, the device label and the scopes, with
      **Allow** and **Use another account**; the done state that sends the
      person back to the terminal or the app; and the invalid request.
- [x] Add the code page `/oauth/code`, which shows the code to paste into the
      terminal, with a copy action.
- [x] Replace the connect-desktop mockup with the approval page for the
      client `mokly-desktop`. Keep the desktop entry screen and update its
      browser step.
- [x] Replace the tokens pane of the settings dialog with the project API
      keys pane: the list, the create form with name, scopes and end, the key
      shown once, and the revoke confirmation.
- [x] Add the personal API keys pane to the account settings: the list, the
      create form with name, scopes, projects and end, the key shown once,
      and the revoke confirmation.
- [x] Add the signed-in apps pane to the account settings: each login with
      its client, device label, scopes, last use and **Revoke**.
- [x] Update the project-created and CLI setup screens so that a CLI project
      shows `npx mokly login` and then `npx mokly publish`.
- [x] Update the desktop sign-in flow and add a CLI login flow under
      `docs/mockups/src/entries/flows/`, from existing screen components only.
- [x] Run the check that `docs/mockups/README.md` gives. Smoke-test the
      changed pages.
- [x] Update the design and the TODOs of this plan for each problem that the
      mockups show.
- [x] Remove the CLI done state from the approval page. Keep the done state
      of the desktop client.
- [x] Add **Cancel** to the approval page.
- [x] Remove the device label row from both approval pages. Keep it in
      Signed-in apps.
- [x] Register the Firna `ComboboxMultiSelect` in the catalogue, and draw
      the projects of a personal key with it.
- [x] Mark the current sign-in in Signed-in apps, and add the warning to its
      revoke confirmation.
- [ ] Draw the CLI project page as item 13 decides.
- [x] Run the mockup check again. Smoke-test the changed pages.

## Milestone 2: Documentation and protocol

Depends on: 1

State the requirements and the decisions of this plan in the docs, each with
a status line that links the milestone that builds it.

- [x] Write `docs/protocol/mokly-login.md`: the public client contract of the
      MIT CLI. Discovery, PKCE, the loopback and pasted-code returns, the
      token and revoke calls, the store, the credential order of `publish`,
      the default receiver, the publish-target lookup, and the listener's own
      page after **Allow**.
- [x] Update `docs/protocol/mokly-upload.md` "CLI" for the credential order,
      the default receiver and the lookup. Update
      `docs/protocol/mokly-terminal-help.md` for `login` and `logout`.
- [x] Update the credentials row of `docs/architecture/package-boundary.md`.
- [x] Write `docs/protocol/cloud/oauth-server.md`: known clients, codes,
      tokens, logins, rotation, ends, revoke, discovery, rate limits, and the
      error returns with **Cancel**.
- [x] Add the `ComboboxMultiSelect` to `docs/protocol/cloud/shared-controls.md`.
- [x] Write `docs/protocol/cloud/scopes.md`: the scope list, the table of
      every route and its scope, what each credential holds, and the check
      order.
- [x] Write `docs/protocol/cloud/api-keys.md` and update
      `docs/protocol/cloud/platform-model.md` for the key entity, the OAuth
      login entity, and the removal of project tokens and desktop grants.
- [x] Update `auth-sessions.md`, `auth-callbacks.md`, `desktop-sign-in.md`,
      `desktop-app.md` and `live-channel.md` for bearer credentials, the
      desktop client and the socket protocol value.
- [x] Add the new refusal reasons to `docs/protocol/cloud/rest-api.md`.
- [x] Update `docs/protocol/cloud/settings-dialog.md` and its mockup pages
      for the two key panes and the signed-in apps pane.

## Milestone 3: Scopes at the check point

Depends on: 2

Resolve every credential to one identity with scopes, and map every route to
one scope. Sessions hold every scope, so no behaviour changes yet.

- [x] Add the scope type to `mkc-auth` and the identity with its credential
      kind and scopes.
- [x] Map every route to its scope in one exhaustive `match` in `mkc-api`.
- [x] Check the scope in `ApiDispatcher::authenticated` before the services
      run. Add `scope-missing` to the error mapping and the OpenAPI document.
- [x] Add tests for a refused scope and for a session that passes every
      route.

## Milestone 4: API keys

Depends on: 3

Replace project tokens with API keys of two owners.

- [x] Add the migration that creates `api_keys`, moves each project token
      with the scope `publish`, and drops `project_tokens`. Its `down.sql`
      reverses it.
- [x] Add the personal key routes under `/v1/account/api-keys` and the
      project key routes under `/v1/projects/{projectId}/api-keys`. Delete
      the `/tokens` routes.
- [x] Resolve `mkc_` keys at the check point, the upload routes included,
      and delete the separate project-token parser.
- [x] Add `GET /v1/publish-targets`.
- [x] Regenerate the OpenAPI document and the app client with
      `cargo xtask openapi`. Update the preview seed.
- [x] Update `docs/api/README.md` for API keys and bearer credentials.
- [x] Add the store, route and upload tests for both owners, the scope
      limits and the end of a key.
- [x] Move the cloud smoke scripts and Diesel schema generation to API keys.
- [x] Allow personal keys to issue catalogue access grants. Test the user
      binding, project access and project key refusal.

## Milestone 5: OAuth server

Depends on: 3

Add the authorization server for the known clients.

- [x] Add the known clients, codes, logins and token rules to `mkc-auth`.
- [x] Add the migration for codes and logins to `mkc-db`, with its
      `down.sql`, and the store code to `mkc-store-pg`.
- [x] Add the discovery document, `POST /v1/oauth/authorizations`,
      `POST /v1/oauth/token` and `POST /v1/oauth/revoke`, with the rate
      windows.
- [x] Resolve `mka_` access tokens at the check point.
- [x] Add the signed-in apps routes: list and revoke the logins of the user,
      with the `current` flag on the login of the calling token.
- [x] Add the pruning of codes and logins to the authentication pruning job.
- [x] Add tests for each grant, rotation, reuse, the 30-day and 12-month
      ends, revoke, a wrong verifier, a wrong redirect and a scope beyond the
      client.

## Milestone 6: Bearer on the live channel and CORS

Depends on: 5

- [x] Accept `mokly.bearer.{token}` on the live channel upgrade and answer
      with `mokly.live.v1`.
- [x] Allow the `authorization` header in the API's CORS answer for the
      app origin and the desktop origin, with a CORS test.
- [x] Add the upgrade and CORS tests.
- [x] Move `infra/scripts/smoke.py` and its tests to the CORS answers of
      this milestone.
- The removal of CORS credentials for the desktop origin moved to
  Milestone 10 on 2026-12-11, my call: the desktop app signs in with its
  cookie until Milestone 9, so an earlier removal breaks it on the branch.

## Milestone 7: Cloud screens

Tags: ui

Depends on: 1, 4, 5

Build the screens of Milestone 1 in `packages/app`.

- [x] Build the approval page with **Cancel** and the error returns, and the
      code page.
- [x] Replace the tokens pane with the project API keys pane, and delete the
      tokens pane.
- [x] Add the personal API keys pane with the projects multi-select, and the
      signed-in apps pane with the current sign-in.
- [ ] Update the project-created and CLI setup screens.
- [x] Add the screen tests and the browser specs of the approval flow.

## Milestone 8: The CLI login

Depends on: 2, 5

- [ ] Run the `dependencies` skill for `keyring`. Check the shared-library
      list of each binary against the native runtime floors.
- [x] Add the `mokly-login` crate: discovery, PKCE, the loopback listener,
      the pasted code, the token client, the refresh and the store.
- [x] Add `mokly login`, `mokly logout` and `mokly login --status` to
      `mokly-cli`, with the terminal help.
- [ ] Give `publish` the credential order, the default receiver, the
      refresh before the build, the publish-target lookup and `--project`.
- [ ] Give the redactor every stored token.
- [ ] Apply the guide draft in `.context/oauth-login/m8-guides.patch`:
      `docs/guides/cli/login.md` and `docs/guides/cli/logout.md`, and the
      updates of `docs/guides/cli/publish.md`,
      `docs/guides/cli/options-and-exit-status.md`,
      `docs/guides/ci/project-tokens.md` and `docs/guides/ci/publish-from-ci.md`.
      Update the guide inventories of the guide tests and the site, and the
      guide count in `docs/protocol/cloud/site-docs.md`, to 37 guides. The
      guides move here from Milestone 2, because the guide tests compare each
      guide with the command help, and they describe the released product.
- [ ] Add tests against a local double of the OAuth routes. Smoke-test a
      login and a publish against the local cloud stack.

## Milestone 9: The desktop app on OAuth

Depends on: 5, 6, 7

- [x] Send the entry screen's browser step to `/oauth/authorize` for
      `mokly-desktop`, and exchange the code in the landing.
- [x] Send the computer's name as the device label.
- [x] Keep the refresh token in the shell's main process with `safeStorage`,
      refresh it, and give the access token to the renderer through the
      preload bridge.
- [x] Send `Authorization: Bearer` from the app's API client on the desktop,
      and the bearer protocol value on the live channel.
- [x] Update the desktop tests and smoke-test a desktop sign-in.

## Milestone 10: Remove desktop grants and the desktop cookie

Depends on: 9

- [x] Delete the desktop grant routes, code, store code and tests, with a
      migration that drops their table and a `down.sql` that restores it.
- [x] Delete `/connect/desktop`, the desktop grant landing and the
      `SameSite=None` cookie rule.
- [x] Give the desktop origin CORS without credentials, keep credentials for
      the app origin, and move `infra/scripts/smoke.py` and its tests to that
      rule.
- [x] Update `docs/ops/` and `docs/development/cloud.md` for API keys,
      OAuth logins and the end of desktop grants.
- [x] Remove the status lines that link Milestones 3 to 10.

## Milestone 11: Verification, commit, review, and pull request

Depends on: every other milestone

- The merge with the agents panel records each resolution in
  `.context/oauth-login/merge-main/resolutions.md`.
- [ ] Run the targeted tests, both typechecks and the complete gate named in
      `AGENTS.md`.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record follow-up
      items under `plans/follow-ups/` for the rest, re-review once, and
      report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request as the `finish-work` skill says. Its
      description into `main` starts with the `Needs an answer before
merge` section. It also gives the decisions and the design calls of
      this plan with their dates, a permalink to this plan, and the
      follow-up items that the change adds.

## Post-merge follow-up (non-blocking)

- [ ] Log in and publish with the released CLI against production.
- [ ] Sign in with a released desktop build on macOS and Linux.
