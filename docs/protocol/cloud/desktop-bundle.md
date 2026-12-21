# Desktop Bundle And Origin

Status: In the Mac window, the focused cloud skip link does not yet take presses where it lies over the free room of the viewer package's top bar. The cloud skip link item (`plans/follow-ups/cloud-skip-link-over-package-bar.md`) adds that.

This is the bundle and window sub-contract of
[Desktop application](./desktop-app.md): the privileged scheme and the
desktop origin from which the shell serves the web export, the renderer
settings, the window lifecycle and the Mac window.

## Origin And Export

Before the application is ready, the shell registers the privileged scheme
`mokly-app` as standard and secure, with fetch and CORS support. The page
origin is `mokly-app://desktop`, the **desktop origin**; the servers, the
web application and the shell pin the same literal
through a shared fixture. The shell owns one main window of
[tabs](#tabs). At start it opens the tabs of the last launch. Without them it
opens one tab on `mokly-app://desktop/dashboard`, which resolves to the
reader's last project or to account entry exactly as
[Navigation](./product-navigation.md) describes.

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

Renderer settings are fixed for each tab's page and for the tab strip:
context isolation on, sandbox on, Node integration off, web security on, no
`webview` tag, no insecure content, and one preload script. The strip's
preload gives the strip only the tab commands. The page's preload bridge gives
the page the access token of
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
platform default plus the [tab commands](#tabs), **Back** and **Forward** at
the end of View, with ⌘[ and ⌘] on macOS and Alt+Left and Alt+Right on Linux,
and **Check for updates** in Help. The window has no browser controls, so
Back and Forward give every page that the app opens a way back. They walk the
history of the active tab. A sign-in handoff loads in the active tab. It
clears that tab's history once its landing loads, so Back never returns to
the blank reset page or to the signed-out pages. There is no shell settings
surface, because [Settings dialog](./settings-dialog.md) owns settings and the
shell has nothing to configure. It shows no notifications, because they need
an event channel that the cloud does not provide.

Both reopen events, Dock activation and a second launch, focus an existing
window or create one. A new window opens the tabs that the last window had,
or the dashboard. A
[sign-in handoff](./desktop-sign-in.md#sign-in-handoff) can replace the initial
dashboard load without quitting the app. Navigation failures warn and leave the process
running; configuration and initialization failures still stop startup.
Main-process warnings emit only a fixed operation label and a safe error code.
They omit raw messages, URLs, stacks, causes and arbitrary error fields so a
callback credential cannot enter the log.

## Tabs

The window shows one or more tabs. Each tab is one page of the export in its
own isolated renderer, with the navigation policy of
[Desktop application](./desktop-app.md#navigation). The tab strip is a
40px bar at the top of the window, above the page. The shell draws it from a
local page of the package, not from the export. It shows the title of each
page, without the trailing ` · Mokly`, and a loading mark. It has a **New
tab** button after the tabs. The active tab has the colour of the app's top
bar. The strip follows the system's light or dark scheme.

- **New Tab**, ⌘T or Ctrl+T, and the strip's **New tab** button open a tab on
  the dashboard at the end of the strip.
- **Close Tab**, ⌘W or Ctrl+W, the close button of a tab, and a middle click
  on a tab close it. The next tab to the right becomes active, or the tab to
  the left at the end. Closing the last tab closes the window.
- **Close Window**, ⇧⌘W or Ctrl+Shift+W, closes the window with its tabs.
- **Next Tab** and **Previous Tab**, Ctrl+Tab and Ctrl+Shift+Tab, end the
  Window menu. ⌘1 to ⌘8 on macOS, and Ctrl+1 to Ctrl+8 on Linux, select a tab
  by position. ⌘9 and Ctrl+9 select the last tab.
- A popup to the desktop origin opens a tab after the page that opened it.
  A modified click opens the tab behind the active tab.
- After a sign-out in one tab, the shell reloads every other tab, so no tab
  keeps the signed-out account's pages.

When the window closes, the shell saves the address of each tab and the
active tab in the profile. The next window opens them again. It keeps only
desktop-origin addresses, at most 50, and never the sign-in landing.

## Mac Window

On macOS the window has no native title bar. The native close, minimize and
zoom buttons stay, at the start of the tab strip and centred in its height.
The strip starts its tabs after the buttons. Page zoom does not change the
strip, so the buttons never move. In full screen macOS hides the buttons, and
the strip starts at its usual padding. The pages below the strip get no
window controls overlay, so every top bar of the app keeps its usual padding,
as in the browser app. Linux keeps the native frame and its title bar, with
the strip below it.

The free room of the strip moves the window when the reader drags it. The
tabs and the **New tab** button take presses. Every screen of the app also
keeps a top area that moves the window: its whole top bar, or a 48px band at
the top of a screen without one. In the viewer's top bar this is every part
that takes no click: the cloud's slots and the free room between the
controls. Every control in that area stays clickable, the whole search field
included, and so does every dialog, sheet or menu over it. The area stays
active while a dialog or a menu is open, so the window still moves. While a
surface that the viewer package draws, such as its open search, or a focused
skip link covers a cloud slot, that slot does not move the window, so the
surface's controls take presses. The slot moves the window again when the
surface goes. The page title of the active tab names the window in the
Window menu and in Mission Control.

Decision, 2026-12-21: the buttons sit in the tab strip. The earlier decision
put them in the app's own top bar, because an empty second bar above it made
the window look unfinished. The strip is not empty: it holds the tabs, as in
a browser. Tabs drawn in the app's top bar were rejected, because each top
bar of the export would need a tab slot, and one render error in a shared
renderer would take every tab down.

The viewer package marks the drag area of its own bar, as
[Shell top bar in a desktop window](../mokly-shell-desktop-window.md) requires, and
the cloud marks its slots. A cloud drag band over the package's bar was
rejected, because the cloud does not style package parts and the package's
controls would then need to opt out of it. A covered cloud part stops moving
the window rather than the cover's controls staying unreachable, because the
cloud can detect any cover without knowing the package's markup.
