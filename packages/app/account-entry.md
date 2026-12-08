# Account Entry

Status: On a compact screen, the full-screen Billing route does not go back to
the form yet, and the tab does not record the form when Checkout starts.
[Milestone 8: App of the way back and the Checkout record](../../plans/project-visibility-on-create.md#milestone-8-app-of-the-way-back-and-the-checkout-record)
builds both.

This is the account entry guide for the [App package](./README.md).

Sign-in is one magic-link process for new and returning readers; GitHub
sign-in, connection and App installation each land on their own route. Where
the API's configuration answer names a shared account, as a PR preview's
does, sign in also takes that account's password under the email form, as
[Preview sign-in](../../docs/protocol/cloud/preview-sign-in.md#sign-in-section)
defines. A
credential leaves the address before the router records it, and an accepted
`returnTo` destination survives email, GitHub, desktop grant and password
sign-in byte for byte or becomes `/dashboard`. Inside the desktop shell, sign in and sign
up open the browser instead: the entry keeps a verifier in its tab and opens
`/connect/desktop` for the verifier's challenge, that page names the
browser's account and after **Open Mokly** hands the app a one-use grant
through `mokly://auth/desktop/callback`, and `/auth/desktop/callback` in the
window exchanges the grant with the verifier. In the shell the GitHub actions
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
the plan's consequence. An owner gets **Open billing**, which opens the Billing
pane over the form, and everyone else reads “Ask an owner to upgrade to Team.”
**Create project** stays disabled while Private is chosen on Free. Each form
keeps its answers in the tab until it creates the project. On a compact
screen, the full-screen Billing route goes back to the form, and its way back
shows the form's title. When the owner starts Checkout from that Billing pane,
the tab records the form, and the Checkout landing returns there, so an owner
who upgrades comes back to the filled form. The form rules are in
[Product accounts and roles](../../docs/protocol/cloud/product-accounts-and-roles.md#accounts-and-onboarding),
the way back's are in
[Settings dialog](../../docs/protocol/cloud/settings-dialog.md#history-and-entry-points)
and the return's are in
[Billing subscriptions](../../docs/protocol/cloud/billing-subscriptions.md#return-to-the-page).
