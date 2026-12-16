# Settings Mockups

This is the mockup sub-contract of [Settings dialog](./settings-dialog.md).

## Mockup Representation

The static catalogue renders the dialog with the registered `settings-dialog`
frame over a blank cloud stage placeholder in both schemes. The mobile view
renders the same pane component inside the registered `settings-layer` frame.
The placeholder has blank slots, no controls and no landmark. The dialog is
the subject of these entries. The two exceptions,
`product/settings/billing/repository-step` and
`product/settings/billing/cli-form`, draw the Checkout landing over the setup
form whose **Upgrade** started Checkout, in place of the placeholder. Each
pane's screen entry draws its canonical state, with its empty,
loading and error states as variants. The screen root keeps the
document's single `main` landmark and `h1`, and the page beneath is
`aria-hidden` with no landmark of its own. Pane paths are `product/settings/<pane>`, and the index is
`product/settings/sections`.

A situation none of the four states describes has its own component and its
own entry, so no state is asked to mean two things. It is a variant of its pane
while the pane stays within four variants, and otherwise a screen beside the
pane in the pane's folder: `product/settings/project/visibility` is the visibility
confirmation in flight over the pane, a write apart from the name's,
`product/settings/members/identity` manages someone whose only name is their email
address, and `product/settings/workspace/suspended` and
`product/settings/workspace/absent` are the GitHub accounts fact's own two
situations. The GitHub accounts pane, `product/settings/github`, has three such
situations: `product/settings/github/suspended` draws a suspended account with
its Resume on GitHub link, `product/settings/github/member` draws the rows that
a member reads, and `product/settings/github/menu` draws a row menu open. With
the pane's three states they do not fit four variants, so each is a screen
beside the pane. A
modal a pane opens is drawn the same way, as a screen whose further drawings
are its variants. `product/settings/project/visibility` carries the free-plan refusal
read by an owner (`product/settings/project/visibility/plan`) and by an admin
(`product/settings/project/visibility/plan-admin`); `product/settings/project/delete` carries the
question as it opens, the deletion in flight and the refused deletion;
`product/settings/project-keys/create` carries the reveal
and copy drawings, `product/settings/personal-keys/create` carries the chosen
projects and the reveal, and each pane's `revoke` screen carries its row menu,
with `product/settings/signed-in-apps/revoke/current` for the current sign-in; and
`product/settings/members/remove` and `product/settings/github/remove` carry
their working states. `product/settings/workspace/plan` draws a downgraded
workspace whose private project takes no new publication, and
`product/settings/workspace/plan-member` gives the same consequence to someone who
asks an owner. `product/settings/workspace/slug` and `product/settings/project/slug` own the
two address edits. The Billing pane's situations, including delayed
confirmation, are listed in [Product mockups](./product-mockups-settings.md#settings).
The project pane draws the Automatic builds switch beneath the project's facts,
and its variant `product/settings/project/no-builds` draws a project that
cannot build, where one sentence replaces the switch.
Every pane is registered once, desktop and mobile views share the component,
the page beneath stays inert, a pane opens one overlay at a time — its row
menu or one confirmation modal — and no overlay opens a layer of its own, and
each declared situation is registered where it says it is. Policy tests
enforce these rules. The screen inventory is in
[Product mockups](./product-mockups.md).

## GitHub Accounts

The Workspace pane draws one fact for GitHub, **GitHub accounts**. Its value
names the connected accounts, joined by ", ". A suspended account reads
"mokly-ai · Suspended", and a workspace with no account reads "None". Owners
and admins get a quiet **Manage** beside the fact, which opens the GitHub
accounts pane. The member drawing has none. The pane's Create project and its
no-project state offer the step the workspace is at: the repository step once
an account is `connected`, and Install the Mokly app until then. The names
come from a read of their own: while it runs the fact holds its place, and a
failed read says "Couldn’t load" with a quiet **Try again**. The fact's four
situations are states of the fact, not errors of the pane. Nothing was pressed
and nothing was refused, so none draws the `write-failure` fragment or a state
body.

The GitHub accounts pane lists every account that the workspace connects,
under the section **Connected accounts**. Each row shows the account name over
Personal or Organization. A connected row has no state word. A suspended row
adds a **Suspended** badge and **Resume on GitHub**, which opens a new tab for
every reader, because only GitHub clears a suspension. For owners and admins,
each row has a three-dot menu named for the account, with **Manage on GitHub**
and **Remove**, and the section has **Add GitHub account**. A member reads the
rows with no menu and no section action. **Remove** opens a modal titled with
the account name. It says "Mokly stops reading its repositories. Its projects
and publications stay." and offers **Remove** and **Cancel**. In its working
state the control reads **Removing…**. Only assistive technology hears
"Removing GitHub account", so the screen says the operation once. The empty
page says **No GitHub accounts yet**, with **Add
GitHub account** for owners and admins. The pane's three state variants and its
four single situations do not fit four variants, so the suspended, member,
menu and adding drawings are screens beside the pane.

## API Keys And Signed-in Apps

The two API key panes share their parts. A row shows the key's name, the
start of its secret, what it may do in the
[words on screens](./scopes.md#words-on-screens), the project that limits a
personal key, its end and its last use. The create modal asks for **Key
name**, then **Expires**, with 90 days chosen from 30, 90 or 365 days or
Never, then one choice for each area that the kind of key may reach. A
personal key adds **Project access**, the registered `design/multi-select`,
whose hint says "Leave empty for all projects." The project key form starts
at Publish without Read, the key that CI needs. The personal key form starts
with what the Mokly CLI asks for, and its API keys area offers Read only. The
reveal is titled **Save your key** and says "Copy it now. You can view this
secret only once." A revoke asks **Revoke {name}?**, says "Anything that uses
this key stops working.", and offers **Revoke key** and **Keep key**.

The Signed-in apps pane names each sign-in by its client and the device label
that it sent, and the label proves nothing. A revoke asks
**Revoke {client} on {device}?**, says "It stops working until you sign it in
again.", and offers **Revoke {client}** and **Keep signed in**. In the desktop
app's window, the app's own sign-in carries a **This app** badge, and its
revoke says "This signs you out of this app." A browser runs on its session,
which is no sign-in of the list, so the browser marks none.
