---
title: "Settings"
description: "The panes that hold your account, your API keys and signed-in apps, a workspace, a project, its API keys and its access."
section: "cloud"
order: 7
status: "ahead"
---

<!-- Source: mokly-cloud protocol/cloud/settings-dialog.md, protocol/cloud/settings-dialog-github.md, protocol/cloud/product-navigation.md, protocol/cloud/product-accounts-and-roles.md, protocol/cloud/viewer-builds.md, protocol/cloud/api-keys.md -->

## Settings open over the page

Settings open over whatever you were doing and close back to it unchanged. On a
narrow screen each pane is a full-screen page with an index listing the
sections; the panes themselves are the same on both.

## The panes

| Section   | Pane             | What it holds                                                             |
| --------- | ---------------- | ------------------------------------------------------------------------- |
| You       | `account`        | Name, email, GitHub connection, sign out                                  |
| You       | `personal-keys`  | Personal API keys, create, reveal once, revoke                            |
| You       | `signed-in-apps` | The CLI and apps you allowed, revoke                                      |
| Workspace | `workspace`      | Name, GitHub accounts, projects overview                                  |
| Workspace | `github`         | GitHub accounts and connection actions                                    |
| Workspace | `members`        | People and pending invitations in one list, invite, each row's menu       |
| Workspace | `billing`        | Plan, seats in use, renewal and trial facts, upgrade and payment          |
| Project   | `project`        | Name, repository and config path, visibility, Automatic and Branch builds |
| Project   | `project-keys`   | Project API keys, create, reveal once, revoke                             |
| Project   | `access`         | Inherited workspace access and project grants                             |
| Project   | `danger`         | Delete the project                                                        |

The project panes appear when a project is in scope. Administrators see every
pane; members and reviewers see the You section and read-only workspace and
project panes, without the destructive and credential actions.

The **GitHub accounts** pane lists every account connected to the workspace.
Owners and admins can add an account, manage it on GitHub or remove it. Members
and reviewers can read the list.

## The project pane

The repository and config path are fixed once the project exists. Visibility is
private or public, and changing it asks you to confirm what the change does to
who can read the project's publications. Automatic builds turns builds of
pushes and pull requests on or off. Branch builds, beneath it, also builds
pushes to other branches while Automatic builds is on.

## API keys

A project key acts for one project, and it keeps working when a person leaves
the workspace. A personal key acts as you, with the access you choose, in all
your projects or only in the ones you pick.

Administrators create and revoke a project's keys in **Project API keys**.
Members and reviewers can read the list. You create your own keys in
**Personal API keys**.

Each row shows the key's name and prefix, what it may do, the projects a
personal key is limited to, when it expires and when it was last used. You
choose the expiry when you create a key: 30, 90 or 365 days, or never. A new
key's secret appears once, when you create it, and never again in a list or an
address — copy it into your CI secret storage while it is on screen.

Revoking asks for confirmation, because anything that uses the key stops
working. Create the replacement first and publishing does not stop.

## Signed-in apps

**Signed-in apps** lists every sign-in of the Mokly CLI, with its device, what
you allowed it to do and when it was last used. Revoking one asks for
confirmation, and that sign-in stops working until you run `mokly login` again.

## Members

The members pane lists everyone in the workspace and every invitation that is
still pending. **Invite** sends an invitation with the role you choose. Each
row's menu changes a person's role, removes them from the workspace, or
revokes an invitation. Removing a member and revoking an invitation are
confirmed.

## Deleting a project

The danger pane names the project, states that its publications become
unavailable, and keeps the control disabled until you type the name back.
