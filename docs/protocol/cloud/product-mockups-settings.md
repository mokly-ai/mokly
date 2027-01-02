# Product Mockups: Settings

This inventory is part of [Product mockups](./product-mockups.md).
Its paths match the current source and generated catalogue.

## Settings

Panes of the [settings dialog](./settings-dialog.md). Each pane is one screen
component rendered inside the registered dialog frame on desktop, over the same
viewer stage placeholder the Viewer family uses, and inside the registered
full-screen settings layer on mobile. The stage keeps its slots blank under the
dialog: it names nothing, draws no control and carries no landmark, because the
dialog is the subject of those entries. The setup Checkout landings open
their desktop dialogs over their forms. Screen modules live under
`src/screens/product/settings/`; a pane's entry is
`src/entries/app/settings/<pane>.mockup.tsx`, or sits in a `<pane>/`
directory beside the screens of its folder. The
screen root owns the document's single `main` landmark and `h1`; the page
beneath is rendered inert with `aria-hidden` and keeps no landmark of its own.

| Path                            | Canonical content and action                                                                                 | Empty / missing data                             | Error recovery                       |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------ | ------------------------------------ |
| `app/settings/sections`         | Section list, linking every pane                                                                             | No workspace; create one                         | Settings couldn't load; retry        |
| `app/settings/account`          | Name, email, GitHub connection, sign out                                                                     | No name set; GitHub not connected                | Save refused beside its control      |
| `app/settings/personal-keys`    | The reader's keys: what each may do, the project that limits it, its end and last use; Create key            | Create a personal API key                        | API keys couldn't load; retry        |
| `app/settings/signed-in-apps`   | Each sign-in, newest first: client and device label, or outside app and its domain; access, last use, Revoke | No signed-in apps                                | Signed-in apps couldn't load; retry  |
| `app/settings/agents`           | The member's login for Claude, with its kind and row menu                                                    | Not connected; Connect                           | Logins couldn't load; retry          |
| `app/settings/workspace-agents` | The workspace's login for Claude, with its kind and row menu                                                 | Not connected; Connect                           | Logins couldn't load; retry          |
| `app/settings/workspace`        | Name, plan, slug/address, GitHub accounts fact and projects overview                                         | No projects; the next setup step                 | Projects couldn't load; retry        |
| `app/settings/github`           | Connected GitHub accounts, each row's three-dot menu, Add GitHub account                                     | No GitHub accounts yet; add one                  | GitHub accounts couldn't load; retry |
| `app/settings/members`          | People and pending invitations in one list, Invite, each row's three-dot menu                                | The reader alone; Invite                         | Members couldn't load; retry         |
| `app/settings/billing`          | Plan, Editors and Collaborators in use, monthly total, Manage billing, the agent pool                        | Free plan; Upgrade to Team with prices and trial | Billing couldn't load; retry         |
| `app/settings/project`          | Name, slug/address, repository/config, visibility, Automatic builds switch                                   | No editable changes                              | Save failed; retain values           |
| `app/settings/project-keys`     | The project's keys: what each may do, its end and last use; Create key and each row's menu                   | Create a project API key                         | API keys couldn't load; retry        |
| `app/settings/access`           | Inherited workspace access and project grants                                                                | No additional project grants                     | Access couldn't load; retry          |
| `app/settings/danger`           | Consequences, name confirmation and Delete project                                                           | Empty confirmation; disabled delete              | Deletion failed; retain name         |

`app/settings/sections` is the settings index. Mobile presents it at the
`/settings` route, and the desktop dialog shows it when no pane is named.
Its leaf remains `sections`, yielding `app/settings/sections` and shell
URL `/view/product/settings/sections/`. Its generated views are
`app/settings/sections/index.<viewport>[.dark].html`.
The empty variant shows the You section and the **Create workspace** action.
`app/settings/sections/guest` is the index of a guest of one project, who
belongs to no workspace: the You and Project sections, with no Workspace
section.

A confirmation that interrupts a row or a field, a form for one subject, such
as the Members pane's invite and role forms, and the reveal of a secret a write
returns once, are modals the pane opens, each with its own screen. A row's
three-dot menu, open, is its own screen too: a popover anchored to the trigger
on desktop and a bottom sheet on mobile. The key lists contain
no secret; the revealed example is explicitly
nonfunctional fixture data documented outside the screen. Pending/destructive
forms show their operation while loading and prevent duplicate writes.
Confirming a name alone does not submit a deletion. Mockup buttons perform no
real mutation. A pane opens one overlay at a time — its row menu or one modal —
and no overlay opens a layer of its own.

Panes own situations beyond their four states. Each is drawn either as a
variant of the screen it belongs to or as a screen beside it in that pane's
folder, as the [hierarchy rule](./product-mockups.md#hierarchy-and-composition) decides, so no screen renders more than
five drawings:

| Path                                             | Belongs to                              | Drawn as | What it draws                                                                                      |
| ------------------------------------------------ | --------------------------------------- | -------- | -------------------------------------------------------------------------------------------------- |
| `app/settings/account/scope-loading`             | `app/settings/account`                  | Screen   | The pane asked for by address while the scope loads: the session's text, controls disabled         |
| `app/settings/account/session-loading`           | `app/settings/account`                  | Screen   | The pane asked for by address while the session loads: a bar for the email, GitHub waiting         |
| `app/settings/account/github-connecting`         | `app/settings/account`                  | Screen   | Connect GitHub busy with Connecting… until the page leaves for GitHub                              |
| `app/settings/project/visibility`                | `app/settings/project`                  | Screen   | The visibility modal in flight over the pane, independent of the name draft                        |
| `app/settings/project/visibility/plan`           | `app/settings/project/visibility`       | Variant  | The modal after a free-plan refusal, with the owner's Upgrade                                      |
| `app/settings/project/public`                    | `app/settings/project`                  | Screen   | The pane of a public project at rest, where the compact landing of its Upgrade returns             |
| `app/settings/project/visibility/plan-admin`     | `app/settings/project/visibility`       | Variant  | The same modal refusal for an admin, whose way on is asking an owner                               |
| `app/settings/project/visibility/private`        | `app/settings/project/visibility`       | Variant  | The modal in flight for a public project: Making private…, with Keep public disabled               |
| `app/settings/project/slug`                      | `app/settings/project`                  | Screen   | Project slug edit with address preview, validation and suggested recovery                          |
| `app/settings/project/no-builds`                 | `app/settings/project`                  | Variant  | A project that cannot build, with one sentence where the Automatic builds switch would be          |
| `app/settings/project/builds-saving`             | `app/settings/project`                  | Screen   | The Automatic builds switch saving: "Saving…" beside its label, the switch disabled                |
| `app/settings/project/scope-loading`             | `app/settings/project`                  | Screen   | The pane asked for by address while the scope loads: bars for its facts, controls waiting          |
| `app/settings/project-keys/member`               | `app/settings/project-keys`             | Screen   | The keys read by a member or a reviewer, with no Create key and no row menu                        |
| `app/settings/project-keys/member/empty`         | `app/settings/project-keys/member`      | Variant  | A project with no key, read by a member or a reviewer: who makes one, with no Create key           |
| `app/settings/project-keys/create`               | `app/settings/project-keys`             | Screen   | Naming a key, its end and its access in the create modal, with its working and name-refused states |
| `app/settings/project-keys/create/reveal`        | `app/settings/project-keys/create`      | Variant  | The one render of the new secret, in the modal that made it                                        |
| `app/settings/project-keys/create/copy`          | `app/settings/project-keys/create`      | Variant  | The reveal in a browser that would not take the secret, with no reference                          |
| `app/settings/project-keys/revoke`               | `app/settings/project-keys`             | Screen   | The revoke confirmation over the row it belongs to, with its working state                         |
| `app/settings/project-keys/revoke/menu`          | `app/settings/project-keys/revoke`      | Variant  | The row's three-dot menu open: an anchored popover on desktop, a bottom sheet on mobile            |
| `app/settings/personal-keys/create`              | `app/settings/personal-keys`            | Screen   | Naming a key, its end, its projects and its access in the create modal                             |
| `app/settings/personal-keys/create/projects`     | `app/settings/personal-keys/create`     | Variant  | The key limited to one project, a chip in Project access                                           |
| `app/settings/personal-keys/create/reveal`       | `app/settings/personal-keys/create`     | Variant  | The one render of the new secret, in the modal that made it                                        |
| `app/settings/personal-keys/revoke`              | `app/settings/personal-keys`            | Screen   | The revoke confirmation over the row it belongs to                                                 |
| `app/settings/personal-keys/revoke/menu`         | `app/settings/personal-keys/revoke`     | Variant  | The row's three-dot menu open                                                                      |
| `app/settings/signed-in-apps/desktop`            | `app/settings/signed-in-apps`           | Variant  | The pane in the desktop app's window, whose own sign-in says This app                              |
| `app/settings/signed-in-apps/revoke`             | `app/settings/signed-in-apps`           | Screen   | The revoke confirmation naming the app and its device label, with its working state                |
| `app/settings/signed-in-apps/revoke/menu`        | `app/settings/signed-in-apps/revoke`    | Variant  | The row's three-dot menu open                                                                      |
| `app/settings/signed-in-apps/revoke/current`     | `app/settings/signed-in-apps/revoke`    | Variant  | The window revoking its own sign-in, which warns that it signs out                                 |
| `app/settings/signed-in-apps/revoke/outside`     | `app/settings/signed-in-apps/revoke`    | Variant  | Revoking a connected outside app, named by the app alone, which comes back when connected again    |
| `app/settings/members/scope-loading`             | `app/settings/members`                  | Screen   | The pane asked for by address while the scope loads: its wait, with the heading People as it is    |
| `app/settings/members/menu`                      | `app/settings/members`                  | Screen   | A person's row menu open: Change role… and Remove from workspace…                                  |
| `app/settings/members/invite`                    | `app/settings/members`                  | Screen   | The invite modal: Email, Role with what it can do, the seat it adds on Team                        |
| `app/settings/members/invitation-sending`        | `app/settings/members`                  | Screen   | Send invitation busy with Sending…, with the address, the role and Cancel disabled                 |
| `app/settings/members/role`                      | `app/settings/members`                  | Screen   | The role modal that Change role… opens: Role with what it can do, Save role and Cancel             |
| `app/settings/members/role-saving`               | `app/settings/members`                  | Screen   | Save role busy with Saving…, with the role and Cancel disabled                                     |
| `app/settings/members/remove`                    | `app/settings/members`                  | Screen   | The removal confirmation over the list, with its working state                                     |
| `app/settings/members/revoke`                    | `app/settings/members`                  | Screen   | The confirmation that an invitation's Revoke invitation opens over the list                        |
| `app/settings/members/invitation-revoking`       | `app/settings/members`                  | Screen   | Revoke invitation busy with Revoking…, with Keep invitation disabled                               |
| `app/settings/workspace/suspended`               | `app/settings/workspace`                | Screen   | The GitHub accounts fact naming its one account as suspended                                       |
| `app/settings/workspace/absent`                  | `app/settings/workspace`                | Screen   | The GitHub accounts fact reading None, before the first account and after the last is removed      |
| `app/settings/workspace/accounts-loading`        | `app/settings/workspace`                | Screen   | The GitHub accounts fact while its installation list loads: a placeholder where the names go       |
| `app/settings/workspace/accounts-unreadable`     | `app/settings/workspace`                | Screen   | The GitHub accounts fact when that read failed: "Couldn’t load" and a quiet Try again              |
| `app/settings/github/suspended`                  | `app/settings/github`                   | Screen   | The organization's installation suspended on GitHub, with Resume on GitHub on its row              |
| `app/settings/github/member`                     | `app/settings/github`                   | Screen   | The accounts read by a member, with no row menu and no Add GitHub account                          |
| `app/settings/github/menu`                       | `app/settings/github`                   | Screen   | A row's three-dot menu open: an anchored popover on desktop, a bottom sheet on mobile              |
| `app/settings/github/remove`                     | `app/settings/github`                   | Screen   | The remove confirmation over the row it belongs to, with its working state                         |
| `app/settings/github/adding`                     | `app/settings/github`                   | Screen   | Add GitHub account busy with Adding… until the page leaves for GitHub                              |
| `app/settings/workspace/slug`                    | `app/settings/workspace`                | Screen   | Workspace slug edit with address preview, validation and suggested recovery                        |
| `app/settings/workspace/slug-recovery`           | `app/settings/workspace/slug`           | Screen   | Address conflict recovery, with its own default and error states                                   |
| `app/settings/workspace/plan`                    | `app/settings/workspace`                | Screen   | A downgraded workspace whose private project takes no new publication, with Upgrade for its owner  |
| `app/settings/workspace/plan-member`             | `app/settings/workspace`                | Screen   | The same consequence read by a member, with the sentence to ask an owner                           |
| `app/settings/workspace/reviewer`                | `app/settings/workspace`                | Screen   | The pane read by a reviewer, with no Create project and no control that changes the workspace      |
| `app/settings/workspace/reviewer/empty`          | `app/settings/workspace/reviewer`       | Variant  | The same reader in a workspace with no project: No projects yet, and whom to ask                   |
| `app/settings/workspace/scope-loading`           | `app/settings/workspace`                | Screen   | The pane asked for by address while the scope loads: bars for its facts, one waiting row           |
| `app/settings/workspace/saving`                  | `app/settings/workspace`                | Screen   | Save changes busy with Saving…, with the name it sends kept in its field                           |
| `app/settings/billing/scope-loading`             | `app/settings/billing`                  | Screen   | The pane asked for by address while settings loads, as Stripe returns: every fact a bar            |
| `app/settings/billing/route-loading`             | `app/settings/billing`                  | Screen   | The same wait on its route on a wide surface until it hands over: the Project panes disabled       |
| `app/settings/billing/confirming`                | `app/settings/billing`                  | Screen   | Returned from Checkout, re-reading billing until the subscription is confirmed                     |
| `app/settings/billing/delayed`                   | `app/settings/billing`                  | Screen   | The bounded confirmation ended before Team appeared, with one Check again action                   |
| `app/settings/billing/delayed/checking`          | `app/settings/billing/delayed`          | Variant  | Check again busy with Checking… while its one fresh read runs                                      |
| `app/settings/billing/trial`                     | `app/settings/billing`                  | Screen   | Team until the trial ends, with the date                                                           |
| `app/settings/billing/past-due`                  | `app/settings/billing`                  | Screen   | Payment failed, with the one action that opens the Customer Portal                                 |
| `app/settings/billing/ending`                    | `app/settings/billing`                  | Screen   | Team until the period end, after cancellation                                                      |
| `app/settings/billing/admin`                     | `app/settings/billing`                  | Screen   | The Team pane read by an admin, with no actions                                                    |
| `app/settings/billing/admin-free`                | `app/settings/billing`                  | Screen   | The Free pane read by an admin, with Team prices and trial copy but no Upgrade action              |
| `app/settings/billing/unavailable`               | `app/settings/billing`                  | Screen   | Billing opens soon, where a deployment has none configured                                         |
| `app/settings/billing/unpriced`                  | `app/settings/billing`                  | Screen   | Team without amounts when a configured price is unverified, with the Pricing link                  |
| `app/settings/billing/checkout-opening`          | `app/settings/billing`                  | Screen   | Upgrade to Team busy with Opening… until the page leaves for Checkout                              |
| `app/settings/billing/portal-opening`            | `app/settings/billing`                  | Screen   | Manage billing busy with Opening… until the page leaves for the Customer Portal                    |
| `app/settings/billing/overage`                   | `app/settings/billing`                  | Screen   | A Team workspace past its Mokly credits for the month, on overage below its limit                  |
| `app/settings/billing/overage/limit`             | `app/settings/billing/overage`          | Variant  | The same workspace with its overage at the owner's limit, which the limit field raises             |
| `app/settings/billing/on-hold`                   | `app/settings/billing`                  | Screen   | Team with overage on hold and Mokly credits used up: one line under the limit says why             |
| `app/settings/billing/on-hold/admin`             | `app/settings/billing/on-hold`          | Variant  | The same workspace read by an admin, with the line under the limit fact                            |
| `app/settings/billing/on-hold/no-billing-period` | `app/settings/billing/on-hold`          | Variant  | A live Team subscription whose period start Mokly has not read: Renews and the reset still show    |
| `app/settings/billing/on-hold/price-unverified`  | `app/settings/billing/on-hold`          | Variant  | The line when Mokly could not verify its overage price                                             |
| `app/settings/billing/on-hold/deletion-started`  | `app/settings/billing/on-hold`          | Variant  | The line after an owner started to delete the workspace and the deletion failed                    |
| `app/settings/billing/limit-saving`              | `app/settings/billing`                  | Screen   | Save limit busy with Saving…, with the typed limit kept in its disabled field                      |
| `app/settings/billing/limit-refused`             | `app/settings/billing`                  | Screen   | Save limit refused while Mokly was busy: the write failure, with Try again                         |
| `app/settings/agents/refused`                    | `app/settings/agents`                   | Variant  | The member's refused login: Stopped working beside Claude, Replace and the row menu                |
| `app/settings/agents/unavailable`                | `app/settings/agents`                   | Screen   | Logins open soon, where a deployment has no key that seals logins                                  |
| `app/settings/agents/connect`                    | `app/settings/agents`                   | Screen   | The member's Connect modal on a subscription token, with its working and refused states            |
| `app/settings/agents/connect/api-key`            | `app/settings/agents/connect`           | Variant  | The same modal on an API key of the member's Anthropic account                                     |
| `app/settings/agents/connect/endpoint`           | `app/settings/agents/connect`           | Variant  | The same modal on an own endpoint                                                                  |
| `app/settings/agents/remove`                     | `app/settings/agents`                   | Screen   | The remove question over the member's login, with its working state                                |
| `app/settings/workspace-agents/refused`          | `app/settings/workspace-agents`         | Variant  | The workspace's refused login, read by an owner: Stopped working, Replace and the row menu         |
| `app/settings/workspace-agents/unavailable`      | `app/settings/workspace-agents`         | Screen   | The same notice over the workspace's pane, for every reader                                        |
| `app/settings/workspace-agents/connect`          | `app/settings/workspace-agents`         | Screen   | The Connect modal for Claude over the workspace's pane, on an API key                              |
| `app/settings/workspace-agents/connect/endpoint` | `app/settings/workspace-agents/connect` | Variant  | The same modal on an own endpoint                                                                  |
| `app/settings/workspace-agents/remove`           | `app/settings/workspace-agents`         | Screen   | The remove question over the workspace's login, read by an owner, with its working state           |
| `app/settings/workspace-agents/member`           | `app/settings/workspace-agents`         | Screen   | The workspace's logins read by a member or a reviewer, with no row menu and no Connect             |
| `app/settings/workspace-agents/member/refused`   | `app/settings/workspace-agents/member`  | Variant  | Its refused login, read by a member or a reviewer: Stopped working, no Replace, no row menu        |
| `app/settings/danger/scope-loading`              | `app/settings/danger`                   | Variant  | The pane asked for by address while the scope loads: bars for the project's name                   |

The Account and GitHub accounts panes each carry a fourth variant, `desktop`,
which draws their GitHub action in the desktop app's window;
[Product mockups: desktop app](./product-mockups-account-desktop.md) lists it
with the other desktop drawings. That page also lists
`app/settings/billing/desktop`, which draws the Billing pane's actions in
the window.

The Project folder holds the pane with its three states and
`app/settings/project/no-builds`, `app/settings/project/builds-saving`
for the Automatic builds switch while it saves,
`app/settings/project/visibility` with both free-plan refusals and the
Make private write as its variants, `app/settings/project/scope-loading`
for the pane asked for by address while the settings scope loads, and
`app/settings/project/slug` with its states and the conflict. The pane draws the administrator's Automatic builds switch beneath
the project's facts, in a section of its own because it writes without Save. The Workspace pane carries the plan as a fact in
every drawing; its empty state is still the workspace with no project, which
starts on Free. Its downgraded owner drawing offers Upgrade; its member drawing
asks an owner. The Billing pane gives owners its billing action and tells admins
that an owner manages billing. After a returned Checkout still reads Free for
the bounded confirmation period, `app/settings/billing/delayed` offers one Check
again action. On Team, `app/settings/members/invite` names the seat kind the chosen
role adds and its monthly price. The read-only Access pane lists existing
grants without pricing a write it cannot make.

The two Agents panes, `app/settings/agents` in You and
`app/settings/workspace-agents` in Workspace, draw the logins of
[Agent logins](./agent-logins.md). Each lists Claude.
The member's Connect modal offers a Claude subscription token, an API key or
an own endpoint, and the workspace's an API key or an own endpoint; each opens
over its pane with no login yet. Connect's write is drawn once, over the
member's pane: **Connecting…** while it runs, with the pasted token, the kinds
of login and **Cancel** disabled, and a refusal while Mokly was busy, in the
`write-failure` fragment with **Try again**. A row menu's **Remove** opens a
modal over the row, "Remove your Claude login?" over the member's pane and
"Remove Mokly Team’s Claude login?" over the workspace's. It says "Turns that
run on it stop." and offers **Remove** and **Cancel**. While its write runs,
**Removing…** is busy, **Cancel** waits disabled, and only assistive
technology hears "Removing Claude login". On a deployment without the key that
seals logins, each pane says "Logins open soon." in place of its logins, with
no **Try again**. The rail draws each
section as a group named by the section, so the two Agents links keep their
section in their names. Every Billing drawing that shows a plan draws the
agent pool under it. On Team the pool shows the session minutes, the Mokly
credits, the overage, the reset day, which is the day the billing period
renews, and the overage limit, which an owner sets with Save limit and every
other reader reads as a fact. On Free it shows the session minutes and the
reset day, the first of the next calendar month. The pane's waits draw the
pool as bars.

`app/account/choose-repository` requires a project slug suggested from the
repository and config path and previews the resulting address. Its Visibility
choice starts at Public on the free plan and at Private on Team. The Workspace
pane's own empty state says that projects are public on the free plan. The
created-project screen carries the project's resulting visibility fact once.

Each plan line's **Upgrade** leads to the Checkout landing over its own page.
[Product mockups: Checkout landings](./product-mockups-checkout-landings.md)
lists those landings and the drawings whose **Upgrade** leads to each.

[GitHub accounts drawings](./settings-mockups.md#github-accounts) define
the Workspace fact and the GitHub accounts pane.

The [API key and Signed-in apps drawings](./settings-mockups.md#api-keys-and-signed-in-apps)
define those panes' fields, permissions and revoke confirmations.

A refused write draws the registered `write-failure` fragment described in
[Folio chrome](./folio-chrome.md#compositions), and a failure Mokly answered
closes with its reference in a collapsed `Details` disclosure. The Project and
Delete project panes draw it in their error entries; every other control that
writes references the same fragment.
