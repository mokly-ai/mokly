---
title: "Connect a repository"
description: "Create a workspace, then link a GitHub repository or publish with the Mokly CLI."
section: "cloud"
order: 2
status: "ahead"
---

<!-- Source: mokly-cloud protocol/cloud/product-navigation.md, protocol/cloud/product-accounts-and-roles.md, protocol/cloud/cloud-builds.md -->

## Sign in

Signing in and signing up are the same one-use email link. Give your address,
then open the link from your mail to finish. The sent page shows the address
you submitted and offers Resend link and Change email. Sending a link never
tells anyone whether an account already exists.

## Create a workspace

Your first screen after signing in creates a workspace: the team that owns
projects and can invite members. Give it a name and continue.

## Install the GitHub App

To let Mokly build your catalogue, install the App on the personal GitHub
account or GitHub organization that owns the code. Choose which repositories
it can read. You can change that selection on GitHub at any time. Installing
also links your GitHub identity to Mokly for sign-in. Cancelling returns you to
the install step.

A workspace can connect several GitHub accounts. Add another account from the
**GitHub accounts** settings pane. A workspace with a connected installation
goes straight to choosing a repository.

An installation started on GitHub, or a change saved with Configure on GitHub,
returns to Mokly as **Connect a GitHub account**. Choose the workspace, then
**Continue on GitHub**. A GitHub account belongs to one workspace. If another
workspace has it, remove it from that workspace first. When an owner of a
GitHub organization must approve the App, Mokly shows **Installation
requested**.

Owners and admins can install the App. Owners, admins and members can choose
**Publish with the CLI instead** on the install step or beneath the repository
select. Reviewers cannot create projects.

## Choose the repository and the config path

Pick a repository that the App can read. With one connected installation, the
list is flat. With several, it groups repositories under their GitHub account
names. **Manage repository access** opens GitHub when the workspace has one
account. With several accounts, it opens the GitHub accounts settings pane.

When you pick a repository, Mokly fills Config path with the
`mokly.config.json` nearest the root of its default branch. When it finds more
than one, the others follow "Also found:" under the field. Choose one to use
it. When it finds none, Config path keeps `mokly.config.json`.

You can type any other repository-relative path that ends in `.json`, without
absolute paths or `..` segments.

Creating a project for a repository and config path that already has one opens
the existing project instead of making a second.

## Publish with the CLI

**Publish with the CLI instead** opens a form titled **Publish with the CLI**.
Enter **Repository**, Config path and the project slug, then choose
**Create project**. Repository accepts `<host>/<owner>/<name>` from any Git
host. A two-segment `<owner>/<name>` uses `github.com`. Config path starts as
`mokly.config.json`.

The project has no repository link. Publish with the Mokly CLI by hand or from
CI, using a project token. Mokly hosts the catalogue, compares versions and
keeps history. The project has no builds, GitHub check or pull request details.
Automatic builds stays off.

## Start publishing

A new project linked to GitHub starts publishing its default branch. **Open
project** takes you to it while it builds. Builds covers later automatic
publishing.

The CLI can also publish a project linked to GitHub. The Continuous integration
section covers the publish action, command and project token.

## Read the check with a coding agent

In a project linked to GitHub, each commit that Mokly builds or publishes gets
a GitHub check named `Mokly`. A coding agent that opens a pull request can read
that check. With the GitHub CLI signed in, the agent runs:

```shell
gh pr checks --json name,state,link --jq '.[] | select(.name == "Mokly")'
```

`state` is the result of the check, and `link` is its details URL. The
details URL opens the build in Mokly for a cloud build, and the Changes of the
publication for a publish from the CLI. The summary of the check gives the
counts of changed, added and removed screens. When a build fails, the summary
names the cause and the step and ends with the last lines of the build output,
so the agent can fix the error:

```shell
gh api "repos/{owner}/{repo}/commits/$(git rev-parse HEAD)/check-runs?check_name=Mokly" --jq '.check_runs[0].output.summary'
```

When `gh` is not signed in, the agent can read the check of a public
repository from the GitHub REST API without a token. The `details_url` field
of the check run is the details URL:

```shell
curl -s "https://api.github.com/repos/OWNER/REPO/commits/$(git rev-parse HEAD)/check-runs?check_name=Mokly"
```

For a private repository, sign the GitHub CLI in with `gh auth login`, or
give the agent the details URL. On the pull request, choose **Details** beside
the `Mokly` check. The check page on GitHub shows the summary and a link to
Mokly. Copy that link and give it to the agent.
