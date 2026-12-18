# Product Mockups: Mac App

This inventory is part of [Product mockups](./product-mockups.md).
Its paths match the current source and generated catalogue.

## Mac App

The Mac app's window has no title bar, as
[Desktop bundle and origin](./desktop-bundle.md#mac-window) requires. macOS
draws the window buttons over the start of the window, centred in the 48px top
bar, and every top bar starts its content after them. Three drawings show the
space that the buttons take, one for each composition of a top bar. Every
other screen with a top bar uses one of these compositions.

| Path                                | Owner screen                | Draws                                                                                    |
| ----------------------------------- | --------------------------- | ---------------------------------------------------------------------------------------- |
| `product/viewer/standalone/mac-app` | `product/viewer/standalone` | The ready viewer; the package's mark and the cloud's slots start after the buttons       |
| `product/account/sign-in/mac-app`   | `product/account/sign-in`   | Sign in; the buttons sit over the empty start of the account header                      |
| `product/settings/sections/mac-app` | `product/settings/sections` | Settings; the buttons stay above the dialog's backdrop, and the compact bar starts after |

The viewer and sign-in drawings are screens beside their owners. The
settings drawing is a variant of its owner, after its three states. Each
drawing links to the other two below its screen, and to local mode's
canonical drawing.

The desktop view of each drawing is a wide window. The mobile view is a narrow
window, because the window can be narrower than the breakpoint and then shows
the compact composition. The narrow window's compact settings bar is 48px
high, as every top bar is, so the buttons line up with its controls. A phone
keeps its taller bar. A screen with no top bar, such as Not found, gets an
empty 48px band at its top that moves the window, and its content starts below
the band. A window in full screen looks the same as in a browser. Neither has
a drawing.

The registered `design/window-controls` illustration draws the buttons. It is
decorative, hidden from assistive technology, and coloured with the window
button tokens of [Design tokens: colour](./design-tokens-color.md).

## Local Mode

Local mode shows the live screens of a checkout on the reader's computer, as
[Desktop application](./desktop-app.md#local-mode) describes. Its drawings sit
in `product/viewer/standalone/local`, in the Mac app's window, and link to each
other below their screens. The screen modules are the `local-*.tsx` modules under
`src/screens/product/viewer/`, with their words and data in
`src/fixtures/local-mode.ts`.

The ready local viewer is the ready viewer with local mode's content in its
bar. The full bar holds the repository's folder in the project trigger's
place, the checkout pill and the reader's avatar, or Sign in while the app is
signed out. The pill names the checkout's branch with the Local mark, or with
Starting or Stopped while the checkout's screens are not live. It draws no
short SHA. History, Share and New branch's + are left out, and the Changes tab
has no Mokly check, because a checkout has no publication. The compact bar
keeps the pill and More. A checkout whose screens are not live draws the
cloud's own bar in this composition above one stage card. The first run draws
the window's account panel, as Sign in in the Mac app does. It picks the
configuration in the Config path field of the cloud's create-project step.
The repository control opens Repositories, as the cloud's project control opens
Projects. Repositories lists each added repository with its folder, marks the
current one, and offers Add repository. A signed-in app with no repository
opens on Projects, whose footer offers Add repository too. On the compact bar,
More holds the repository in the cloud's project row, which opens
Repositories, above the account rows.

The local Agent tab keeps the tab row and leaves out the branch line, because
the pill names the branch. A session takes its title from its first message.
The line over the composer names the kind of Claude login. A draft from the
row's + draws the start place picker under the composer, and its menu opens
above the picker. No credit line, spent notice, Team card, sign-in notice or
sandbox step shows.

| Path                                               | Draws                                                                   | Variants                                                           |
| -------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `product/viewer/standalone/local`                  | A checkout's live screens, signed in                                    | `signed-out`, `repositories`, `more`                               |
| `product/viewer/standalone/local/switcher`         | The Local group of checkouts above the matched project's branches       | `signed-out`, `offline`, `failed`, `no-project`                    |
| `product/viewer/standalone/local/first-run`        | No repository: Choose folder and Sign in                                | `adding`, `configurations`, `no-configuration`, `signed-in`        |
| `product/viewer/standalone/local/first-run/folder` | A folder in no Git repository: Choose another folder                    | `unreadable`, `add-refused`, `untracked-path`                      |
| `product/viewer/standalone/local/host`             | The host starts: Starting in the pill and the stage's waiting card      | `failed`, `cli-missing`, `cli-old`, `cli-new`                      |
| `product/viewer/standalone/local/agent`            | A running turn on the reader's Claude subscription                      | `claude-signed-out`, `api-key`, `claude-missing`                   |
| `product/viewer/standalone/local/start`            | A draft with the start place picker open on Local checkout              | `new-worktree`, `cloud-signed-out`, `unpushed`, `cloud-no-project` |
| `product/viewer/standalone/local/start/cloud`      | The picker open with Cloud disabled: GitHub is not connected            | `github-again`, `no-plan`, `not-on-github`                         |
| `product/viewer/standalone/local/start/worktree`   | The new worktree's setup runs, over the start checkout's dimmed screens | `failed`                                                           |

The switcher's Local group lists each checkout with its branch, Live, Starting
or Stopped, and its folder. A Starting or Stopped row leads to the host's
start, because opening a checkout starts its host. The
`signed-out`, `offline`, `failed` and `no-project` variants keep the Local
group. In place of the published branches, they draw Sign in, the offline line
with Try again, the cloud switcher's failure with the request reference and Try
again, or Create project, which opens the create-project step.

`first-run/folder` draws the folders that do not add, in the account panel of
an add. A folder in no Git repository names the folder and offers Choose
another folder. `unreadable` offers Try again and Choose another folder.
`add-refused` keeps the configuration step and draws the write-failure fragment
on Open, with no reference, because Mokly did not answer. `untracked-path`
keeps the configuration step after Open sent a Config path that the checkout
does not track: the field keeps the path and says the cause as its error, the
found row offers the one configuration that the checkout tracks, and Open
keeps its label.

The start place picker disables Cloud while a start there would fail, and the
row's one line says what makes Cloud available. The start place's drawing
holds the sign-in and the matched project. `start/cloud` holds a missing start
right, a GitHub token to renew, a plan with no agent branches and a branch that
is not on GitHub. The local Agent tab draws `claude` signed out and `claude`
missing as a notice in the composer's place, with Try again.
