# Viewer Paths

The path form of the viewer's addresses: how an address names a branch and a
screen. [Viewer address state](./viewer-address-state.md) defines what each
address shows and the keys that stay in the query.
[Product navigation](./product-navigation.md) lists every route.

## Grammar

| Address                                                    | Names                            |
| ---------------------------------------------------------- | -------------------------------- |
| `/:workspace/:project`                                     | The project                      |
| `/:workspace/:project/branches/<branch>`                   | A branch                         |
| `/:workspace/:project/pull-requests/:number`               | A pull request                   |
| Each address above with `/screens/<entry path>` at the end | One catalogue entry on that page |

An example is
`/firna/mokly/branches/calummoore/new-palette/screens/app/home`: the entry
`app/home` on the branch `calummoore/new-palette`.

`<branch>` is the branch name with its slashes as they are. In a branch
address, the first part named `screens` after the first part of the branch
ends the branch and starts the entry path. `<entry path>` follows the grammar
of [Selection mapping](./viewer-address-state.md#selection-mapping), so it
needs no encoding. An address that ends in `/screens` with no entry path names
the page without an entry.

Decision: the word `screens` separates the branch from the entry (Cal,
2026-12-23). `~` was rejected because the address then does not say what
follows. `/-/screens/` was rejected because it is longer and still needs an
exception. Escaped slashes were rejected because they are hard to read and
because [`returnTo`](./product-navigation.md#routes-and-entry) refuses them.

The commit, the snapshot, the view, the viewport, the scheme, the search, the
tags and the overlays stay in the query.

## Names That Stay In The Query

A path holds a branch name only when every `/`-separated part of the name
meets all of these rules:

- The part is not empty, `.` or `..`.
- Each character is an ASCII letter or digit, one of `.`, `_`, `@`, `+`, `=`,
  `,` and `-`, or U+00A0 or above.
- The part is not `screens`, unless it is the first part.

The path holds the ASCII characters as they are and the other characters as
percent-encoded UTF-8.

Any other name keeps the query form
`/:workspace/:project/branches?branch=<name>`. An example is
`design/screens`. The entry then stays in the query too, as
`catalogueScreen=<entry path>`. The publication and build addresses name no
entry in their path. Reason: a path that holds such a name reads as another
branch, or is refused by the browser, the router or `returnTo`.

## Earlier Addresses

An address with `branch=` or `catalogueScreen=` in its query continues to
work. When the path form can hold the value, the viewer replaces the address
with the path form in the same history entry, and keeps every other key. When
an address names a value in its path and in its query, the path wins.

The app, the server's links and Share write the path form where it can hold
the value.

## Hosts

A branch name can end in a part with a dot, such as `release/1.2`. Every host
of the web app therefore answers each path under
`/:first/:second/branches/` with the app document, also when its last part
holds a dot, unless the export holds a file at that path. The first two parts
are the workspace and the project, or `projects` and a project UUID.
