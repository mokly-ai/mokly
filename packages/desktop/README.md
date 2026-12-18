# Desktop Package

The Mokly Cloud desktop surface is a small Electron shell for macOS and
Linux. It ships the Expo web export from `packages/app` and serves it from
`mokly-app://desktop`. It uses the same API, pages and cloud chrome as the
browser app.

## Responsibilities

- Open the product without a hosted page server.
- Keep the renderer isolated and catalogue HTML on its separate origin.
- Receive OAuth codes and errors through `mokly` in one instance.
- Keep window bounds and the encrypted refresh token across launches.
- Keep the native Mac window buttons centred in the app's top bar at each
  page zoom.
- Update release builds from the latest release of the public feed.
- Keep the repositories that the reader adds, and run one `mokly host` for each
  checkout that the reader opens, for local mode.

## What This Package Does

The main process serves bundled files, controls navigation, receives scheme
addresses and supplies the platform menu. The bundled web export supplies
the product screens and viewer. Electron is pinned to
44.11.3, with Chromium 152 and Node 24.22.2. The package's exact pins are in
[`package.json`](./package.json). The builder and the updater use the public
`mokly-ai/mokly-desktop` GitHub feed. The updater follows its latest release
and takes no pre-release or draft.
**Back** and **Forward** end the View menu, with ⌘[ and ⌘] on macOS and
Alt+Left and Alt+Right on Linux, because the window has no browser controls.
The **Check for updates** item is in the Help menu. Electron's default menu
has no Help menu, so the shell adds one. Only release builds turn the updater
on. Development, local builds and pull-request packages keep it off, and their
**Check for updates** item is disabled. On macOS the ready dialog waits until the macOS update framework
accepts the download. A manual check always answers with a dialog. A macOS
copy that runs from a read-only place, such as its mounted DMG, offers to move
into Applications. A packaged Linux app without `APPIMAGE` offers the release
page; it does not download or install an update.
[Updates in the app](../../docs/protocol/cloud/desktop-distribution.md#updates-in-the-app)
holds the rules.

Only the main frame on `mokly-app://desktop` can use
`clipboard-sanitized-write`. Requests and checks deny every other permission,
including clipboard reads and all subframe permissions.

The workspace viewer loads its catalogue index and cloud chrome in the shell,
and it mounts the screen frames of a publication. The desktop proof in
`apps/app-browser-tests/desktop` waits for the catalogue index and a ready
screen frame. It separately proves that catalogue CORS and framing admission
work.

For local mode, the shell keeps the repositories that the reader adds, reads
their checkouts and configurations with Git, starts and stops one
`mokly host` for each opened checkout, and gives the page the
`window.moklyDesktop` bridge.
[Desktop application](../../docs/protocol/cloud/desktop-app.md#local-mode)
says what local mode shows. The [local mode guide](./local-mode.md) gives the
details of each part.

## Quick Start

From the repository root, install with Node 24.21.0 and npm 11.21.0, then
build and start the shell:

```sh
npm ci
npm run build --workspace @mokly-cloud/desktop
MKC_DESKTOP_CATALOGUE_SOURCE='http://*.localhost:8082' \
  npm run start --workspace @mokly-cloud/desktop
```

The shell opens with no server. A signed-out launch opens the first run, "Add
a repository", when no added repository has a checkout, and a checkout
otherwise.
Sign-in and the cloud catalogues need two private servers of Mokly Cloud: the
API on `http://localhost:8080`, and the catalogue server on
`http://localhost:8082`, which serves each publication on a `*.localhost:8082`
subdomain. The private repository starts them, before the shell, with
`scripts/cloud/dev-api.sh` and `scripts/cloud/dev-catalogue.sh`. These scripts
let both servers admit the desktop origin. Select **Sign in** on the first run
or in the bar of a checkout. Sign in on the approval page in your browser.
Select **Allow** to open Mokly. The log mailer prints the browser email link
when you use email sign-in. Scheme registration needs an installed package. For
an unpackaged app, keep the original window open and deliver the OAuth return
as an argument of a second launch:

```sh
npm run start --workspace @mokly-cloud/desktop -- \
  'mokly://auth/desktop/callback?code=<64 lowercase hex characters>'
```

After **Cancel**, the window shows **Check your browser**. You can select
**Allow** on the same browser page to finish signing in. The
[sign-in handoff](../../docs/protocol/cloud/desktop-sign-in.md#sign-in-handoff)
and [desktop callback](../../docs/protocol/cloud/auth-callbacks.md#desktop-callback)
define the return.

The landing asks the main process to exchange the code through the preload
bridge. The main process encrypts the refresh token with Electron
`safeStorage` and keeps it in the profile. The renderer receives only the
access token. On Linux, persistence needs an unlocked system keyring. If the
shell cannot read a saved login, it logs a warning and lets the reader sign
in again. A login whose refresh token cannot be saved lasts for the current
app run. On quit, the shell tries to revoke that login.

Product navigation and redirects to the public app origin load the same path,
query and fragment from the bundle. Public site paths open in the system
browser. No third-party page loads in the window: GitHub and Stripe navigation
opens in the system browser, and the app opens Stripe's pages as popups. Every popup is denied. Public app popups open in the system
browser, including product paths. Desktop-origin popups load in the existing
window. Other HTTP(S) popup targets open in the system browser. Other schemes
are dropped.

## Development

`npm run build` runs the app's `build:web` and `verify:web`, copies its export
into `bundle/web`, writes `bundle/build-config.json` through the app image's
configuration writer, `packages/app/scripts/app-build-config.mjs`, generates site
segments and compiles `src` into `dist`.
It uses `EXPO_PUBLIC_MKC_API_ORIGIN`, `EXPO_PUBLIC_MKC_APP_ORIGIN`,
`MKC_CATALOGUE_BASE_DOMAIN`, `MKC_BUILD_SHA` and `MKC_DESKTOP_UPDATES`. Only
`MKC_DESKTOP_UPDATES=enabled` writes `updates: true` into
`bundle/build-config.json`, which turns the updater on. Local builds default to ports
8080/8081, `catalogue.mokly.example` and the current Git revision. Release
builds must supply their target environment inputs.

An unpackaged run can use `MKC_DESKTOP_DIST` and
`MKC_DESKTOP_BUILD_CONFIG` for another export and its metadata. Its optional
`MKC_DESKTOP_CATALOGUE_SOURCE` accepts only `http://*.localhost:<port>`.
Packaged builds ignore all three variables. The CSP of the shell is the app
server's policy with `'self'` resolved to the desktop origin, plus
`http://127.0.0.1:*` in `frame-src`, `connect-src`, `img-src`, `font-src` and
`style-src` for local serve. Escaping paths return 404;
malformed percent escapes return 400. There are no health/config endpoints.

```sh
npm run test:logic --workspace @mokly-cloud/desktop
cargo xtask check --suite cloud-desktop
```

The `cloud-desktop` suite runs the package's `test` script: the logic tests,
the build, and the Playwright Electron smoke, which needs no API. The desktop
proof against the real API is private. It lives in
`apps/app-browser-tests/desktop`, and the private App browser tests
(`apps/app-browser-tests/README.md`) run it after a desktop build. The
[desktop tests](./src/_tests_/README.md) give what the suite needs on Linux,
what the smoke and the proof check, and the evidence that a failed run keeps.

Installs that never run Electron set `ELECTRON_SKIP_BINARY_DOWNLOAD=1`.
The desktop CI job caches the Electron download. The app image's build
context excludes the desktop bundle, release output and test runtime.

### Releases

The [release guide](./releases.md) gives the packages, the pull request
packages, the release flow from the desktop release pull request, the
uploads, the promotion, the reruns and the release secrets.

### Key Code

- [Composition root](./src/main.ts)
- [Export handler](./src/export-handler.ts) and [configuration](./src/config.ts):
  `contentSecurityPolicy` is the policy of `packages/app/scripts/app-server.mjs`
  with `'self'` as the desktop origin, plus `http://127.0.0.1:*` in five
  directives. A contract test proves exactly these five additions.
- [Desktop origin](./src/origin.ts): `DESKTOP_ORIGIN`, the literal that
  `client_origins::DESKTOP_ORIGIN` of `mkc-domain` owns. A contract test pins it
  to the shared desktop origin fixture (`fixtures/desktop-origin.json`).
- [Navigation policy](./src/navigation.ts) and [handoff](./src/handoff.ts)
- [Desktop frame guard](./src/desktop-frame.ts): `requireDesktopFrame` refuses
  an IPC call from any frame other than the main frame on the desktop origin.
- [Preload](./src/preload.cts) and [auth IPC](./src/auth-ipc.ts) handle sign-in
  calls from the main desktop frame. [Desktop auth](./src/desktop-auth.ts)
  rotates credentials through [OAuth](./src/oauth.ts) and persists the refresh
  token through the [encrypted store](./src/refresh-store.ts). The
  [lifecycle](./src/lifecycle.ts) gives the shell time to revoke a login whose
  refresh token is held in memory before the app quits.
- [Site segments](./src/site-segments.ts): the public site's first path
  segments, which [the generator script](./scripts/site-segments.ts) writes
  from the domain crate's committed list,
  [site-first-segments.json](../../crates/mkc-domain/data/site-first-segments.json).
  A contract test holds the committed copy equal to that list.
- [Permission policy](./src/permissions.ts)
- [Window](./src/window.ts), [lifecycle and startup](./src/lifecycle.ts) and [menu](./src/menu.ts):
  `createWindow` hides the Mac title bar and lets the overlay follow the native
  button position. Linux keeps its native frame and default zoom roles.
  `startDesktop` owns startup, Dock activation and second-instance delivery.
  `installMenu` builds the menu again with Back and Forward in View and the
  update item in Help, and sets
  it on both platforms, because Electron ignores items added to a menu after
  it is set.
- [Mac window buttons](./src/window-buttons.ts): `windowButtonPosition` owns
  the initial and zoomed positions for the app's 48px top bar.
  `installWindowButtons` follows zoom, navigation and full-screen exit.
  `zoomMenuItem` supplies the three Mac zoom commands with the default labels,
  accelerators and half-level steps.
- [Safe main-process diagnostics](./src/diagnostics.ts)
- [Local mode](./src/local-mode.ts): `prepareLocalMode` builds the local
  parts and gives `wireWindow` and `stopAll`.
- [Repository store](./src/repository-store.ts): `repositories.json`, one
  configuration path per repository, in the order of adding.
- [Git reader](./src/git-reader.ts): the main worktree, the checkouts, the
  configurations, `checkoutId`, and `origin`, the identity of a checkout's
  `origin` remote.
- [Remote identity](./src/remote-identity.ts): `remoteIdentity` turns a remote
  URL into its host, owner and name, with the rules of `Repository::remote` of
  `mokly-model`, and drops the credentials. An address that Git reads as a
  local path gives no identity.
- [Git launcher](./src/git-command.ts): `createGitCommand` runs each Git read
  with the `git` of the login `PATH`, in an environment that it builds from
  nothing, and without the monitor hook, lazy fetch or a transport.
- [Local repositories](./src/local-repositories.ts): joins the store and the
  Git reader into the repositories with their checkouts.
- [Login shell PATH](./src/login-path.ts): the one read of the login shell's
  `PATH` in each app run.
- [Host CLI lookup](./src/host-cli.ts): `findHostCli` and the version floor
  `CLI_VERSION_FLOOR`.
- [Host lines](./src/host-lines.ts): frames and reads the JSON lines of the
  host.
- [Host process](./src/host-process.ts): `followHost` follows one host child,
  gives its states, ends its standard input, signals its process group until
  its streams close, and sends `start-serve`.
- [Host stop rules](./src/host-stop.ts): `scheduleHostStop` sets the signal
  times of the idle stop and of quit, and `signalHostGroup` signals a process
  group.
- [Host supervisor](./src/host-supervisor.ts): `createHostSupervisor` starts
  one host per checkout, and owns `open`, `retry`, the idle stop and
  `stopAll`.
- [Local bridge declaration](./src/local-bridge.d.ts),
  [local IPC](./src/local-ipc.ts) and [local window](./src/local-window.ts):
  the types of `window.moklyDesktop` with one typed definition of its
  channels, one IPC handler for each method, which the typecheck checks, and
  the checkout that the window shows with the host states that it receives.
  The IPC handlers check a checkout ID, and the window reads its address,
  with the app's [local path module](../app/src/navigation/local-path.ts),
  which the build compiles into the shell's bundle.
- [Generated host types](./src/generated/host/): `cargo xtask generate-types`
  writes them from the types of
  [`crates/mokly-host-protocol`](../../crates/mokly-host-protocol/). Never
  hand-edit them.
- [Updater](./src/updates.ts) and the
  [move to Applications offer](./src/install-location.ts)
- [Build](./scripts/build.mjs) and the [desktop tests](./src/_tests_/README.md)
- [Ubuntu test tools](./scripts/install-ubuntu-desktop-tools.sh): installs Xvfb,
  D-Bus and GNOME Keyring for the Linux desktop tests in CI and on the Testboxes.
- [App icon source](./build/icon.svg) and [icon renderer](./scripts/icon.mjs)
- [Release inputs](./scripts/release-environment.py), [packaging](./scripts/package.mjs)
  and [packaged launch](./scripts/packaged-smoke.mjs)
- [Build record](./scripts/release-build-record.mjs): each attempt's record of
  its built files with SHA-256 hashes, and the reader of earlier records.
- [Release asset checks](./scripts/release-assets.mjs): the fixed names, and
  the check of each platform's files against the draft, with the rerun reuse.
- [Append-only publisher](./scripts/release-publisher.mjs): the pinned GitHub
  publisher with an upload hook that only adds assets.
- [Promotion check](./scripts/release-promote.mjs): the `promote` job's checks
  of the draft and the latest version, its promotion and the latest check.
- [GitHub client](./scripts/release-github.mjs): reads, append-only asset
  uploads and the one release promotion. It imports no npm package, and it
  has no operation that deletes or changes an asset.

### Related Docs

- [Local mode guide](./local-mode.md)
- [Release guide](./releases.md)
- [Desktop contract](../../docs/protocol/cloud/desktop-app.md)
- [Desktop distribution](../../docs/protocol/cloud/desktop-distribution.md)
- [Desktop local mode](../../docs/protocol/cloud/desktop-local-mode.md)
- [Mokly local host](../../docs/protocol/mokly-local-host.md)
- [App npm workspace](../app/README.md)
- Repository verification (`docs/protocol/cloud/repository-verification.md`)
- [Repository checks](../../docs/protocol/cloud/repository-checks.md)
