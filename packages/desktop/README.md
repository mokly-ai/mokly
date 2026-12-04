# Desktop Package

The Mokly Cloud desktop surface is a small Electron shell for macOS and
Linux. It ships the Expo web export from `packages/app` and serves it from
`mokly-app://desktop`. It uses the same API, pages and cloud chrome as the
browser app.

## Responsibilities

- Open the product without a hosted page server.
- Keep the renderer isolated and catalogue HTML on its separate origin.
- Receive desktop grants through `mokly` in one instance.
- Keep window bounds and the Chromium session across launches.
- Keep the native Mac window buttons centred in the app's top bar at each
  page zoom.
- Update release builds from the latest release of the public feed.

## What This Package Does

The main process serves bundled files, controls navigation, receives scheme
addresses and supplies the platform menu. It contains no product screen,
preload, renderer bridge or viewer implementation. Electron is pinned to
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
and it mounts the screen frames of a publication. The smoke test waits for
the catalogue index and a ready screen frame. It separately proves that
catalogue CORS and framing admission work.

## Quick Start

From the repository root, install with Node 24.21.0 and npm 11.21.0:

```sh
npm ci
scripts/cloud/dev-api.sh
# In another terminal:
scripts/cloud/dev-catalogue.sh
# In another terminal:
npm run build --workspace @mokly-cloud/desktop
MKC_DESKTOP_CATALOGUE_SOURCE='http://*.localhost:8082' \
  npm run start --workspace @mokly-cloud/desktop
```

The scripts enable `MKC_DESKTOP_CLIENT=true` on both servers. Select
**Continue in browser** in the window. Sign in on the browser page, then select
**Open Mokly**. The log mailer prints the ordinary browser email link when
email sign-in is used. Scheme registration needs an installed package. For an
unpackaged app, keep the requesting window open and deliver its grant as an
argument of a second launch:

```sh
npm run start --workspace @mokly-cloud/desktop -- \
  'mokly://auth/desktop/callback#grant=<64 lowercase hex characters>'
```

The address must match exactly, without normalization or extra fields. It
loads `/auth/desktop/callback#grant=<grant>` on the desktop origin. The
requesting tab keeps the verifier that the landing needs to exchange the grant.

Each accepted handoff loads `about:blank` before the bundled callback. This
starts a fresh document after a used or expired grant, so the app entry captures
the new grant before the router starts. Once the callback loads, the handoff
clears the window's history, so Back cannot reach the blank page. A received address stays ignored
for the rest of the run. One guard covers the reset and exchange. It watches
the POST to `/v1/auth/desktop/callback` by Electron request ID and ignores older
request and load failures. The matching request's completion or failure
releases the guard. Navigation away from the committed landing also releases
it. Grants stay in the callback fragment.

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
configuration writer, `infra/docker/app-build-config.mjs`, generates site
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
Packaged builds ignore all three variables. Their CSP matches the app server
with `'self'` resolved to the desktop origin. Escaping paths return 404;
malformed percent escapes return 400. There are no health/config endpoints.

```sh
npm run test:logic --workspace @mokly-cloud/desktop
cargo xtask check --suite cloud-desktop
```

The `cloud-desktop` suite runs the logic tests, the build, then the Playwright
Electron smoke.
Linux uses `xvfb-run -a`. It needs Postgres, Python, the Playwright Chromium
browser and Electron's GTK 3, NSS and ALSA libraries. On Ubuntu, install
Playwright system dependencies and `xvfb`. On Amazon Linux 2023, install
`xorg-x11-server-Xvfb`, `gtk3`, `nss` and `alsa-lib` with `dnf`.
The suite reuses the app's real API/catalogue harness. It first opens the
shell with the API stopped, then starts its isolated stack. It tests the
Origin header, persistent session cookie, desktop grant handoff, screen frames, catalogue
admission, navigation and the share action's write to the system clipboard.
It presses **Continue in browser**, captures the connect address, issues a grant
through the real browser page and API, and delivers it through a second launch.
It also opens a used grant, then a valid grant on the same callback route, and
proves that a new document signs in. It reads the clipboard from the main
process and awaits the result. It saves screenshots under `.context/m5/`. A
failed Electron capture prints the last 200 lines of the launch's Chromium log.
Each launch also writes a frame record beside its Chromium log in the
profile. The record starts after the first document of the launch. It has
one JSON line for each frame event: a frame element that the window adds or
removes, a `load` event, a change of a frame's state, sandbox or source, a
navigation or a document of a frame with its address and response status,
and a message that arrives in the window or in a frame. A message that
Chromium drops leaves no line. The viewer does not report why a mount
failed, so the lines before a frame's change to `error` show the way that
the frame took. For example, `error` five seconds after `load` with no
`ready` line shows a handshake that got no reply. A failure of the record
itself only warns, and it never changes the result of the test. When the
offline check of the global setup or the test fails, the run keeps its
Electron profile under `.context/m5/`. This also holds for a timeout and for
a failed close. The run prints the path of each Chromium log and frame
record, the first error of the record, and the last 200 lines of each frame
record. A failed test prints them before it closes the shell. A passed run
removes its profile only after its shell closed and its result is final. A
failed close never replaces the first error of the run.
`MKC_API_PORT`, `MKC_APP_PORT`, `MKC_CATALOGUE_PORT` and `MKC_STRIPE_PORT`
move the complete stack when the default ports are busy. Rebuild after
changing ports because Expo bakes the API origin into the export.

Installs that never run Electron set `ELECTRON_SKIP_BINARY_DOWNLOAD=1`.
The desktop CI job caches the Electron download. The app image's build
context excludes the desktop bundle, release output and test runtime.

### Releases

[The release workflow](../../.github/workflows/desktop-release.yml) packages
macOS arm64 and x64 as DMG and ZIP, and Linux x64 as AppImage and DEB. It uses
`electron-builder.yml`; the Linux executable is `mokly`. Package names hold no
version, for example `Mokly-mac-arm64.dmg`.
[Latest release](../../docs/protocol/cloud/desktop-distribution.md#latest-release)
lists the fixed names.

The app icon comes from `build/icon.svg`. `build/icons/` holds its renderings
at the freedesktop sizes from 16 to 512 px and the 1024 px master. macOS
packages the master, and electron-builder derives the `icns` sizes from it.
Linux packages the whole set.
After a change to the SVG, run `npm run icon:build --workspace @mokly-cloud/desktop`
from the repository root. A logic test rejects a PNG that differs from its source.

Pull requests that change package inputs build for main-preview without release
credentials or publishing. The macOS package uses an ad-hoc signature with
hardened runtime and notarization disabled. The launch check first requires
that the platform built exactly the fixed release file names that the promotion
checks, and it names each missing or extra file. Each runner then extracts the
arm64 ZIP or Linux AppImage and runs `scripts/packaged-smoke.mjs` with
Playwright. It proves the asar bundle renders **Try again** when the API is unreachable.
It checks the window overlay and the app's inset on both platforms. On macOS
it also attempts a native window screenshot that includes the buttons. The
proof JSON records a capture failure without failing the smoke. The page
screenshot stays available.
Linux needs `xvfb-run`. Package artifacts are `desktop-macos` and
`desktop-linux`; launch evidence is `desktop-smoke-macos` and
`desktop-smoke-linux`, retained for 14 days.

Releases come from the desktop release pull request. On each push to `main`,
Release Please updates it from the commits that change `packages/`, except the
npm CLI and native packages. Merging it writes the version into `package.json`
and `CHANGELOG.md`, and creates the tag `desktop-v<version>` on the merge
commit. [The release workflow](../../.github/workflows/release.yml) then checks
that the tag names that commit, and calls `desktop-release.yml` with the tag and
the commit. That job runs in the `desktop-release` environment, builds for
production with the updater on, signs and notarizes on macOS, and uploads to
one draft release of `mokly-ai/mokly-desktop`. The draft uses `v<version>`,
which matches the updater's release-page address. Both platform jobs run in
sequence. The `promote` job then makes the checked draft the latest release,
unless a higher version is latest. Manual dispatch runs preview packaging only.

When the tag check fails, move the tag to the release commit that the error
names, then rerun the failed jobs:

```sh
git push --force origin RELEASE_COMMIT:refs/tags/desktop-vX.Y.Z
gh run rerun RUN_ID --failed
```

Each platform job packages in two steps. `scripts/package.mjs release-build`
builds into a fresh `release/build` directory with publishing off, and on
macOS it signs and notarizes. It writes `release/desktop-build-record.json`
with the tag, the platform, and the name, size and SHA-256 hash of each built
file. The workflow uploads that record as the artifact
`desktop-build-record-{platform}-{attempt}`, with `github.run_attempt` as
`{attempt}`, then downloads the records of every attempt of the platform.
`scripts/package.mjs release-publish {records directory}` checks that the kept
build still matches its own record. It then uploads through the pinned GitHub
publisher and an append-only upload hook. The first platform creates the draft
`v<version>`, and the second reuses it. The publisher removes
`EP_GH_IGNORE_TIME`, `EP_PRE_RELEASE` and `EP_PRELEASE` from its environment.
The last two would make the draft a public pre-release before the check.

On a rerun, a draft that already holds the complete fixed set of the platform
gets no upload, and the job logs "Reusing earlier upload". One earlier record
of the same tag and platform must match each asset's `size` and `digest`
(`sha256:{hash}`). Each platform job then uploads a manifest of the release,
the tag, and the checked names, sizes and hashes as the artifact
`desktop-release-macos` or `desktop-release-linux`. Records and manifests are
kept for 35 days, which covers GitHub's 30-day rerun window.
[Drafts and promotion](../../docs/protocol/cloud/desktop-distribution.md#drafts-and-promotion)
holds the checks of the platform jobs and of the promotion.

The `promote` job needs both platform jobs. It runs in the `desktop-release`
environment, installs no npm package and reads both manifest artifacts. Before
publication it reads GitHub's latest release, and HTTP 404 means no latest
release. When the latest tag is a higher `vMAJOR.MINOR.PATCH` version, the job
leaves the draft unchanged and passes with a `::warning::` that names both
tags. The warning needs no action, because the newer release holds every
change of the older one.

Rerun the failed jobs within 30 days when the failed platform uploaded nothing
or its complete set, or when the `promote` job failed. A platform rerun builds
again, then accepts a complete set by its digests. A promotion rerun leaves a
full release unchanged and checks the latest mark again, or warns when a
higher version is latest. After a partial upload, the draft never becomes
latest. Release a new version through the next release pull request. Do not
delete assets or rerun an old release to repair it.

Both modes derive origins from `MKC_DOMAIN` and `MKC_CATALOGUE_BASE_DOMAIN`
repository variables through the deployment domain helpers. The release
workflow passes the resolved origins, environment-specific catalogue domain and
Git revision to `scripts/build.mjs`. Release secrets are listed in
[Secrets](../../docs/ops/secrets.md#desktop-release-secrets). Only the macOS
signing step receives `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_API_KEY`,
`APPLE_API_KEY_ID` and `APPLE_API_ISSUER`, and it receives no GitHub token.
The packaging script writes the Apple certificate and API key to private
temporary files. The builder reads their paths and other secrets only from its
environment. The publish steps and the `promote` job receive only
`DESKTOP_RELEASES_TOKEN` as `GH_TOKEN`. Fork pull requests receive no
repository variables. Their preview build uses
the domain of the existing package homepage and reads the public main-preview
`/_config` for the catalogue domain. It then uses the same deployment helpers.
The fallback needs the deployed app's public metadata, but no API or secret.

### Key Code

- [Composition root](./src/main.ts)
- [Export handler](./src/export-handler.ts) and [configuration](./src/config.ts):
  `contentSecurityPolicy` is the policy of `infra/docker/app-server.mjs` with
  `'self'` as the desktop origin, and a contract test holds the two equal.
- [Desktop origin](./src/origin.ts): `DESKTOP_ORIGIN`, the literal that
  `client_origins::DESKTOP_ORIGIN` of `mkc-domain` owns. A contract test pins it
  to the shared [desktop origin fixture](../../fixtures/desktop-origin.json).
- [Navigation policy](./src/navigation.ts) and [handoff](./src/handoff.ts)
- [Site segments](./src/site-segments.ts): the public site's first path
  segments, which [the generator script](./scripts/site-segments.ts) writes
  with `apps/site/scripts/generate-site-segments.ts`. A contract test holds them
  equal to the Worker's copy.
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
- [Updater](./src/updates.ts) and the
  [move to Applications offer](./src/install-location.ts)
- [Build](./scripts/build.mjs), [Electron smoke](./src/_tests_/desktop.spec.ts),
  its [profile run](./src/_tests_/profile-run.ts), which keeps the profile of
  a failed run, and its [frame record](./src/_tests_/frame-record.ts)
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

- [Desktop contract](../../docs/protocol/cloud/desktop-app.md)
- [Desktop distribution](../../docs/protocol/cloud/desktop-distribution.md)
- [App npm workspace](../app/README.md)
- [Repository verification](../../docs/protocol/cloud/repository-verification.md)
