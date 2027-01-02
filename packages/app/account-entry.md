# Account Entry

This is the account entry guide for the [App package](./README.md).

Sign-in is one magic-link process for new and returning readers; GitHub
sign-in, connection and App installation each land on their own route. Where
the API's configuration answer names a shared account, as a PR preview's
does, sign in also takes that account's password under the email form, as
[Preview sign-in](../../docs/protocol/cloud/preview-sign-in.md#sign-in-section)
defines. A
credential leaves the address before the router records it, and an accepted
`returnTo` destination survives email, GitHub, desktop OAuth and password
sign-in byte for byte or becomes `/dashboard`. In the desktop shell, the
entry keeps the verifier and destination in its tab and opens
`/oauth/authorize` in the browser. **Allow** hands a one-use code to
`mokly://auth/desktop/callback`. The landing asks the shell to exchange it
with the verifier, which only that exchange takes from the tab. If the
browser returns an OAuth error, the landing returns to the entry screen and
keeps the verifier, so a later **Allow** on the same page still signs the
window in. In the shell the GitHub actions
open their own routes on the web, and the window reads the session and the
open screen's GitHub accounts again when it gets focus back. Its billing
actions open Stripe's pages in the browser, and the Billing pane reads the plan
again on focus, after Checkout until Stripe's webhook writes Team. The rules are
[Desktop sign-in](../../docs/protocol/cloud/desktop-sign-in.md),
[web setup](../../docs/protocol/cloud/desktop-app.md#web-setup) and
[desktop billing](../../docs/protocol/cloud/desktop-app.md#billing). An invitation link carries its route through sign-in,
accepts with the invited account's session, and distinguishes an acceptance
that succeeded from a workspace read that failed afterwards. After
acceptance succeeds, the invitation screen keeps that success while it opens
the workspace. A failed workspace read retries that read alone, with the
pending label naming the operation. An acceptance failure keeps one visible
outcome and retry action, with a screen reader announcement. The landing
rules are [Authentication callbacks](../../docs/protocol/cloud/auth-callbacks.md).

A known client, the Mokly CLI or the desktop app, asks for a login on
`/oauth/authorize`. The page checks the request against the shared list of
known clients before any request: a redirect that the client does not own shows
the invalid state, and every other request error goes back to the client's
redirect. A signed-in reader sees the account and what the client asks for,
area by area, and only **Allow** asks the API for a code, which goes to the
client's redirect; **Cancel** answers `access_denied` there. A CLI without a
browser names `/oauth/code`, which shows the code with **Copy code**; the
entry takes the code off its address before the router starts. For any other
client, an outside app, the page asks the API what it knows of the app before it
offers **Allow** or sends an error to the app's redirect. The rules are
[OAuth pages](../../docs/protocol/cloud/oauth-pages.md).

Onboarding is three steps, Workspace, Install and Repository, and the install
step draws for the reader's role: an owner or admin installs the App, a member
is told who can, and a reviewer is told the workspace has no projects yet.
Every role that can create a project also gets **Publish with the CLI
instead**, which opens the CLI form at `/:workspace/-/new/cli`: a project from
a repository the Mokly CLI names on any Git host, with no repository link. An
installation GitHub returns with no flow behind it, from Configure on GitHub or
an install started there, leaves its landing for the connect situation at
`/install?installationId=`, which starts the candidate flow for the workspace
the reader chooses. The repository step groups its select by GitHub account
when the workspace connects several, and the `github` settings pane lists,
removes and adds the workspace's accounts. The step rules are
[Product accounts and roles](../../docs/protocol/cloud/product-accounts-and-roles.md)
and the pane's are [GitHub accounts](../../docs/protocol/cloud/settings-dialog-github.md).

The repository step and the CLI form both offer **Public** or **Private**,
and the choice starts at the plan's default. On Free, choosing Private shows
the plan's consequence. An owner gets **Upgrade**, which starts Stripe
Checkout in one press, and everyone else reads “Ask an owner to upgrade to
Team.” **Create project** stays disabled while Private is chosen on Free. Each
form keeps its answers in the tab until it creates the project. When the tab
leaves for Checkout, it records the form, and the Checkout landing returns
there, so an owner who upgrades comes back to the filled form. On a wide
screen the Billing pane confirms the plan over the form. On a compact screen
the full-screen Billing route confirms it, and its way back shows the form's
title. A refused start shows its cause above **Upgrade**, and where billing is
not configured the form says “Billing opens soon.” above a disabled **Upgrade**
before any press, with no retry. In the
desktop app's window, **Upgrade** opens Checkout in the browser, and the form
reads the plan again when the window gets focus. In a browser, an open form
reads it again when its tab becomes visible, so an upgrade made elsewhere
enables **Create project** with the answers kept. It also reads it again when
the plan refuses its create, so a plan that fell to Free while the form was open
shows the consequence of Private in place of the refusal. The form rules are in
[Product accounts and roles](../../docs/protocol/cloud/product-accounts-and-roles.md#accounts-and-onboarding),
the way back's are in
[Settings dialog](../../docs/protocol/cloud/settings-dialog.md#history-and-entry-points)
and the return's are in
[Billing subscriptions](../../docs/protocol/cloud/billing-subscriptions.md#return-to-the-page).
