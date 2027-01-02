# Settings Mockups

This is the mockup sub-contract of [Settings dialog](./settings-dialog.md).

## Mockup Representation

The static catalogue renders the dialog with the registered `settings-dialog`
frame over a blank cloud stage placeholder in both schemes. The mobile view
renders the same pane component inside the registered `settings-layer` frame.
The placeholder has blank slots, no controls and no landmark. The dialog is
the subject of these entries. The two exceptions,
`app/settings/billing/repository-step` and
`app/settings/billing/cli-form`, draw the Checkout landing over the setup
form whose **Upgrade** started Checkout, in place of the placeholder. Each
pane's screen entry draws its canonical state, with its empty,
loading and error states as variants. The screen root keeps the
document's single `main` landmark and `h1`, and the page beneath is
`aria-hidden` with no landmark of its own. Pane paths are `app/settings/<pane>`, and the index is
`app/settings/sections`.

A situation none of the four states describes has its own component and its
own entry, so no state is asked to mean two things. It is a variant of its pane
while the pane stays within four variants, and otherwise a screen beside the
pane in the pane's folder: `app/settings/project/visibility` is the visibility
confirmation in flight over the pane, a write apart from the name's,
and `app/settings/workspace/suspended` and
`app/settings/workspace/absent` are the GitHub accounts fact's own two
situations. The GitHub accounts pane, `app/settings/github`, has three such
situations: `app/settings/github/suspended` draws a suspended account with
its Resume on GitHub link, `app/settings/github/member` draws the rows that
a member reads, and `app/settings/github/menu` draws a row menu open. With
the pane's three states they do not fit four variants, so each is a screen
beside the pane. A
modal a pane opens is drawn the same way, as a screen whose further drawings
are its variants. `app/settings/project/visibility` carries the free-plan refusal
read by an owner (`app/settings/project/visibility/plan`) and by an admin
(`app/settings/project/visibility/plan-admin`); `app/settings/project-keys/create` carries the reveal
and copy drawings, `app/settings/personal-keys/create` carries the chosen
projects and the reveal, and each pane's `revoke` screen carries its row menu,
with `app/settings/signed-in-apps/revoke/current` for the current sign-in; and
`app/settings/members/remove` and `app/settings/github/remove` carry
their working states. `app/settings/workspace/plan` draws a downgraded
workspace whose private project takes no new publication, and
`app/settings/workspace/plan-member` gives the same consequence to someone who
asks an owner. `app/settings/workspace/slug` and `app/settings/project/slug` own the
two address edits. The Billing pane's situations, including delayed
confirmation, are listed in [Product mockups](./product-mockups-settings.md#settings).
The project pane draws the Automatic builds switch beneath the project's facts,
and its variant `app/settings/project/no-builds` draws a project that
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
an account is `connected`, and Install the Mokly app until then. A reviewer
[creates no project](./platform-model.md#roles), so the pane gives a reviewer
neither step, and its no-project state reads **No projects yet** with "Ask an
owner or admin to create the first project." The names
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

## Members

The Members pane lists everyone in the workspace, then each pending
invitation, in one list under the heading **People**. **Invite** sits in that
heading. A row shows the avatar, the name over the email address, the role as
muted text, and the row's three-dot menu. A person with no name set, and an
invitation, show the address alone. A name or an address stays on one line
and ends in an ellipsis where the row is too narrow, so it never breaks
mid-word. The reader's own row carries a **You** badge, and an invitation
carries an **Invited** badge. On a phone the role goes under the name and the
address, so that the address keeps the row's width beside its badge. A
workspace with only its reader shows the reader's row and **Invite**, with no
other text. While the list is read, the heading stays, **Invite** waits
disabled, and one placeholder row stands for the list.

A person's menu offers **Change role…** and **Remove from workspace…**. An
invitation's menu offers **Revoke invitation**. A menu offers no entry that
the API always refuses: the row of the only owner has no
**Remove from workspace…**, and an admin reader gets no menu on an owner's
row, because only owners manage owners. An owner's row has no
**Change role…**, because the role choice offers no Owner. A row with no entry
keeps the empty place of the trigger.

**Invite** opens the modal **Invite someone**, with **Email**, **Role**,
**Send invitation** and **Cancel**. On Team it names the seat that the chosen
role adds and its monthly price, as [Seats](./billing.md#seats) requires.
**Change role…** opens **Change {name}’s role**, with **Role**, **Save role**
and **Cancel**. **Role** is a segmented choice of Reviewer, Member and Admin.
One line under it says what the chosen role can do: Reviewer "Opens and reads
the workspace’s projects.", Member "Opens projects and creates new ones." and
Admin "Manages projects, people and invitations." **Remove from workspace…** asks
**Remove {name}?**, says "{name} loses access to this workspace’s projects.",
and offers **Remove {name}** and **Keep access**. **Revoke invitation** asks
**Revoke the invitation to {email}?**, says "The link in the invitation email
stops working.", and offers **Revoke invitation** and **Keep invitation**.
While a modal's write runs, its control is busy with **Sending…**,
**Saving…**, **Removing…** or **Revoking…**, and its fields and its other
control wait disabled.

Decision: one list, with each change made in a modal that the heading or the
row's menu opens. Rejected: a role form that opens under the row, a role
select in each row that saves at once, and a page for each person inside the
pane. A modal keeps the list in place and asks before each write, as the
other settings rows do.

## API Keys And Signed-in Apps

The two API key panes share their parts. A row shows the key's name, the
start of its secret, what it may do in the
[words on screens](./scopes.md#words-on-screens), the project that limits a
personal key, its end and its last use. The create modal asks for **Key
name**, then **Expires**, with 90 days chosen from 30, 90 or 365 days or
Never, then one choice for each area that the kind of key may reach. A
personal key adds **Project access**, the registered `forms/multi-select`,
whose hint says "Leave empty for all projects." The project key form starts
at Publish without Read, the key that CI needs. The personal key form starts
with what the Mokly CLI asks for, and its API keys area offers Read only. Its
Threads area shows what the Agents choice
[includes](./scopes.md#scope-list), and offers nothing below it. The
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

An outside app that connects to the MCP endpoint is a row of the same list,
which is sorted by last use, newest first. Its row names the app by the name
that it gave, then the domain that receives its access, or "An app on a
computer" for an app with no domain, because the list can be read on another
computer. An app that Mokly has not checked carries a **Not verified** badge
beside its name, as on the approval page. A revoke asks **Revoke {app}?**, says
"It stops working until you connect it again.", and offers **Revoke {app}**
and **Keep signed in**.
