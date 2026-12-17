# Local Mode

This is the local mode guide for the [App package](./README.md). In the
[desktop shell](../desktop/README.md), local mode shows the screens of a
checkout on the reader's computer. The shell keeps the repositories, starts one
local host for each opened checkout, and gives the page the
`window.moklyDesktop` bridge, as its
[local mode guide](../desktop/local-mode.md) says. The app reads the bridge and
mounts the viewer on the serve of the host.
[Desktop local mode](../../docs/protocol/cloud/desktop-local-mode.md) holds the
rules, [Local route](../../docs/protocol/cloud/viewer-address-state.md#local-route)
holds the address, and
[Local screens](../../docs/protocol/cloud/viewer-host.md#local-screens) holds the
source of the screens.

## The Local Route

`/local/{checkoutId}` opens one checkout. A catch-all route and an index route
under `app/local/` take the addresses under `/local` and render `LocalRoute`.
Expo Router ranks a route with more static segments first, so a cloud route
under `app/[workspace]/` can match an address under `/local` first, such as
`/local/{checkoutId}/settings/access`. For such an address,
`app/[workspace]/_layout.tsx` shows the not-found screen before any workspace
screen mounts. `LocalRoute` reads the path with `localCheckoutId`. It shows the
not-found screen in these cases:

- The page has no bridge, as on the web.
- The path is not exactly `/local/{checkoutId}`, such as `/local` or
  `/local/{checkoutId}/screens`.
- No added repository holds the checkout.
- `open` gives null for the checkout.

The route reads no session and makes no API request, so it opens signed out
and offline. Before the first repository read answers, it draws the loading
viewer. It calls `open` once for each mount of a checkout. A restart of the
effect in the same mount shares that call.

The stage mounts the viewer when the host is `running` and its serve is
`ready` with a valid origin. In every other state, the stage draws the empty
loading viewer. A `version` error of the package shows the stage's
version-failure card, with **Reload**. The failure stays until serve reports
another origin. While the host is not ready, the stage draws the loading
viewer. When the same origin is ready again, the card comes back.

The selection lives in the query, as on the publication route. The `panel`
key takes `repositories` or `switcher`, and the route corrects every other
panel away. Each route passes its own panel list to `readViewerState` and
`viewerHref`, so the writer writes only a panel that the reader keeps. The
route writes a corrected selection back to the address. The document title and
the screen-reader heading are the name of the repository.

`src/navigation/local-path.ts` imports nothing. The desktop shell compiles it
into its own bundle, as `dist/app/src/navigation/local-path.js`, and decides
the checkout that the window shows with `localCheckoutId`. So the route and the
shell read the address with one function.

## The Local Store

`readLocalBridge` reports whether `window.moklyDesktop` is available.
`localStore` keeps one store for each bridge for the life of the page, so every
reader of the bridge shares one host-event subscription and one repository
state.

- The store subscribes to `onHostState` before its first `repositories()`
  read, so it misses no host change.
- The newest read wins. An older read that answers later is dropped.
- The newest host event of a checkout wins over every read, also over a read
  that answers after the event.

The route asks the store to read again on each mount and on each new checkout.

## Local Screens

`ViewerHost` takes three catalogue kinds: `publication`, `live` and `local`.
The `local` kind holds the serve origin and an `onError` callback. For it, the
host passes `{origin}/mokly-viewer/index.json` as the index, `serveLiveSource`
for the origin as the live source, no host transport, and
`postMessageAdapter({ frameOrigin: origin })` as the frame adapter. The viewer
reads the index and the entry details itself, with no credentials. The host
mounts a new viewer for each new origin.

## The Project Match

The switcher of the local viewer shows the branches of the cloud project that
matches the open checkout. The bridge gives each checkout its `origin`, the
host, owner and name of the `origin` remote of that checkout, or null. The
match takes the origin of the open checkout and the configuration path of its
repository.

- `canonicalRepository` gives the spelling that a cloud project stores: the
  identity in lowercase, `owner/name` for `github.com`, and `host/owner/name`
  for another host. A GitHub identity with a nested owner has no spelling,
  because GitHub has no nested owners.
- `matchesProject` compares that spelling with the project's `repository`,
  with an ASCII case-insensitive compare, and the configuration path exactly.
- `readProjectMatch` lists the account's projects. It reads at most 4
  projects at a time, in the order of the list, and skips a project whose read
  gives `not-found`. It stops after the batch that holds the first match, and
  gives that match. A checkout with no spelling reads no project.
- `useProjectMatch` gives the switcher one of these states: `signed-out`,
  `reading`, `offline`, `failed`, `none` and `matched`. A read that gets no
  response is `offline`. Both `offline` and `failed` give a retry, of the
  session read or of the project read.

No screen uses `useProjectMatch` yet.

## Key Code

- `app/local/[...rest].tsx` and `app/local/index.tsx` — the two routes that
  render `LocalRoute`.
- `app/[workspace]/_layout.tsx` — the workspace layout, which shows the
  not-found screen for an address under `/local` before any workspace screen
  mounts.
- `src/navigation/local-path.ts` — `isLocalAddress`, `isCheckoutId`,
  `localCheckoutId` and `localPath`, shared with the desktop shell.
  `isLocalAddress` is true for `/local` and every path under it, not for
  `/local-team`.
- `src/local/bridge.ts` — `readLocalBridge`, the bridge or `unavailable`.
- `src/local/store.ts` — `localStore`, the one store of each bridge.
- `src/local/project-match.ts`, `src/local/project-match-read.ts` and
  `src/local/use-project-match.ts` — the match rule, the bounded project
  reads, and the switcher's match state.
- `src/screens/local/local-route.tsx` — `LocalRoute`: the address, the
  repository read, the `open` call, the title and the selection.
- `src/screens/local/local-stage.tsx` — `LocalStage`: the serve origin, the
  loading viewer, the version-failure card and the `local` viewer mount.
- `src/viewer/selection.ts` — `localPanels`, the panels of the local route:
  `repositories` and `switcher`.
- `src/viewer/host.ts` and `src/viewer/published.web.tsx` — the `local`
  catalogue kind and its mount.

The [testing guide](./testing.md) names the tests of local mode.
