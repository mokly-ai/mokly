# Product Mockups: Account

This inventory is part of [Product mockups](./product-mockups.md).
Its paths match the current source and generated catalogue.

## Account And Onboarding

| Path                                | Canonical content and action                                                                                  | Empty / missing data                                               | Error recovery                                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `product/account/sign-in`           | GitHub/email sign-in                                                                                          | Untouched account form                                             | Send refused beside its control; address on its field; GitHub refused or opening soon beside it |
| `product/account/sign-up`           | GitHub/email account entry                                                                                    | Untouched account form                                             | Send refused beside its control; address on its field; GitHub refused or opening soon beside it |
| `product/account/magic-link`        | Check your email; resend/change email                                                                         | No pending link; enter email                                       | Link couldn't be sent; request another                                                          |
| `product/account/callback`          | Signing in from an email link or from the desktop app's code                                                  | Missing or invalid link                                            | Email expiry/use/failure; desktop expiry/failure                                                |
| `product/account/oauth-authorize`   | The browser's account and what the client asks for; Allow, Use another account and Cancel                     | Unknown client or redirect; start again                            | Allow refused beside it; try again                                                              |
| `product/account/oauth-code`        | The one-use code to paste into the terminal; Copy code                                                        | Address without a code; run mokly login again                      | Copy refused beside it; select the code by hand                                                 |
| `product/account/create-workspace`  | Name, slug, address preview and Create; Back to a remembered project                                          | Empty name, disabled submit                                        | Invalid, reserved or taken slug beside its field                                                |
| `product/account/install-app`       | Install on GitHub, the one action; the CLI form beneath                                                       | Nothing bound (repeats the canonical drawing)                      | Suspended on GitHub; resume there, then install                                                 |
| `product/account/choose-repository` | Repository select grouped by account, detected config path, slug/address and visibility; the CLI form beneath | No repositories yet; manage repository access                      | Load failure, retry; taken slug with a suggested recovery                                       |
| `product/account/project-created`   | Address, repository/config, visibility, publishing; Open project; the setup prompt with Copy prompt           | Nothing publishing; Open project leads                             | This project couldn't load; retry                                                               |
| `product/account/invitation-accept` | Accepting a pending invitation                                                                                | Link unavailable to this account; sign in with the invited address | Temporary failure; retry                                                                        |

Every workspace or project slug control uses the registered input's
identifier type. It renders without automatic capitalization, correction or
spellcheck, while names, repository paths and other prose fields keep their
normal text-input behavior.

Sign in and sign up send a magic link, which is a write, so a refusal is
reported beside the control that made it, through the registered
`write-failure` fragment, with the address the reader typed retained. The Email
field is marked only when the address itself is what was refused: the
`validation-failed` reason, carrying "Enter a complete email address." — the
sentence the registered input's invalid variant draws. Every other refusal is
reported beside the control with the field left unmarked, `rate-limited`
included, which carries its own retry-after sentence; marking the field for a
refusal the reader's own text did not cause tells them their text is wrong when
it is not. Connecting GitHub is the screen's other write, so a refusal of it is
reported beside Continue with GitHub through the same fragment and never
through the email control, which keeps its resting label, its field unmarked
and no disclosure beneath it. The running screen answers a GitHub action that
is not yet open with a notice of its own, which is not a refused write: it is
one flush notice line, announced politely, and it sits beside Continue
with GitHub where that control's causes sit, because everything said about a
control is said beside it. It offers no way back and discloses no reference,
because the same request cannot be made to succeed. Each situation beyond the
four states is its own screen beside sign in and sign up, in their folders:
`github-connecting`, `github-refused`, `github-opens-soon`, `address-refused`,
the [desktop app's](./product-mockups-account-desktop.md) `desktop` and sign
in's `preview-password`. `github-connecting` draws the
GitHub write while it runs: the form with **Continue with GitHub** busy with
"Connecting…" until the page leaves for GitHub, as
[Write in progress](./folio-chrome.md#compositions) defines.

`product/account/sign-in/preview-password` draws the
[password section](./preview-sign-in.md#sign-in-section) under the email
form, which stays at rest on every page but `empty`. The `empty` variant
draws Sign in before the reader types: the Email and Password fields are
empty, and both of their actions are disabled. The field asks for `current-password` and renders
without automatic capitalization, correction or spellcheck. The
`password-refused` variant marks the field with "This password isn’t
valid.", keeps the action's label and leaves only the **Details** disclosure
around the action, as a refused address does. The `failure` variant reports
the busy cause beside the action, which reads **Try again**. The screen
`signing-in` in its folder draws the write: the action reads "Signing in…"
with the busy spinner, announced as "Signing you in", and the field waits
disabled. Sign in's other pages, sign up and the desktop window draw no
section.

The callback screens reproduce [Authentication callbacks](./auth-callbacks.md)
without naming an environment. The callback folder's own structure is in
[Callback landings](#callback-landings). Pending says **Signing you in**. Email recovery
uses the invalid, expired, used and generic titles, says **Request another
sign-in link**, and offers only **Back to sign in**. The desktop landing's
expired and generic failures offer only **Back to sign in**. API-backed
examples include the closed **Details** disclosure; local missing-input and
transport failures use the same screen without an invented reference.

See [Install and repository steps](./product-mockups-account-steps.md) for the
two steps that read GitHub and the CLI form beside them.

The eleven primary account/onboarding screens in the table share one composition, specified under Account entry
in [Folio chrome: account entry](./folio-chrome-account.md): one 440px panel
on a dotted canvas with
the wordmark inside it, a 48px header carrying the identity or nothing, and a
Terms/Privacy footer. The three steps from creating a workspace to
choosing a repository carry the progress strip attached to the panel; sign in, sign up,
the magic link, the callback, the approval page, the code page and the finished
project have no step to report. Sign in and sign up add the GitHub action, the `or`
rule and the email field, except in the desktop app's window.
The email-sent screen does not claim an authenticated identity. The finished
project carries the family's one outbound documentation link. Account headers
wrap when needed, keeping both gutters and readable type at 320px with 200%
text and system-font fallbacks.

The finished project reads its default branch. While that branch's first build
runs, the panel says “Mokly is publishing main.” beneath its title, Open project
leads into the viewer where the build runs, and Publish from CI — the CI setup
guide — sits beneath the body as the family's one outbound documentation link.
With nothing publishing, which is a project that publishes with the CLI, the
panel says nothing beneath its title and Open project leads into the project's
viewer, so its empty state is a situation of its own rather than a repeat of
the canonical drawing. In both, Open project leads, Publish from CI sits
beneath the body, and the setup prompt follows Open project under **Set up
with an agent**, with **Copy prompt**. The page shows no other terminal
command. While the project is read, Open project draws itself disabled and
the link stays, because both answers hold them. The prompt shows when the
read gives the config path.

Decision: every new project's page leads with Open project, whatever publishes
the project, and shows the setup prompt for a coding agent beneath it.
Rejected: the CI setup guide as the leading control, no leading control, and
loose terminal commands on the page or on the empty viewer.

In its `private` variant,
`product/account/project-created/private`, the Visibility fact reads Private.
`product/account/project-created` is a folder. The screen
`product/account/project-created/private-cli` beside it draws the private
project that the CLI form creates, which cannot build: nothing is publishing,
as in the empty state, and the Visibility fact reads Private.
The screen `product/account/project-created/copy-refused` beside it draws a
copy of the setup prompt that the browser refused: the prompt stays, **Copy
prompt** keeps its label, and no reference is shown.

Every data-backed screen's loading variant keeps the shell and draws the wait
that its screen reaches. A form whose write runs — sending the link,
connecting or creating — keeps the form with its pressed control busy, as
[Write in progress](./folio-chrome.md#compositions) defines. A screen whose
read runs — loading the installation, the repositories or the setup — draws
its own layout, as the [Wait](./folio-chrome.md#compositions) composition
defines. A pending address suggestion is a populated form situation, not that
owning screen's loading variant. No loading page presents fixture rows as
completed data.

## OAuth Pages

`product/account/oauth-authorize` draws the
[approval page](./oauth-pages.md#approval-page) for the client `mokly-cli`.
Its canonical page draws the confirmation: **Sign in to the Mokly CLI**,
"Signed in as" with the reader's email, the **Access** fact with one line for
each area that the CLI asks for, then **Allow**, **Use another account** and a
quiet **Cancel**. Its Empty variant draws the invalid request: **This link
isn’t valid**, "Start again from the Mokly CLI or app." and no action. Its
Loading variant draws **Allow** busy with "Allowing…". Its Error variant draws
the refused authorization beside the control, which reads **Try again**, with
the reference beneath. The page draws no done state for the CLI, because the
CLI's loopback listener answers after **Allow** or **Cancel** with a page of
its own, which the catalogue does not draw.

Two screens stand beside it in its folder:

| Path                                              | What it draws                                                                                                                                                                  |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `product/account/oauth-authorize/session-loading` | The page while the session read runs: the confirmation's layout, "Loading your account…" in the line, the three controls disabled and the identity's placeholder in the header |
| `product/account/oauth-authorize/desktop`         | The same page for the Mokly app, with its `done` variant, as [Product mockups: desktop app](./product-mockups-account-desktop.md) lists                                        |

`product/account/oauth-code` draws the [code page](./oauth-pages.md#code-page):
**Paste this code into your terminal**, "Use it only where you ran mokly
login.", the code and **Copy code**. Its header names nobody. Its Empty
variant draws an address without a code: **This link isn’t valid** and "Run
mokly login again." Its Loading variant repeats the canonical drawing,
because the code arrives in the address and the page reads nothing. Its Error
variant draws a copy that the browser refused: the code stays, **Copy code**
keeps its label, and no reference is shown.

## Invitation Acceptance

The drawings of the signed-in invitation handoff are in
[Product mockups: invitation acceptance](./product-mockups-account-invitation.md).

## Callback Landings

`product/account/callback` is the bespoke state family. Its canonical page is
the pending sign-in. `product/account/callback/email-invalid` has the email
link's expired, used and generic-failure outcomes as its variants.
`product/account/callback/desktop-expired` draws the
[desktop landing](./auth-callbacks.md#desktop-callback) in the window: its
expired sign-in, with its generic failure as its variant. Its pending state is
the folder's canonical page. No screen carries more than four variants, and no
empty, loading or error name is invented where the callback contract has none.

The folder has five GitHub installation landings without variants. The signed-in
reader's header names them and the wordmark stays inert.

| Path                                         | Landing and outcome                      | What it draws                                                                                                                            |
| -------------------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `product/account/callback/install-requested` | Setup landing, `setup_action=request`    | **Installation requested**, "An owner of the GitHub organization approves it on GitHub." and **Back to install**, with no reference      |
| `product/account/callback/install-conflict`  | Callback, `github-installation-conflict` | **This GitHub account is connected to another workspace**, "Remove it from that workspace first.", the reference and **Back to install** |
| `product/account/callback/install-denied`    | Callback, `permission-denied`            | **You don’t administer this GitHub account**, announced without a second title, the reference and **Back to install**                    |
| `product/account/callback/install-setup`     | Setup landing, completing                | **Install the Mokly app** over one state card placeholder whose title says "Completing installation…"                                    |
| `product/account/callback/install-authorize` | Callback, completing                     | **GitHub installation** over one state card placeholder whose title says "Completing installation…"                                      |

The situations declaration lists all twelve callback states at these paths.

## Desktop App

The drawings of desktop sign-in and of the desktop app's web setup are in
[Product mockups: desktop app](./product-mockups-account-desktop.md).
