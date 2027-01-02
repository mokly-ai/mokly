# Product Mockups: Install And Repository Steps

This inventory is part of [Product mockups: account](./product-mockups-account.md).
It lists the drawings of the install step, the repository step and the CLI
form. Its paths match the current source and generated catalogue.

## Install And Repository Steps

The install step draws for the reader's role. An owner or admin gets one
control, **Install on GitHub**, and no fact rows. A row that reads "Not
connected" would name the absence that the control removes. The default page
is the absent state: the title, the line "Choose the repositories Mokly can
read." and the action. The empty page repeats it, because a step with nothing
bound has no emptier drawing. The error page is the suspension: a fact that
reads "Suspended" with **Resume on GitHub** beside it, above the same action.
A connected workspace has no drawing here, because the route never shows the
step. While its reads run, the step draws the owner's and the admin's form,
because the person who creates a workspace owns it, and names the read in the
line under the title. While its write runs, the step keeps **Install on
GitHub**, busy with "Installing…", with Back and the CLI line.

`app/account/install-app` is a folder. Its canonical screen draws the four
pages above, and seven screens stand beside it:

| Path                                           | What it draws                                                                                                                                                                    |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/account/install-app/member`               | The step for a member: the title, "Ask an owner or admin to install it." and no action                                                                                           |
| `app/account/install-app/reviewer`             | The step for a reviewer: **No projects yet**, "Ask an owner or admin to create the first project." and no action                                                                 |
| `app/account/install-app/connect`              | The connect situation, `/install?installationId=N`, with its states, its fact-row variant and the `connecting` and `opens-soon` screens in its folder                            |
| `app/account/install-app/suspended-unreadable` | The suspension when the installation list could not be read: **Suspended**, "Couldn’t load" and a quiet **Try again** where **Resume on GitHub** would be, above the same action |
| `app/account/install-app/suspended-loading`    | The suspension while the installation list is read: **Suspended** and a placeholder where **Resume on GitHub** would be, above the same action                                   |
| `app/account/install-app/installing`           | The step while its write runs: **Install on GitHub**, busy with "Installing…", with Back and the CLI line                                                                        |
| `app/account/install-app/opens-soon`           | Where the deployment has no GitHub App: "App installation opens soon" above **Install on GitHub** before any press, with Back and the CLI line                                   |

The member and reviewer drawings keep the step's strip and its way back.

Every drawing of the install step for a reader who can create a project, and
every drawing of the repository step, ends with the line **Publish with the CLI
instead** under the panel. The line opens the CLI form. A wait draws the line
as text with no link, because its target needs the workspace's slug. The
reviewer's drawing does not draw it, because a reviewer creates no project.
The connect situation does not draw it.

The connect situation is step 2 of the strip, with the title **Connect a
GitHub account**. Its canonical page draws a **Workspace** select over the
workspaces that the reader administers, then **Continue on GitHub** with the
GitHub glyph. The `one-workspace` variant draws the workspace as a fact row.
The empty variant draws the line "Create a workspace to connect this
account." and **Create a workspace**. The loading variant says "Loading your
workspaces". The error variant says "Workspaces couldn’t load" and offers
**Try again**. The strip claims the workspace step only when the reader has a
workspace. The connect situation already draws five pages, so its write is the
screen `app/account/install-app/connect/connecting` in its folder: the
canonical form with **Continue on GitHub** busy with "Connecting…" until the
page leaves for GitHub. The screen `app/account/install-app/connect/opens-soon`
beside it draws "App installation opens soon" above the same form, where the
deployment has no GitHub App.

The repository step draws one field for the repository: the registered
`forms/selector` labelled Repository, closed on the chosen repository. The
canonical page draws a workspace with two connected GitHub accounts, so the
select takes one section for each account, titled with the account name.
Under the field one sentence says "Don’t see it? Manage repository access".
With several accounts, its link opens the GitHub accounts pane. Config path,
which holds the detected `apps/web/mokly.config.json`, the project slug with
its address preview, **Visibility** and **Create project** follow. **Visibility**
uses the registered `forms/segmented` at the free plan's Public, with its line,
and stays disabled while the step reads or writes. The empty page draws the
select disabled over "No repositories yet", keeps the manage link, and shows
Custom path in Config path, with `mokly.config.json` in its field. A failed
list offers **Try again** under
"Repositories couldn’t load".

| Path                                               | What it draws                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/account/choose-repository/open`               | The select open: the registered `forms/options-list` under the field, with the search field and one titled section for each account                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `app/account/choose-repository/one-account`        | A workspace with one account: a flat select, and a sentence whose link opens that installation's page on GitHub in a new tab                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `app/account/choose-repository/config-paths`       | A repository with several configurations: the Config path select holds the shallowest path and lists every found path in the order of the read, then Custom path. The `loading` variant draws the read: the select holds "Finding config files" in its waiting form, and **Create project** is disabled. The `picked` variant draws the select after the reader chose the third path. The `custom` variant draws Custom path chosen, with the Custom path field beneath it holding the path the select held. The `none` variant draws a repository with no configuration found: the select holds Custom path, and its field holds `mokly.config.json` |
| `app/account/choose-repository/slug-taken`         | The taken-address refusal, and as its Empty variant an address suggestion that could not load                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `app/account/choose-repository/creating`           | The step while its write runs: the form, with **Create project** busy with "Creating…"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `app/account/choose-repository/cli`                | The CLI form with its empty, loading and error states, and its wait for the workspace as the `workspace-loading` variant                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `app/account/choose-repository/private`            | An owner who chose Private on the free plan: "Private projects are on Team", **Upgrade** and **Create project** disabled                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `app/account/choose-repository/private/opens-soon` | Where billing is not configured: "Billing opens soon." above **Upgrade** before any press, which is disabled, with no retry                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `app/account/choose-repository/private/desktop`    | The `private` screen in the desktop app's window: **Upgrade** with the external glyph leads to its `team` variant, the step on Team                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `app/account/choose-repository/cli/private`        | The CLI form with Private chosen on the free plan, and the same variants as the `private` screen                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

On the `private` screen, **Upgrade** leads to
`app/settings/billing/repository-step`, the Checkout landing over the
step. Its `opening` variant draws **Upgrade** busy with "Opening…" until the
page leaves for Checkout, and its `refused` variant draws the refusal above
**Try again**. Its `member` variant asks an owner in place of **Upgrade**. Its
`team` variant starts at Private with no plan line, and **Create project**
leads to `app/account/project-created/private`. `cli/private` draws the
same for the CLI form. Its **Upgrade** leads to
`app/settings/billing/cli-form`, and its `team` variant's **Create
project** leads to `app/account/project-created/private-cli`.

The CLI form, `/:workspace/-/new/cli`, is step 3 of the strip, with the title
**Publish with the CLI**. It asks for **Repository**, Config path, the project
slug with its address preview and **Visibility**, then **Create project**. The
repository is the Mokly CLI's repository identity, `<host>/<owner>/<name>`, and
the drawings name a repository on a host other than github.com. **Back**
returns to the repository step when the workspace has a connected account, and
to the install step otherwise. **Visibility** is drawn as on the repository
step. The canonical page draws a workspace with connected accounts. The empty
page draws the untouched form for a workspace with nothing installed: the
placeholder shows the identity's shape, the strip does not claim the install
step, and **Back** returns to the install step. The loading page draws the
project in creation. The error page draws the `duplicate-project`
refusal. The sentence beside **Create project** links to the project that
exists, the control keeps its label, and the reference stays under it.
