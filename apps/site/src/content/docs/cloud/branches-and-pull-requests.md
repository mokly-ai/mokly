---
title: "Branches and pull requests"
description: "How an upload becomes a publication, and what a branch or pull request link resolves to."
section: "cloud"
order: 4
status: "ahead"
---

<!-- Source: mokly-cloud protocol/cloud/product-navigation.md, protocol/cloud/viewer.md, protocol/cloud/viewer-builds.md -->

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

A publication belongs to its commit. When a branch or a pull request moves to a
commit that is already published, it shows that publication at once, whichever
branch published it.

A failed upload never replaces the publication that is ready, so what your team
is reading stays readable while a build is being fixed.

## Before anything is published

A branch with no publication shows its build while one runs. Otherwise, in a
project that builds, members see Publish this branch; administrators of a
project that publishes from CI see Set up publishing; and everyone else sees
that nothing is published yet, with the switcher to choose another branch.

## History

History lists the commits of a branch or pull request by day, newest first,
and each commit opens its screens. When the build of a commit failed, a project
member sees Build failed at the end of its row, which opens the build's
details. A project without a repository link lists its uploads instead, and a
failed upload says Upload failed.

## What a viewer link carries

The address of what you are reading holds the branch or pull request and your
place in it. The branch and the screen you have open are in the path, such as
`/acme/website/branches/new-header/~/home`. The project's own address
names no branch, and shows the default branch. Without a commit, an address opens the newest screens of the branch each time
you load it. It holds one commit after you open that commit in History, or when you come from
a build, a GitHub check or the link that `mokly publish` prints.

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

When a newer publication arrives, the one you are on stays on screen and View
latest takes you to the new one. Nothing moves you to another head on its own.
