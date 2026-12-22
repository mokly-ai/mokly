# Local Mode

This is the local mode guide for the [App package](./README.md). In the
[desktop shell](../desktop/README.md), local mode shows the screens of a
checkout on the reader's computer. The shell keeps the repositories, starts one
local host for each opened checkout, and gives the page the
`window.moklyDesktop` bridge, as its
[local mode guide](../desktop/local-mode.md) says. The app reads the bridge and
mounts the viewer on the serve of the host.
[Desktop local mode](../../docs/protocol/cloud/desktop-local-mode.md) holds the
rules, [Local route](../../docs/protocol/cloud/desktop-local-mode.md#local-route)
holds the address, and
[Local screens](../../docs/protocol/cloud/viewer-host.md#local-screens) holds the
source of the screens.

## The Start

In the desktop app, `HomeRedirect` renders `DesktopHome` at `/dashboard`, as
[Opening the app](../../docs/protocol/cloud/desktop-local-start.md#opening-the-app)
says. `DesktopHome` reads the repositories and gives them, the last checkout
and the session state to `dashboardStart`.

- While an added repository holds the last checkout, the start opens it at
  once. It does not wait for the session read, so the app opens offline.
- Otherwise the start waits for the session read. Signed out, or after the read
  failed, it opens the first checkout of the first repository that lists one,
  which is that repository's main worktree. A repository whose folder Git
  cannot read lists no checkout. With nothing to open, it opens the first run
  at `/local`.
- Signed in, it renders `Resolver` of `home-resolver.tsx`, as a browser does.
  With nothing to open, `Resolver` opens Projects over the reader's project.

While the start waits, it draws `HomeWait` with the identity's waiting form.

`src/navigation/last-opened.ts` keeps the last place in `localStorage`, beside
the last project. `mokly.last-checkout` holds the checkout that the window
showed last, while it is the last place. `mokly.repository-checkouts` holds the
last checkout of each repository, by the folder of the repository. The local
viewer writes both keys when it shows a checkout. `writeLastProject` removes
the last checkout, so an opened cloud project is the last place again. Only
the desktop app writes the checkout keys.

## The Local Route

A catch-all route and an index route under `app/local/` take the addresses
under `/local` and render `LocalRoute`. Expo Router ranks a route with more
static segments first, so a cloud route under `app/[workspace]/` can match an
address under `/local` first, such as `/local/{checkoutId}/settings/access`.
For such an address, `app/[workspace]/_layout.tsx` shows the not-found screen
before any workspace screen mounts.

`LocalRoute` shows the not-found screen when the page has no bridge, as on the
web. At `/local` exactly, it renders `LocalIndex`. For every other path, it
reads the checkout with `localCheckoutId`, and it shows the not-found screen in
these cases:

- The path is not exactly `/local/{checkoutId}`, such as
  `/local/{checkoutId}/screens`.
- No added repository holds the checkout.
- `open` gives null for the checkout.

The route waits for no session read and makes no API request of its own, so it
opens signed out and offline. Before the first repository read answers, it
draws `LocalWait`. It calls `open` once for each mount of a checkout. A restart
of the effect in the same mount shares that call.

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

## The First Run And The Add

`LocalIndex` renders `/local` exactly: the first run and the steps of an add.
[The first run and the add](./local-add.md) describes them.

## The Local Viewer

`LocalViewerScreen` draws one checkout. Its bar comes from `localSlots`: the
repository control in the project control's place, the checkout pill, and the
identity, or **More** on the compact bar. `useLocalIdentity` gives the
identity from the session read: the avatar, **Sign in**, the avatar's waiting
form, or nothing after a failed read. Each **Sign in** calls
`useDesktopSignIn` with the current address as the return, so the approval page
opens in the browser and the window stays on the checkout. A press reads the
flow that the tab keeps at that moment: it keeps that flow's verifier and makes
the current address its return, or it starts a flow.

- `CheckoutTrigger` is the pill. `checkoutShows` gives its word from the kind
  of the stage that `hostStage` gives: Local, Starting, or Stopped with the
  failed or the none mark. `checkoutName` gives the running host's branch,
  else the checkout's branch, else the last segment of its folder.
- `LocalStage` shows the live screens while serve is ready. It takes the serve
  URL from the ready stage of `hostStage`, and an unusable URL draws the
  loading placeholder. In every other state, `hostStage` picks the card that
  `HostStateCard` draws in the stage: the wait, the Failed card with its
  message and **Try again**, or a card for each CLI state. Each card action
  waits while its bridge call runs.
- A `version` error of the package shows the stage's version-failure card,
  with **Reload**. The failure stays until serve reports another origin. While
  the host is not ready, the stage draws the host's card. When the same origin
  is ready again, the version-failure card comes back.
- `LocalPanelHost` opens Repositories from the repository control and the
  switcher from the pill. The project match is read only while the switcher is
  open.
- `LocalSwitcherPanel` draws the search, the Local group of `checkoutRows`,
  and the cloud part of `useCloudPart`. A Local row says Live, Starting or
  Stopped by `checkoutRowState`. A row of another checkout whose host is
  stopped says Stopped. The current row says Current and leads nowhere: a plain
  Enter on it closes the panel, and Command or Control with Enter does nothing.
- `RepositoriesPanel` draws `repositoryRows` and **Add repository**. Another
  repository's row opens its last checkout, or else its main worktree.
- `LocalMoreMenu` and `LocalMoreSheet` hold the repository row, then **Sign
  in** or the account rows by the session. While the session read runs or
  fails, the repository row is the only row. Both use the shared frames of
  `src/viewer/more-frame.tsx`, as the cloud's More does.

In the desktop app, the Projects panel adds **Add repository** beside
**Create project** and **Create workspace**, through `BridgeAddRepository`. The
web app shows no such action.

## The Local Store

`readLocalBridge` reports whether `window.moklyDesktop` is available.
`localStore` keeps one store for each bridge for the life of the page, so every
reader of the bridge shares one host-event subscription, one repository state
and the steps of the add in progress.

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

`useCloudPart` turns the match state into the cloud part of the switcher: the
matched project's branches and pull requests, or Sign in, the offline line,
Create project, the cloud switcher's failure, or its waiting groups.
`useCreateProject` reads the reader's workspaces when **Create project** is
pressed, and opens the create-project step of the first workspace, or the
create-workspace step with no workspace.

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
- `src/navigation/last-opened.ts` — `readLastCheckout`,
  `readRepositoryCheckouts` and `writeLastCheckout`, the last checkout and the
  last checkout of each repository, beside the last project.
- `src/navigation/use-desktop-sign-in.ts` — `useDesktopSignIn`, the window's
  sign-in with a return address, which the desktop entry screen and local
  mode's **Sign in** share. Each press calls `openDesktopSignIn` of
  `desktop-sign-in.ts`, which keeps the tab's flow or starts one.
- `src/local/bridge.ts` — `readLocalBridge`, the bridge or `unavailable`.
- `src/local/store.ts` — `localStore`, the one store of each bridge: the
  repositories with their hosts, and the steps of the add in progress by key.
- `src/local/start-rule.ts` — `dashboardStart`, `localIndexStart` and
  `repositoryCheckout`, the start rules and the checkout that a repository
  opens. Every start reads the checkout to open from one helper.
- `src/local/add-flow.ts` — `AddStep`, `AddRefusal`, `afterRead` and
  `afterAdd`, the steps of an add, the cause of a refused add, and what each
  answer leads to.
- `src/local/add-history.ts` — `pushAddStep`, `showAddStep`, `addStepKey` and
  `useAddStep`, one history entry at `/local?add={key}` for each step.
- `src/local/use-add-flow.ts` — `useAddFlow`, the bridge calls of an add and
  the control that waits on each.
- `src/local/host-view.ts` — `checkoutShows`, `checkoutRowState`, `hostStage`,
  `checkoutName` and `homeRelative`: what the pill, a row and the stage say of
  a host, and how a checkout and a folder read.
- `src/local/local-rows.ts` — `checkoutRows` and `repositoryRows`, the rows of
  the Local group and of Repositories.
- `src/local/use-create-project.ts` — `useCreateProject` and
  `createProjectHref`, where **Create project** leads.
- `src/local/project-match.ts`, `src/local/project-match-read.ts` and
  `src/local/use-project-match.ts` — the match rule, the bounded project
  reads, and the switcher's match state.
- `src/screens/app/desktop-home.tsx` — `DesktopHome`, `/dashboard` in the
  desktop app.
- `src/screens/app/home-resolver.tsx` — `Resolver` and `HomeWait`, the
  browser's `/dashboard` resolution, which can open Projects for the desktop
  app.
- `src/screens/local/local-route.tsx` — `LocalRoute`: the bridge check,
  `/local` exactly, the address, the repository read and the `open` call.
- `src/screens/local/local-index.tsx` — `LocalIndex`, `/local` exactly: the
  step of an add, the first run, or the start of local mode.
- `src/screens/local/first-run-screen.tsx` — `FirstRunScreen`, the first run
  and the steps of an add in the account panel.
- `src/screens/local/configuration-step.tsx` — `ConfigurationChoice`,
  `ReadingConfiguration` and `AnotherFolder`, the configuration step and
  **Choose another folder**. The step draws `ConfigPathField`, the
  create-project step's select, and reads the path that it holds with
  `heldConfigPath` of `src/screens/account/config-path.ts`.
- `src/screens/local/local-viewer-screen.tsx` — `LocalViewerScreen`: the bar,
  the stage, the panels, the settings dialog, the title and the last-checkout
  write.
- `src/screens/local/local-panel-host.tsx` — `LocalPanelHost`, the one open
  panel: Repositories or the switcher.
- `src/screens/local/local-identity.ts` — `useLocalIdentity`, the bar's
  identity from the session read.
- `src/screens/local/local-wait.tsx` — `LocalWait`, the viewer's waiting form
  while local mode reads.
- `src/screens/local/local-stage.tsx` — `LocalStage`: the serve origin, the
  host's card, the version-failure card and the `local` viewer mount.
- `src/viewer/local/local-bar.tsx` — `localSlots`, local mode's content in the
  bar's slots.
- `src/viewer/local/local-pill.tsx` — `CheckoutTrigger`, the checkout pill.
- `src/viewer/local/local-switcher.tsx` and
  `src/viewer/local/local-switcher-cloud.tsx` — `LocalSwitcherPanel` and
  `useCloudPart`, the switcher and its cloud part.
- `src/viewer/local/repositories-panel.tsx` — `RepositoriesPanel`,
  `AddRepositoryAction` and `BridgeAddRepository`.
- `src/viewer/local/local-more.tsx` — `LocalMoreMenu` and `LocalMoreSheet`.
- `src/viewer/local/host-states.tsx` — `HostStateCard` and `useBridgeCall`,
  the stage's cards and their waiting actions.
- `src/viewer/local/local-glyphs.tsx` — `LocalGlyph`, the folder and laptop
  glyphs, and `CheckoutMark`, the pill's mark of the host's state in the tone
  of `checkoutTones`.
- `src/viewer/more-frame.tsx` — `MoreMenuFrame` and `MoreSheetFrame`, the
  frames of More that the cloud and local mode share.
- `src/viewer/selection.ts` — `localPanels`, the panels of the local route:
  `repositories` and `switcher`.
- `src/viewer/host.ts` and `src/viewer/published.web.tsx` — the `local`
  catalogue kind and its mount.

The [testing guide](./testing.md) names the tests of local mode.
