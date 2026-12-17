# Desktop Tests

The tests of the desktop shell live here. The files that end in `.test.ts`
are logic tests, which `npm run test:logic --workspace @mokly-cloud/desktop`
runs with the Node test runner. The files that end in `.spec.ts` are the
Playwright Electron smoke. The [package README](../../README.md) describes the
shell itself.

## Running the Smoke

```sh
cargo xtask check --suite cloud-desktop
```

The `cloud-desktop` suite runs the logic tests, the build, then the Playwright
Electron smoke, with no API. The desktop proof against the real API is
private, and App browser tests (`apps/app-browser-tests/README.md`) gives its
command and its prerequisites.
Linux uses `xvfb-run -a`. The smoke needs Electron's GTK 3, NSS and ALSA
libraries. The relaunch check
needs an unlocked Secret Service keyring for Electron `safeStorage`, so
`scripts/smoke.mjs` runs the smoke in its own `dbus-run-session` with a new
GNOME Keyring in a temporary folder, unlocked with a throwaway password. The
user's own keyring stays untouched. The Linux test launch selects the
libsecret backend. On Ubuntu, install Playwright system dependencies, then run
[the Ubuntu tool script](../../scripts/install-ubuntu-desktop-tools.sh), which
installs `xvfb`, `dbus-daemon` and `gnome-keyring`. On Amazon Linux 2023, install `xorg-x11-server-Xvfb`,
`gtk3`, `nss`, `alsa-lib`, `dbus-daemon` and `gnome-keyring` with `dnf`.
`MKC_API_PORT`, `MKC_APP_PORT`, `MKC_CATALOGUE_PORT` and `MKC_STRIPE_PORT`
move the build and the stack of the proof when the default ports are busy. Rebuild after
changing ports because Expo bakes the API origin into the export.

## What the Smoke Proves

The smoke opens the shell with no API, and it checks that a fresh scratch
parent can hold an isolated profile. The private desktop proof in
`apps/app-browser-tests/desktop` reuses the app's real API/catalogue harness.
It starts its isolated stack in its own run. It tests the
Origin header, OAuth handoff, bearer session, refresh after relaunch, sign-out
revocation, screen frames, catalogue admission, navigation and the clipboard.
It also checks that quitting removes a login from **Signed-in apps** when the
shell cannot save its refresh token.
It presses **Continue in browser** and opens the captured approval address.
After **Cancel**, it checks for **Check your browser** and **Open browser
again** in the window. It checks that the window keeps the original verifier
and return address and sends no exchange request. It presses **Allow** on
the same browser page and delivers the code through a second launch. It
checks that the window signs in and opens the requested page. It opens a
used code and then a valid code on the same callback route to prove a new
document signs in. It reads the clipboard from the main
process and awaits the result. The smoke and the proof save screenshots under
`.context/m5/` only when `MKC_DESKTOP_CAPTURES=1` is set, as in
`MKC_DESKTOP_CAPTURES=1 cargo xtask check --suite cloud-desktop`. CI does not
set the variable. No check reads the screenshots, and every check runs with or
without the variable.

## Evidence of a Failed Run

Each launch writes a Chromium log in its profile. Every Chromium process of
the launch, the GPU process included, writes to that one log. With
`MKC_DESKTOP_CAPTURES=1`, the log also holds Chromium's level-1 verbose lines,
and a failed screenshot of an Electron window prints the error and the whole
Chromium log of the window's launch.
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
itself only warns, and it never changes the result of the test.

When the offline check of the global setup or the test fails, the run keeps
its Electron profile under `.context/m5/`. This also holds for a timeout and
for a failed close. The run prints the path of each Chromium log and frame
record, the first error of the record, and the last 200 lines of each frame
record. A failed test prints them before it closes the shell. A passed run
removes its profile only after its shell closed and its result is final. A
failed close never replaces the first error of the run.

## Key Code

- [Profile test](./profiles.spec.ts): a fresh scratch parent holds an
  isolated Electron profile.
- [Global setup](./global-setup.ts): the offline check, with no API.
- The desktop proof, `desktop.spec.ts` with its viewer proof `viewer.ts`, is
  in `apps/app-browser-tests/desktop`. It waits for the screen frames and
  proves the catalogue admission.
- [Profile run](./profile-run.ts): the `shell` fixture of the test and
  `withProfile` of the global setup, which keep the profile of a failed run.
- [Shell helpers](./shell.ts) and [launch output](./electron-output.ts): each
  launch with its Chromium log and frame record, the screenshots on request,
  and the printout of a kept profile.
- [Frame record](./frame-record.ts): the init script and the binding that
  write the record.
- [Host double](./host-double.ts): `HostDouble`, a fake host child with
  standard streams, a signal record and a close event. `hostFixture` builds
  the host supervisor over it with a fake CLI lookup and mock timers.
- [Repository store tests](./repository-store.test.ts): the order of adding,
  the kept configuration path, a damaged file and a failed rename.
- [Git reader tests](./git-reader.test.ts): the main worktree first, the
  checkout list, the configurations, the fallback to LF records when Git
  exits with status 129, and the result outside a repository.
- [Login PATH tests](./login-path.test.ts): the one shared read and the
  fallback to the app's own `PATH`.
- [Host CLI tests](./host-cli.test.ts): the upward lookup inside the checkout
  and the version floor.
- [Host state tests](./host-states.test.ts): each host state from the CLI
  lookup, `hello`, the lines and the ends of the host. `open` looks up the CLI
  again after a missing CLI, starts a new host after a failure, and gives a
  running host with no new lookup or start.
- [Host lifecycle tests](./host-lifecycle.test.ts): **Try again**, the idle
  stop with its signals, the stop at quit, and the host states that reach the
  window. `open` waits for the close after an idle stop or an exit, then
  starts one new host.
- [Local IPC tests](./local-ipc.test.ts): the frame guard of each handler,
  the folder checks, the checkout ID check and the update check.
