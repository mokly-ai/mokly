# Product Mockups: Desktop App

This inventory is part of [Product mockups: account](./product-mockups-account.md).
It lists the drawings of desktop sign-in, of the desktop app's web setup and
of its billing actions.
Its paths match the current source and generated catalogue.

## Desktop App

These drawings carry [Desktop sign-in](./desktop-sign-in.md), the
[web setup](./desktop-app.md#web-setup) and the
[billing](./desktop-app.md#billing) of the desktop app. The window's entry
and landing are signed out, so their header names nobody. The approval page
is in the browser, so its header names the reader.

| Path                                                     | What it draws                                                                                                                                                                                                                                                                                 |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `product/account/sign-in/desktop`                        | The window's entry: **Sign in to Mokly** and **Continue in browser**; its `waiting` variant draws **Check your browser** and **Open browser again**                                                                                                                                           |
| `product/account/sign-up/desktop`                        | The same entry titled **Create your account**, with the same `waiting` variant                                                                                                                                                                                                                |
| `product/account/oauth-authorize/desktop`                | The approval page for the Mokly app: **Sign in to the Mokly app**, "Signed in as" with the reader's email, the access **Everything you can do in Mokly**, **Allow**, **Use another account** and **Cancel**; its `done` variant draws **Continue in the Mokly app** with **Open Mokly** alone |
| `product/account/callback/desktop-expired`               | The window's landing: **This sign-in has expired** and **Back to sign in**; its `failure` variant draws **We couldn’t sign you in** with the reference                                                                                                                                        |
| `product/settings/account/desktop`                       | A variant of the account pane: **Connect GitHub** in the window, for a reader without GitHub                                                                                                                                                                                                  |
| `product/settings/github/desktop`                        | A variant of the GitHub accounts pane: **Add GitHub account** in the window                                                                                                                                                                                                                   |
| `product/account/install-app/desktop`                    | A variant of the install step: **Install on GitHub** in the window                                                                                                                                                                                                                            |
| `product/account/choose-repository/private/desktop`      | The repository step in the window with Private chosen on Free: **Upgrade** with the external glyph                                                                                                                                                                                            |
| `product/account/choose-repository/private/desktop/team` | Its variant once the plan reads Team: Private still chosen, no plan line and **Create project** enabled                                                                                                                                                                                       |
| `product/settings/billing/desktop`                       | The Billing pane on the free plan: **Upgrade to Team** in the window                                                                                                                                                                                                                          |
| `product/settings/billing/desktop/team`                  | Its variant on Team: **Manage billing** in the window                                                                                                                                                                                                                                         |

The two entry screens stand beside sign in and sign up, in their folders. The
approval page for the Mokly app stands beside the approval page of
[OAuth pages](./product-mockups-account.md#oauth-pages), in its folder. Its
write, its refusal, its invalid request and its session wait draw as the
CLI's do, so it adds only the done state. **Cancel** returns to the window's
entry. The redirect of a signed-out browser to sign in has no drawing.

The window opens Checkout in the browser and stays on the repository step, so
its **Upgrade** leads to the `team` variant: the window reads the plan again
when it gets focus, and once the plan reads Team, the plan line goes and
**Create project** leads to `product/account/project-created/private`.

Every action that leaves its surface carries the external glyph:
**Continue in browser**, **Open browser again**, **Allow** and **Cancel** of
the approval page, **Open Mokly**, the three GitHub actions and the three
billing actions of the window drawings. These include the setup form's
**Upgrade**. The connect situation of the install
screen has no window drawing, because only a GitHub return reaches it, and
that return lands in the browser.
