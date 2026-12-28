# Desktop Bundle And Origin

This is the bundle and window sub-contract of
[Desktop application](./desktop-app.md): the privileged scheme and the
desktop origin from which the shell serves the web export, the renderer
settings, the window lifecycle and the Mac window.

## Origin And Export

Before the application is ready, the shell registers the privileged scheme
`mokly-app` as standard and secure, with fetch and CORS support. The page
origin is `mokly-app://desktop`, the **desktop origin**; the servers, the
web application and the shell pin the same literal
through a shared fixture. The shell owns one main window and loads
`mokly-app://desktop/dashboard` at start, which resolves to the reader's last
project or to account entry exactly as [Navigation](./product-navigation.md)
describes.

The scheme handler serves the export with its own lookup rule. `/_health` and
`/_config` return 404, because the shell has no health or configuration route.
Every other path that names an existing file resolves from the export root,
also when the name has no extension. Any other extensionless path falls back
to `index.html`, and a missing asset returns 404. A path that escapes the root
or follows a symlink outside it is 404, so the response does not disclose
whether an outside file exists. Malformed percent escapes return 400, and only
GET and HEAD are answered. Every response carries
`X-Content-Type-Options: nosniff` and the `Content-Security-Policy` of the
[web app](./web-app.md#builds-and-serving), with `'self'` now the desktop
origin; nothing is served over a network, so there are no cache headers.

The two baked origins stay the hosted ones. The public app origin supplies the
addresses the product shows. [Outbound links](./web-product-shell.md#outbound-links)
defines the site-link origins and the app-origin fallback. The page recognizes
the shell by its own location protocol, `mokly-app:`. Inside the shell the app
signs in through the browser, opens GitHub setup on the web and opens Stripe's
pages in the browser, as [Desktop application](./desktop-app.md#sign-in)
defines.

Renderer settings are fixed: context isolation on, sandbox on, Node
integration off, web security on, no `webview` tag, no insecure content, and
one preload script. Its bridge gives the page the access token of
[Desktop sign-in](./desktop-sign-in.md#tokens-in-the-shell), and
[local mode](./desktop-app.md#local-mode) adds one method to it. The shell
grants
`clipboard-sanitized-write` only to the main frame on `mokly-app://desktop`.
Both permission requests and checks use this rule. All other requests and
checks are denied, including clipboard reads and requests from catalogue
frames or same-origin subframes.

## Window Lifecycle

Offline, the page loads and renders. The session read then fails, and the
application shows its session error state with **Try again**, exactly as it
does in a browser when the API is unreachable; the local-mode plan adds the
path that reaches the viewer with a local source and no session.

The shell takes the single-instance lock, so a second launch hands its
arguments to the running instance. It remembers the window's size and
position. Closing the window on macOS keeps the application running and the
Dock icon reopens it; on Linux closing the window quits. The menu is the
platform default plus **Back** and **Forward** at the end of View, with ⌘[
and ⌘] on macOS and Alt+Left and Alt+Right on Linux, and **Check for
updates** in Help. The window has no browser controls, so Back and Forward
give every page that the app opens a way back. A sign-in handoff clears the
window's history once its landing loads, so Back never returns to the blank
reset page or to the signed-out pages. There is no shell settings
surface, because [Settings dialog](./settings-dialog.md) owns settings and the
shell has nothing to configure. It shows no notifications, because they need
an event channel that the cloud does not provide.

Both reopen events, Dock activation and a second launch, focus an existing
window or create one and load the dashboard. A
[sign-in handoff](./desktop-sign-in.md#sign-in-handoff) can replace the initial
dashboard load without quitting the app. Navigation failures warn and leave the process
running; configuration and initialization failures still stop startup.
Main-process warnings emit only a fixed operation label and a safe error code.
They omit raw messages, URLs, stacks, causes and arbitrary error fields so a
callback credential cannot enter the log.

## Mac Window

On macOS the window has no native title bar. The native close, minimize and zoom
buttons stay, at the start of the app's own 48px top bar and centred in its
height. Every top bar of the app starts its content after the buttons: the
viewer's top bar, whose package mark and cloud slots follow the buttons as
[Viewer chrome](./viewer-chrome.md#slot-inventory) defines, the account header
and the compact settings bar. In full screen macOS hides the buttons, and the
bars start at their usual padding. In a right-to-left locale the buttons sit at
the end of the bar, and every top bar ends its content before them. The browser
app keeps its usual layout. Linux keeps the native frame and its title bar.

Every screen has a top area that moves the window when the reader drags it:
its whole top bar, or a 48px band at the top of a screen without one. In the
viewer's top bar this is every part that takes no click: the cloud's slots,
the free room between the controls, and the padding beside the buttons. Every
control in that area stays clickable, and so does every dialog, sheet or menu
over it. The area stays active while a dialog or a menu is open, so the window
still moves. While a surface that the viewer package draws, such as its
focused skip link, covers a cloud slot, that slot does not move the window, so
the surface's controls take presses. The slot moves the window again when the
surface goes. While the cloud's own skip link has focus over the viewer's top
bar, the link takes presses over its whole area. The bar's own room beside the
link still moves the window. The page title still names the window in the
Window menu and in Mission Control.

Decision: the buttons sit in the app's own top bar rather than in a native
title bar or in a separate strip that the app draws, because a second bar
above the app's top bar makes the window look unfinished. The viewer package
marks the drag area of its own bar, as
[Shell top bar in a desktop window](../mokly-shell-desktop-window.md) requires, and
the cloud marks its slots. A cloud drag band over the package's bar was
rejected, because the cloud does not style package parts and the package's
controls would then need to opt out of it. A covered cloud part stops moving
the window rather than the cover's controls staying unreachable, because the
cloud can detect any cover without knowing the package's markup. The cloud's
skip link comes before the package's bar in the document, and the bar's later
drag area wins there. So the cloud turns the drag off again after the viewer,
only where the focused link shows, and the link gets the press. A link that moves
below the bar was rejected, because it changes the place of the link in one
window only. A public property that pauses the drag of the whole bar was
rejected, because no other host needs it.
