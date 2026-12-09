# Product Mockups: Operator

This inventory is part of [Product mockups](./product-mockups.md). It lists
the drawings of the [operator section](./operator-section.md). Its paths match
the current source and generated catalogue.

## Operator

The operator section is drawn in the settings frames: the registered settings
dialog on desktop, over the same inert viewer stage that the
[settings inventory](./product-mockups-settings.md#settings) draws, and the
registered full-screen settings layer on mobile. The dialog's rail holds one
group, Operator, with Overview, Users and Workspaces, and marks the current
part. On mobile, the Overview also lists Users and Workspaces, its bar closes
the section, and every other screen's bar goes back one step. Screen modules
live under `src/screens/product/operator/`, and entries under
`src/entries/product/operator/`. The screen root owns the document's single
`main` landmark and `h1`.

| Path                                 | Canonical content                                                                     | Empty                                     | Error recovery                      |
| ------------------------------------ | ------------------------------------------------------------------------------------- | ----------------------------------------- | ----------------------------------- |
| `product/operator/overview`          | People, Workspaces, Builds 30 days, Billing and storage with the Stripe link, history | A fresh environment; No daily counts yet. | Overview couldn’t load; retry       |
| `product/operator/users`             | Search by email, user rows, Next page                                                 | No matching users; Clear search           | Users couldn’t load; retry          |
| `product/operator/workspaces`        | Search by name or address, workspace rows, Next page                                  | No matching workspaces; Clear search      | Workspaces couldn’t load; retry     |
| `product/operator/users/detail`      | Account facts, workspaces and project grants with roles                               | A new account with no workspace or grant  | This user couldn’t load; retry      |
| `product/operator/workspaces/detail` | Plan facts with the Stripe customer, members, GitHub accounts, projects, activity     | A free workspace with no project          | This workspace couldn’t load; retry |

Each screen has the `empty`, `loading` and `error` variants. The user detail
and the workspace detail each have their own states, so each is a screen
beside its list, in the list's folder. Each detail also has a `not-found`
variant: a user or a workspace that does not exist or was deleted, with a way
back to its list. Each list also has a `none` variant: a fresh
environment whose list holds no record while no search is given, which draws
the empty search field over "No users yet." or "No workspaces yet." and no
Next page. A user row and a user's last-active fact show "Not recorded"
for an account with no last-active date.

The section draws records only. A row that opens a record is one link over its
whole frame. Projects, builds and publications are table rows that open
nothing, so no drawing shows what a customer published. The Overview's daily
history draws eight columns on desktop and the first four on mobile.

The account menu's **Operator** item is drawn in
[Viewer inventory](./product-mockups-viewer.md#viewer), and it leads to
`product/operator/overview`.
