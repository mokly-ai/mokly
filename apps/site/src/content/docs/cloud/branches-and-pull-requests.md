---
title: "Branches and pull requests"
description: "How an upload becomes a publication, and what a branch or pull request link resolves to."
section: "cloud"
order: 4
status: "ahead"
---

<!-- Source: mokly-cloud protocol/cloud/product-navigation.md, protocol/cloud/viewer.md, protocol/cloud/viewer-builds.md, protocol/cloud/viewer-history.md, protocol/cloud/viewer-build-navigation.md, protocol/cloud/viewer-chrome-live-stage.md -->

## Publications do not change

Each accepted upload becomes one publication with its own address. A branch
name and a pull request number are labels that point at a publication; a
publication never points back at a branch, so a link to one always opens the
screens that were published.

Publication details name the head revision it was built from and when it was
published.

## The latest ready publication

Opening a branch or a pull request resolves to its latest ready publication.
Open it again after a new publish and you may get a newer one; open a
publication address again and you always get the same screens.

A publication belongs to its commit. If you open a branch or pull request
that points to a commit that is already published, its screens open at once.
It does not matter which branch published them.

A failed upload never replaces the publication that is ready, so what your team
is reading stays readable while a build is being fixed.

## Before anything is published

A branch with no publication shows its build while one runs. Otherwise, in a
project that builds, members see Publish this branch; administrators of a
project that publishes from CI see Set up publishing; and everyone else sees
that nothing is published yet. To open another branch, select the branch name or
thread title in the bar.

## History

History lists the commits of a branch or pull request, newest first. It groups
the rows by day in the order of each group's first row. Open a commit to see
its screens. If a commit has no stored screens and its build failed, project
members can select **Build failed** on its row to open the build details.
The row for the commit on screen says **Current** in place of **Build failed**.
A project without a repository link lists its uploads instead. A failed
upload says **Upload failed**.

## What a viewer link carries

The address of what you are reading holds the branch or pull request and your
place in it. The branch and the screen you have open are in the path, such as
`/acme/website/branches/new-header/~/home`. The project's own address names no
branch and shows the default branch. When you open an address without a commit,
the viewer resolves its branch or pull request again. The address holds one
commit when you come from History, a build, a GitHub check or the link that
`mokly publish` prints.

| Key        | Values                                              |
| ---------- | --------------------------------------------------- |
| `view`     | `all` or `changes`; a check link asks for `changes` |
| `viewport` | `desktop` or `mobile`                               |
| `scheme`   | `light` or `dark`                                   |

A value that does not fit the publication falls back to the default rather than
failing the page. Back and forward restore what you were reading. A link to a
screen that the publication no longer has says so and offers the current
catalogue.

## While you are reading

A push does not change the screens you have open, even when the branch address
shows live screens. If a newer commit needs time, the bar shows its short SHA
with “getting ready”. When **View latest** appears, select it to open the
commit. If the bar says the commit couldn’t get ready, **View latest** opens
the commit and shows why.
