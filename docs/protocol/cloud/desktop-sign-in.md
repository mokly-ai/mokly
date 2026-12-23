# Desktop Sign-In

This is the sign-in sub-contract of
[Desktop application](./desktop-app.md#sign-in): the window's entry screen,
the browser step, the scheme handoff and the tokens in the shell.
[OAuth server](./oauth-server.md) defines the server and the client
`mokly-desktop`, [OAuth pages](./oauth-pages.md) the approval page in the
browser, the [desktop landing](./auth-callbacks.md#desktop-callback) the
exchange in the window, and
[Product mockups: desktop app](./product-mockups-account-desktop.md) the
drawings. Copy follows [Product copy](./product-copy.md).

## Flow

1. In the window, the entry screen's action creates a PKCE verifier of 32
   cryptographically random bytes as 64 lowercase hex digits. It keeps the
   verifier and the screen's `returnTo` in browser storage scoped to the
   window's tab, as GitHub flow records are kept, and replaces any earlier
   record.
2. The action opens the approval page on the public app origin as a popup,
   which the shell opens in the system browser. The
   [request](./oauth-server.md#authorization-request) names the client
   `mokly-desktop`, the redirect `mokly://auth/desktop/callback`, every scope,
   the verifier's `S256` challenge, and the computer's name as
   `device_label`.
3. When the browser has no session, the approval page sends the reader to sign
   in first, with any method. It then names the browser's account and waits
   for **Allow**.
4. **Allow** issues a code and opens `mokly://auth/desktop/callback` with the
   code in the same tab. The browser hands the address to the operating
   system, and the page shows its done state. **Cancel** opens the same
   address with the error `access_denied` instead.
5. The shell loads the landing through the [sign-in handoff](#sign-in-handoff),
   and the landing exchanges the code with the verifier for the window's
   tokens.

## Entry Screen

Inside the shell, `/sign-in` and `/sign-up` render the entry screen in the
account-entry panel, in place of the email form and the GitHub and Google
actions. The
screen keeps `returnTo`. It draws no switch to the other entry screen, because
the browser page offers every way in.

| State   | Title                                                                 | Line | Action                  |
| ------- | --------------------------------------------------------------------- | ---- | ----------------------- |
| Default | `Sign in to Mokly` on `/sign-in`; `Create your account` on `/sign-up` | None | **Continue in browser** |
| Waiting | `Check your browser`                                                  | None | **Open browser again**  |

Each action is primary and carries the external glyph, because it leaves the
app. **Continue in browser** starts the flow above and shows the waiting
state. **Open browser again** opens the approval page again with the same
challenge, so a code from either browser tab signs the window in.

## Browser Step

The browser step is the approval page of
[OAuth pages](./oauth-pages.md#approval-page) for the client `mokly-desktop`.
It names everything that the reader can do in Mokly, because the desktop app
asks for every scope. Its **Allow** and **Cancel** carry the external glyph,
because each hands its answer to the app. After **Allow** it shows its done
state, whose **Open Mokly** opens the same address again. When nothing answers
the scheme, the page stays in the done state; the
[sign-in handoff](#sign-in-handoff) names the packages that register it.

## Sign-In Handoff

The code reaches the shell through the `mokly` scheme, which the app's Expo
configuration declares. The scheme was chosen over a loopback listener or
polling for the browser's approval, because the scheme already exists and a
polled approval can be phished.

The shell receives the address through the macOS `open-url` event or, on
Linux, as an argument of the launch or of the second instance. It accepts
exactly `mokly://auth/desktop/callback` with a query that holds one `code` of
64 lowercase hexadecimal characters, the format the API issues, or one
`error` with an optional `error_description`, as RFC 6749 sends them.
Any other scheme address is ignored. The shell creates or focuses the main
window, loads `about:blank`, waits for that document, then loads
`mokly-app://desktop/auth/desktop/callback` with the same query. Every
accepted handoff therefore starts a fresh landing document, even after an
expired code left the window on the same route. The app entry captures the
query before the router starts, and the landing exchanges the code with the
desktop Origin.

Once the callback loads, the handoff clears the window's history.

A code already received in this run is ignored, so repeated **Open Mokly**
presses, which deliver the same code, leave the shell in place. While the
reset and the landing's exchange run, another handoff cannot navigate away
from them, and reset navigation cannot release that guard. After the new
landing commits, the shell watches that landing's own token request. Only that
request's completion or failure, or navigation away from the landing, releases
the guard. An older request or load failure cannot release a newer handoff. A
reset or landing load failure warns and releases only its own attempt.

The scheme is registered by the macOS bundle and by the `.deb` desktop entry.
An AppImage registers it only when the reader integrates the AppImage into the
desktop, so an AppImage that is not integrated cannot receive the code. The
reader integrates the AppImage or installs the `.deb` instead. Another
installed program can claim the same scheme on either platform. The code it
could receive is single use, expires five minutes after issue, and is useless
without the verifier, which never leaves the window.

## Tokens In The Shell

The landing's exchange answers with an access token and a refresh token, as
[OAuth server](./oauth-server.md#tokens) defines. The shell's main process
keeps the refresh token, encrypted with Electron `safeStorage`, and refreshes
it, so the window stays signed in after a relaunch. The page holds the access
token in memory only and gets it through the preload bridge. The app's API
client sends `Authorization: Bearer` with the access token on each request to
the API, and the live channel gets the bearer as its
[protocol value](./live-channel.md#authentication-and-access). The window
holds no session cookie.

If the shell cannot read a saved login, it logs a warning and starts signed
out. It keeps the encrypted file and lets the reader sign in again.

If the shell cannot save the refresh token securely, it keeps it in memory
until the app quits. On normal quit, the shell attempts to revoke that login.
The app still quits if revocation fails.

The shell writes a refresh token only when it can encrypt it. A plain file
would expose the token to other programs the reader runs. Refusing sign-in
would prevent the reader from using the window.

Sign out in the window revokes the window's login, as
[Revoke](./oauth-server.md#revoke) defines, and deletes its tokens.
