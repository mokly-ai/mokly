# Product Mockups: Operator

This inventory is part of [Product mockups](./product-mockups.md). It lists
the drawings of the [operator section](./operator-section.md). Its paths match
the current source and generated catalogue.

## Operator

The operator section is drawn as a Full page outside the viewer, the third
full page beside account entry and onboarding. On desktop, a 48px top bar
holds the wordmark, **Operator** and, at its end, **Back to Mokly**, which
leads to `/dashboard`. Beneath it, a 212px rail holds the Operator label over
Overview, Users and Workspaces, marks the current part, and shows who is
signed in at its foot. The content beside it is centred at up to 1200px. On
mobile, the page is one column under a 48px bar with the way back and the
wordmark. The Overview's bar goes back to Mokly, and its content lists Users
and Workspaces above the tiles. Every other screen's bar goes back one step.
Screen modules live under `src/screens/product/operator/`, the shared charts
under `src/screens/product/charts/`, the shared tiles, cards, tables and
headers under `src/screens/product/dashboard/`, and entries under
`src/entries/product/operator/`. The screen root owns the document's single
`main` landmark and `h1`.

| Path                                 | Canonical content                                                                                                     | Empty                                                       | Error recovery                      |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------- |
| `product/operator/overview`          | Header with the last daily count, four metric tiles, sign-ups and active users trends, builds, billing, history       | Tiles with their totals; No daily counts yet. in the charts | Overview couldn’t load; retry       |
| `product/operator/users`             | Search by email, a table of users, Next page                                                                          | No matching users; Clear search                             | Users couldn’t load; retry          |
| `product/operator/workspaces`        | Search by name or address, a table of workspaces, Next page                                                           | No matching workspaces; Clear search                        | Workspaces couldn’t load; retry     |
| `product/operator/users/detail`      | Header, account facts, workspaces and project grants with plans and roles                                             | A new account with no workspace or grant                    | This user couldn’t load; retry      |
| `product/operator/workspaces/detail` | Header with plan and subscription badges and the Stripe customer, facts, members, GitHub accounts, projects, activity | A free workspace with its owner and no project              | This workspace couldn’t load; retry |

Each screen has the `empty`, `loading` and `error` variants. A wait draws the
layout it waits for: the tiles, the chart frames with their gridlines, the
cards' labels and one table row, each value as a bar. The user detail and the
workspace detail each have their own states, so each is a screen beside its
list, in the list's folder. Each detail also has a `not-found` variant: a user
or a workspace that does not exist or was deleted, with a way back to its
list. Each list also has a `none` variant: a fresh environment whose list
holds no record while no search is given, which draws the empty search field
over "No users yet." or "No workspaces yet." and no Next page.

The overview's tiles are users, 30-day active users, workspaces and storage.
Each shows its total, its change over 7 or 30 stored days with a glyph that
repeats the sign, one related total beneath, and a sparkline of the 90 stored
days. Sign-ups per day are columns and 30-day active users a line, each with
its newest stored day at the card's head and a text summary. The builds of
the last 30 days are ranked bars by result, largest first, each with its
count and share, Published in the accent, under the success rate: published
builds of the builds that ran to a result. The daily history lists the 14 newest stored
days, eight columns on desktop and the first four on mobile. The charts are
static drawings; the application adds their pointer and keyboard readouts.

The lists are tables with a header row. A user's row shows an initials
avatar, the address over the GitHub login, the workspace count, the day the
account joined, and when it was last active as a relative time with the day
as its tooltip, or "Not recorded". A workspace's row shows its mark, its name
over its address, its plan badge, its members, its projects and the day it
was created. A record's page opens with its mark, its name as the heading,
its line and its badges, then a strip of key facts and its cards.

The section draws records only. A row that opens a record is one link over its
whole frame. Projects, builds and publications are table rows that open
nothing, so no drawing shows what a customer published.

The account menu's **Operator** item is drawn in
[Viewer inventory](./product-mockups-viewer.md#viewer), and it leads to
`product/operator/overview`.
