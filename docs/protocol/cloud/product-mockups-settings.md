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
`src/entries/product/settings/<pane>.mockup.tsx`, or sits in a `<pane>/`
directory beside the screens of its folder. The
screen root owns the document's single `main` landmark and `h1`; the page
beneath is rendered inert with `aria-hidden` and keeps no landmark of its own.

| Path                                | Canonical content and action                                                                      | Empty / missing data                             | Error recovery                       |
| ----------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------ |
| `product/settings/sections`         | Section list, linking every pane                                                                  | No workspace; create one                         | Settings couldn't load; retry        |
| `product/settings/account`          | Name, email, GitHub connection, sign out                                                          | No name set; GitHub not connected                | Save refused beside its control      |
| `product/settings/personal-keys`    | The reader's keys: what each may do, the project that limits it, its end and last use; Create key | Create a personal API key                        | API keys couldn't load; retry        |
| `product/settings/signed-in-apps`   | Each sign-in: client, device label, what it may do, last use, and the row menu's Revoke           | No signed-in apps                                | Signed-in apps couldn't load; retry  |
| `product/settings/agents`           | The member's logins for Claude and Codex, with their kinds and row menus, and the Favourites      | Not connected; Connect                           | Agents couldn't load; retry          |
| `product/settings/workspace-agents` | The workspace's logins for Claude and Codex, with their kinds and row menus                       | Not connected; Connect                           | Agents couldn't load; retry          |
| `product/settings/workspace`        | Name, plan, slug/address, GitHub accounts fact and projects overview                              | No projects; the next setup step                 | Projects couldn't load; retry        |
| `product/settings/github`           | Connected GitHub accounts, each row's three-dot menu, Add GitHub account                          | No GitHub accounts yet; add one                  | GitHub accounts couldn't load; retry |
| `product/settings/members`          | Members/roles, pending invitations, invite form, selected member                                  | No pending invitations; invite                   | Members couldn't load; retry         |
| `product/settings/billing`          | Plan, Editors and Collaborators in use, monthly total, Manage billing, the agent pool             | Free plan; Upgrade to Team with prices and trial | Billing couldn't load; retry         |
| `product/settings/project`          | Name, slug/address, repository/config, visibility, Automatic builds switch                        | No editable changes                              | Save failed; retain values           |
| `product/settings/project-keys`     | The project's keys: what each may do, its end and last use; Create key and each row's menu        | Create a project API key                         | API keys couldn't load; retry        |
| `product/settings/access`           | Inherited workspace access and project grants                                                     | No additional project grants                     | Access couldn't load; retry          |
| `product/settings/danger`           | Consequences, name confirmation and Delete project                                                | Empty confirmation; disabled delete              | Deletion failed; retain name         |

`product/settings/sections` is the settings index. Mobile presents it at the
`/settings` route, and the desktop dialog shows it when no pane is named.
Its leaf remains `sections`, yielding `product/settings/sections` and shell
URL `/view/product/settings/sections/`. Its generated views are
`product/settings/sections/index.<viewport>[.dark].html`.
The empty variant shows the You section and the **Create workspace** action.

The invite form and member details with their role are inline states of their
pane, not separate screens; the members pane renders its inline sub-state in
the canonical entry with fixture selection. Every row in the members list opens
that person for management, because the pane selects nobody until the reader
asks. A confirmation that interrupts a row or a field, and the reveal of a
secret a write returns once, are modals the pane opens, each with its own
screen. A row's three-dot menu, open, is its own screen too: a popover anchored
to the trigger on desktop and a bottom sheet on mobile. The key lists contain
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

| Path                                                       | Belongs to                                        | Drawn as | What it draws                                                                                                                                                      |
| ---------------------------------------------------------- | ------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `product/settings/account/scope-loading`                   | `product/settings/account`                        | Screen   | The pane asked for by address while the scope loads: the session's text, controls disabled                                                                         |
| `product/settings/account/session-loading`                 | `product/settings/account`                        | Screen   | The pane asked for by address while the session loads: a bar for the email, GitHub waiting                                                                         |
| `product/settings/account/github-connecting`               | `product/settings/account`                        | Screen   | Connect GitHub busy with Connecting… until the page leaves for GitHub                                                                                              |
| `product/settings/project/visibility`                      | `product/settings/project`                        | Screen   | The visibility modal in flight over the pane, independent of the name draft                                                                                        |
| `product/settings/project/visibility/plan`                 | `product/settings/project/visibility`             | Variant  | The modal after a free-plan refusal, with the owner's Upgrade                                                                                                      |
| `product/settings/project/public`                          | `product/settings/project`                        | Screen   | The pane of a public project at rest, where the compact landing of its Upgrade returns                                                                             |
| `product/settings/project/visibility/plan-admin`           | `product/settings/project/visibility`             | Variant  | The same modal refusal for an admin, whose way on is asking an owner                                                                                               |
| `product/settings/project/visibility/private`              | `product/settings/project/visibility`             | Variant  | The modal in flight for a public project: Making private…, with Keep public disabled                                                                               |
| `product/settings/project/slug`                            | `product/settings/project`                        | Screen   | Project slug edit with address preview, validation and suggested recovery                                                                                          |
| `product/settings/project/no-builds`                       | `product/settings/project`                        | Variant  | A project that cannot build, with one sentence where the Automatic builds switch would be                                                                          |
| `product/settings/project/builds-saving`                   | `product/settings/project`                        | Screen   | The Automatic builds switch saving: "Saving…" beside its label, the switch disabled                                                                                |
| `product/settings/project/scope-loading`                   | `product/settings/project`                        | Screen   | The pane asked for by address while the scope loads: bars for its facts, controls waiting                                                                          |
| `product/settings/project-keys/member`                     | `product/settings/project-keys`                   | Screen   | The keys read by a member or a reviewer, with no Create key and no row menu                                                                                        |
| `product/settings/project-keys/member/empty`               | `product/settings/project-keys/member`            | Variant  | A project with no key, read by a member or a reviewer: who makes one, with no Create key                                                                           |
| `product/settings/project-keys/create`                     | `product/settings/project-keys`                   | Screen   | Naming a key, its end and its access in the create modal, with its working and name-refused states                                                                 |
| `product/settings/project-keys/create/reveal`              | `product/settings/project-keys/create`            | Variant  | The one render of the new secret, in the modal that made it                                                                                                        |
| `product/settings/project-keys/create/copy`                | `product/settings/project-keys/create`            | Variant  | The reveal in a browser that would not take the secret, with no reference                                                                                          |
| `product/settings/project-keys/revoke`                     | `product/settings/project-keys`                   | Screen   | The revoke confirmation over the row it belongs to, with its working state                                                                                         |
| `product/settings/project-keys/revoke/menu`                | `product/settings/project-keys/revoke`            | Variant  | The row's three-dot menu open: an anchored popover on desktop, a bottom sheet on mobile                                                                            |
| `product/settings/personal-keys/create`                    | `product/settings/personal-keys`                  | Screen   | Naming a key, its end, its projects and its access in the create modal                                                                                             |
| `product/settings/personal-keys/create/projects`           | `product/settings/personal-keys/create`           | Variant  | The key limited to one project, a chip in Project access                                                                                                           |
| `product/settings/personal-keys/create/reveal`             | `product/settings/personal-keys/create`           | Variant  | The one render of the new secret, in the modal that made it                                                                                                        |
| `product/settings/personal-keys/revoke`                    | `product/settings/personal-keys`                  | Screen   | The revoke confirmation over the row it belongs to                                                                                                                 |
| `product/settings/personal-keys/revoke/menu`               | `product/settings/personal-keys/revoke`           | Variant  | The row's three-dot menu open                                                                                                                                      |
| `product/settings/signed-in-apps/desktop`                  | `product/settings/signed-in-apps`                 | Variant  | The pane in the desktop app's window, whose own sign-in says This app                                                                                              |
| `product/settings/signed-in-apps/revoke`                   | `product/settings/signed-in-apps`                 | Screen   | The revoke confirmation naming the app and its device label, with its working state                                                                                |
| `product/settings/signed-in-apps/revoke/menu`              | `product/settings/signed-in-apps/revoke`          | Variant  | The row's three-dot menu open                                                                                                                                      |
| `product/settings/signed-in-apps/revoke/current`           | `product/settings/signed-in-apps/revoke`          | Variant  | The window revoking its own sign-in, which warns that it signs out                                                                                                 |
| `product/settings/members/identity`                        | `product/settings/members`                        | Variant  | Managing someone whose only name is their email address, longer than the column                                                                                    |
| `product/settings/members/scope-loading`                   | `product/settings/members`                        | Screen   | The pane asked for by address while the scope loads: its wait, a bar for the workspace's name                                                                      |
| `product/settings/members/remove`                          | `product/settings/members`                        | Screen   | The removal confirmation over the person it concerns, with its working state                                                                                       |
| `product/settings/members/invitation-sending`              | `product/settings/members`                        | Screen   | Send invitation busy with Sending…, with the address and the role it sends disabled                                                                                |
| `product/settings/members/invitation-revoking`             | `product/settings/members`                        | Screen   | Revoke invitation busy with Revoking… on the invitation's own row                                                                                                  |
| `product/settings/members/role-saving`                     | `product/settings/members`                        | Screen   | Save role busy with Saving…, with the chosen role and the removal disabled                                                                                         |
| `product/settings/workspace/suspended`                     | `product/settings/workspace`                      | Screen   | The GitHub accounts fact naming its one account as suspended                                                                                                       |
| `product/settings/workspace/absent`                        | `product/settings/workspace`                      | Screen   | The GitHub accounts fact reading None, before the first account and after the last is removed                                                                      |
| `product/settings/workspace/accounts-loading`              | `product/settings/workspace`                      | Screen   | The GitHub accounts fact while its installation list loads: a placeholder where the names go                                                                       |
| `product/settings/workspace/accounts-unreadable`           | `product/settings/workspace`                      | Screen   | The GitHub accounts fact when that read failed: "Couldn’t load" and a quiet Try again                                                                              |
| `product/settings/github/suspended`                        | `product/settings/github`                         | Screen   | The organization's installation suspended on GitHub, with Resume on GitHub on its row                                                                              |
| `product/settings/github/member`                           | `product/settings/github`                         | Screen   | The accounts read by a member, with no row menu and no Add GitHub account                                                                                          |
| `product/settings/github/menu`                             | `product/settings/github`                         | Screen   | A row's three-dot menu open: an anchored popover on desktop, a bottom sheet on mobile                                                                              |
| `product/settings/github/remove`                           | `product/settings/github`                         | Screen   | The remove confirmation over the row it belongs to, with its working state                                                                                         |
| `product/settings/github/adding`                           | `product/settings/github`                         | Screen   | Add GitHub account busy with Adding… until the page leaves for GitHub                                                                                              |
| `product/settings/workspace/slug`                          | `product/settings/workspace`                      | Screen   | Workspace slug edit with address preview, validation and suggested recovery                                                                                        |
| `product/settings/workspace/slug-recovery`                 | `product/settings/workspace/slug`                 | Screen   | Address conflict recovery, with its own default and error states                                                                                                   |
| `product/settings/workspace/plan`                          | `product/settings/workspace`                      | Screen   | A downgraded workspace whose private project takes no new publication, with Upgrade for its owner                                                                  |
| `product/settings/workspace/plan-member`                   | `product/settings/workspace`                      | Screen   | The same consequence read by a member, with the sentence to ask an owner                                                                                           |
| `product/settings/workspace/scope-loading`                 | `product/settings/workspace`                      | Screen   | The pane asked for by address while the scope loads: bars for its facts, one waiting row                                                                           |
| `product/settings/workspace/saving`                        | `product/settings/workspace`                      | Screen   | Save changes busy with Saving…, with the name it sends kept in its field                                                                                           |
| `product/settings/billing/scope-loading`                   | `product/settings/billing`                        | Screen   | The pane asked for by address while settings loads, as Stripe returns: every fact a bar                                                                            |
| `product/settings/billing/route-loading`                   | `product/settings/billing`                        | Screen   | The same wait on its route on a wide surface until it hands over: the Project panes disabled                                                                       |
| `product/settings/billing/confirming`                      | `product/settings/billing`                        | Screen   | Returned from Checkout, re-reading billing until the subscription is confirmed                                                                                     |
| `product/settings/billing/delayed`                         | `product/settings/billing`                        | Screen   | The bounded confirmation ended before Team appeared, with one Check again action                                                                                   |
| `product/settings/billing/delayed/checking`                | `product/settings/billing/delayed`                | Variant  | Check again busy with Checking… while its one fresh read runs                                                                                                      |
| `product/settings/billing/trial`                           | `product/settings/billing`                        | Screen   | Team until the trial ends, with the date                                                                                                                           |
| `product/settings/billing/past-due`                        | `product/settings/billing`                        | Screen   | Payment failed, with the one action that opens the Customer Portal                                                                                                 |
| `product/settings/billing/ending`                          | `product/settings/billing`                        | Screen   | Team until the period end, after cancellation                                                                                                                      |
| `product/settings/billing/admin`                           | `product/settings/billing`                        | Screen   | The Team pane read by an admin, with no actions                                                                                                                    |
| `product/settings/billing/admin-free`                      | `product/settings/billing`                        | Screen   | The Free pane read by an admin, with Team prices and trial copy but no Upgrade action                                                                              |
| `product/settings/billing/unavailable`                     | `product/settings/billing`                        | Screen   | Billing opens soon, where a deployment has none configured                                                                                                         |
| `product/settings/billing/unpriced`                        | `product/settings/billing`                        | Screen   | Team without amounts when a configured price is unverified, with the Pricing link                                                                                  |
| `product/settings/billing/checkout-opening`                | `product/settings/billing`                        | Screen   | Upgrade to Team busy with Opening… until the page leaves for Checkout                                                                                              |
| `product/settings/billing/portal-opening`                  | `product/settings/billing`                        | Screen   | Manage billing busy with Opening… until the page leaves for the Customer Portal                                                                                    |
| `product/settings/billing/overage`                         | `product/settings/billing`                        | Screen   | A Team workspace past its Mokly credits for the month, on overage below its limit                                                                                  |
| `product/settings/billing/overage/limit`                   | `product/settings/billing/overage`                | Variant  | The same workspace with its overage at the owner's limit, which the limit field raises                                                                             |
| `product/settings/billing/on-hold`                         | `product/settings/billing`                        | Screen   | Team with overage on hold and Mokly credits used up: one line under the limit says why                                                                             |
| `product/settings/billing/on-hold/admin`                   | `product/settings/billing/on-hold`                | Variant  | The same workspace read by an admin, with the line under the limit fact                                                                                            |
| `product/settings/billing/on-hold/no-billing-period`       | `product/settings/billing/on-hold`                | Variant  | A live Team subscription whose period start Mokly has not read: Renews and the reset still show                                                                    |
| `product/settings/billing/on-hold/price-unverified`        | `product/settings/billing/on-hold`                | Variant  | The line when Mokly could not verify its overage price                                                                                                             |
| `product/settings/billing/on-hold/deletion-started`        | `product/settings/billing/on-hold`                | Variant  | The line after an owner started to delete the workspace and the deletion failed                                                                                    |
| `product/settings/billing/limit-saving`                    | `product/settings/billing`                        | Screen   | Save limit busy with Saving…, with the typed limit kept in its disabled field                                                                                      |
| `product/settings/billing/limit-refused`                   | `product/settings/billing`                        | Screen   | Save limit refused while Mokly was busy: the write failure, with Try again                                                                                         |
| `product/settings/agents/refused`                          | `product/settings/agents`                         | Variant  | The member's refused login: Stopped working beside Claude, Replace and the row menu                                                                                |
| `product/settings/agents/unavailable`                      | `product/settings/agents`                         | Screen   | Logins open soon, where a deployment has no key that seals logins                                                                                                  |
| `product/settings/agents/connect`                          | `product/settings/agents`                         | Screen   | The member's Connect modal on a subscription token, with its working and refused states                                                                            |
| `product/settings/agents/connect/api-key`                  | `product/settings/agents/connect`                 | Variant  | The same modal on an API key of the member's Anthropic account                                                                                                     |
| `product/settings/agents/connect/endpoint`                 | `product/settings/agents/connect`                 | Variant  | The same modal on an own endpoint                                                                                                                                  |
| `product/settings/agents/remove`                           | `product/settings/agents`                         | Screen   | The remove question over the member's login, with its working state                                                                                                |
| `product/settings/agents/connect-codex`                    | `product/settings/agents`                         | Screen   | Connect Codex over the member's pane, on an API key of the member's OpenAI account                                                                                 |
| `product/settings/agents/connect-codex/endpoint`           | `product/settings/agents/connect-codex`           | Variant  | The same modal on an own endpoint that serves the OpenAI Responses API                                                                                             |
| `product/settings/agents/remove-codex`                     | `product/settings/agents`                         | Screen   | The remove question over the member's Codex login                                                                                                                  |
| `product/settings/agents/refused-codex`                    | `product/settings/agents`                         | Screen   | The member's refused Codex login: Stopped working beside Codex, Replace and the row menu, under a working Claude row                                               |
| `product/settings/agents/favourites`                       | `product/settings/agents`                         | Screen   | The Favourites section under Logins: Opus 5.5 High, Opus 5.5 Max, Sonnet 5.5 Medium and GPT-6.2 Sol High, each with its handle, picker and ×, then Add a favourite |
| `product/settings/agents/favourites/empty`                 | `product/settings/agents/favourites`              | Variant  | No favourite: the line Add a favourite to show it first in the model menu, in place of the list                                                                    |
| `product/settings/agents/favourites/add`                   | `product/settings/agents/favourites`              | Variant  | Add a favourite open: every model in one group for each agent, with no efforts, below the button on a computer and in a sheet on a phone                           |
| `product/settings/agents/favourites/limit`                 | `product/settings/agents/favourites`              | Variant  | Five favourites: Add a favourite is off, and a line says that the model menu shows five at most                                                                    |
| `product/settings/agents/favourites/failed`                | `product/settings/agents/favourites`              | Variant  | A move that the account did not save: the saved list, with the cause above it and Details beneath it                                                               |
| `product/settings/agents/favourites/failed-empty`          | `product/settings/agents/favourites`              | Screen   | A refused first favourite: the line in place of the list, with the cause above it and Details beneath it                                                           |
| `product/settings/agents/favourites/no-free-effort`        | `product/settings/agents/favourites`              | Screen   | A pick of Haiku 5.5 while it is a favourite at each of its efforts: nothing added, and the line under the list says why                                            |
| `product/settings/agents/favourites/picker`                | `product/settings/agents/favourites`              | Screen   | The picker of GPT-6.2 Sol High open below its row: All models, then Effort High                                                                                    |
| `product/settings/agents/favourites/hidden`                | `product/settings/agents/favourites`              | Screen   | A favourite whose model the list no longer holds: its row greyed, with its handle, its greyed picker and ×, and the line under it that says why                    |
| `product/settings/agents/favourites/saving`                | `product/settings/agents/favourites`              | Screen   | A removal that saves: the row greyed, its × Removing… with the busy spinner, and the other controls off                                                            |
| `product/settings/workspace-agents/refused`                | `product/settings/workspace-agents`               | Variant  | The workspace's refused login, read by an owner: Stopped working, Replace and the row menu                                                                         |
| `product/settings/workspace-agents/unavailable`            | `product/settings/workspace-agents`               | Screen   | The same notice over the workspace's pane, for every reader                                                                                                        |
| `product/settings/workspace-agents/connect`                | `product/settings/workspace-agents`               | Screen   | The Connect modal for Claude over the workspace's pane, on an API key                                                                                              |
| `product/settings/workspace-agents/connect/endpoint`       | `product/settings/workspace-agents/connect`       | Variant  | The same modal on an own endpoint                                                                                                                                  |
| `product/settings/workspace-agents/remove`                 | `product/settings/workspace-agents`               | Screen   | The remove question over the workspace's login, read by an owner, with its working state                                                                           |
| `product/settings/workspace-agents/connect-codex`          | `product/settings/workspace-agents`               | Screen   | Connect Codex over the workspace's pane, on an API key of the workspace's OpenAI account                                                                           |
| `product/settings/workspace-agents/connect-codex/endpoint` | `product/settings/workspace-agents/connect-codex` | Variant  | The same modal on an own endpoint that serves the OpenAI Responses API                                                                                             |
| `product/settings/workspace-agents/remove-codex`           | `product/settings/workspace-agents`               | Screen   | The remove question over the workspace's Codex login, read by an owner                                                                                             |
| `product/settings/workspace-agents/refused-codex`          | `product/settings/workspace-agents`               | Screen   | The workspace's refused Codex endpoint, read by an owner: Stopped working beside Codex, Replace and the row menu                                                   |
| `product/settings/workspace-agents/member`                 | `product/settings/workspace-agents`               | Screen   | The workspace's logins read by a member or a reviewer, with no row menu and no Connect                                                                             |
| `product/settings/workspace-agents/member/refused`         | `product/settings/workspace-agents/member`        | Variant  | Its refused login, read by a member or a reviewer: Stopped working, no Replace, no row menu                                                                        |
| `product/settings/danger/scope-loading`                    | `product/settings/danger`                         | Variant  | The pane asked for by address while the scope loads: bars for the project's name                                                                                   |

The Account and GitHub accounts panes each carry a fourth variant, `desktop`,
which draws their GitHub action in the desktop app's window;
[Product mockups: desktop app](./product-mockups-account-desktop.md) lists it
with the other desktop drawings. That page also lists
`product/settings/billing/desktop`, which draws the Billing pane's actions in
the window.

The Project folder holds the pane with its three states and
`product/settings/project/no-builds`, `product/settings/project/builds-saving`
for the Automatic builds switch while it saves,
`product/settings/project/visibility` with both free-plan refusals and the
Make private write as its variants, `product/settings/project/scope-loading`
for the pane asked for by address while the settings scope loads, and
`product/settings/project/slug` with its states and the conflict. The pane draws the administrator's Automatic builds switch beneath
the project's facts, in a section of its own because it writes without Save. The Workspace pane carries the plan as a fact in
every drawing; its empty state is still the workspace with no project, which
starts on Free. Its downgraded owner drawing offers Upgrade; its member drawing
asks an owner. The Billing pane gives owners its billing action and tells admins
that an owner manages billing. After a returned Checkout still reads Free for
the bounded confirmation period, `product/settings/billing/delayed` offers one Check
again action. On Team, `product/settings/members` names beside Invite the seat kind the
chosen role adds and its monthly price. The read-only Access pane lists existing
grants without pricing a write it cannot make.

The two Agents panes, `product/settings/agents` in You and
`product/settings/workspace-agents` in Workspace, draw the logins of
[Agent logins](./agent-logins.md). Each lists Claude, then Codex.
The member's Connect Claude offers a subscription token, an API key or an own
endpoint, and the workspace's an API key or an own endpoint; each opens over
its pane with no login yet. Connect Codex offers an API key of the OpenAI
account or an own endpoint that serves the OpenAI Responses API, over each
pane. The Codex drawings of Connect, Remove and a refused login are screens
beside each pane, not variants, because each pane already has four variants.
Connect's write and Remove's write are the same for each agent, so only
Claude's drawings show them. Connect's write is drawn once, over the
member's pane: **Connecting…** while it runs, with the pasted token, the kinds
of login and **Cancel** disabled, and a refusal while Mokly was busy, in the
`write-failure` fragment with **Try again**. A row menu's **Remove** opens a
modal over the row, "Remove your Claude login?" over the member's pane and
"Remove Mokly Team’s Claude login?" over the workspace's, and the same
questions with Codex over each Codex row. It says "Turns that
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
pool as bars. `product/settings/agents/favourites` and its folder draw the
states of the [Favourites section](./settings-dialog-agents.md#favourites),
which every drawing of the member's pane also shows.

`product/account/choose-repository` requires a project slug suggested from the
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
