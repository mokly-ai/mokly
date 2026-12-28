# Viewer Paths

Status: The address of a thread waits for Milestone 6 of the threads plan (`plans/threads.md#milestone-6-threads-panel-in-the-app`).

The path form of the viewer's addresses: how an address names a branch and a
screen. [Viewer address state](./viewer-address-state.md) defines what each
address shows and the keys that stay in the query.
[Product navigation](./product-navigation.md) lists every route.

## Grammar

| Address                                              | Names                            |
| ---------------------------------------------------- | -------------------------------- |
| `/:workspace/:project`                               | The project                      |
| `/:workspace/:project/branches/<branch>`             | A branch                         |
| `/:workspace/:project/pull-requests/:number`         | A pull request                   |
| `/:workspace/:project/threads/<short ID>`            | A [thread](./threads.md)         |
| Each address above with `/~/<entry path>` at the end | One catalogue entry on that page |

An example is
`/firna/mokly/branches/calummoore/new-palette/~/app/home`: the entry
`app/home` on the branch `calummoore/new-palette`.

The part `~` ends the page and starts the entry path. Git allows `~` in no
branch name, so a branch never holds it. `<entry path>` follows the grammar of
[Selection mapping](./viewer-address-state.md#selection-mapping), so it needs
no encoding. An address that ends in `/~` with no entry path names the page
without an entry.

Decision: `~` separates the branch from the entry, and the path escapes every
branch name (Cal, 2026-12-24). So every branch has one form of address, with no
exception. The word `screens`, the choice of the day before, was replaced
because a branch such as `design/screens` holds it. `/-/screens/` was rejected
because it is longer and still needs an exception.

The commit, the snapshot, the view, the viewport, the scheme, the search, the
tags and the overlays stay in the query. The publication and build addresses
name no entry in their path.

## Branch Names

`<branch>` is the branch name with its slashes as they are. ASCII letters and
digits, `.`, `_`, `@`, `+`, `=`, `,` and `-` also stay as they are. Every other
character is percent-encoded UTF-8 with uppercase digits, so `fix#12` is
`fix%2312` and `100%` is `100%25`. A reader decodes the name exactly once. The
viewer replaces an address that escapes the same name in another way.

[`returnTo`](./product-navigation.md#routes-and-entry) accepts `%23` and `%25`
in a branch name, so signing in keeps the address of each branch.

## Earlier Addresses

An address with `branch=` or `catalogueScreen=` in its query continues to
work, and so does `/screens/<entry path>` after a project or a pull request.
The viewer replaces it with the form above in the same history entry, and
keeps every other key. When an address names a value in its path and in its
query, the path wins.

An upload can name a branch that Git refuses. A name keeps the query form
`/:workspace/:project/branches?branch=<name>`, with the entry in
`catalogueScreen=`, when one of its parts is empty, `.` or `..`, or when it
holds a space or one of `~`, `^`, `:`, `?`, `*`, `[` and `\`.

`/screens/` after a branch is a part of the branch name.

## Hosts

A branch name can end in a part with a dot, such as `release/1.2`. Every host
of the web app therefore answers each path under
`/:first/:second/branches/` with the app document, also when its last part
holds a dot, unless the export holds a file at that path. The first two parts
are the workspace and the project, or `projects` and a project UUID.
