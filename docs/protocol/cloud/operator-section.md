# Operator Section

Status: The operator actions are not defined yet. [Operator actions](../../../plans/operator-section.md#milestone-7-operator-actions) defines them. The app still opens the section in the settings dialog frame, not as a full page. [Full-page operator screens](../../../plans/operator-section.md#milestone-6c-full-page-operator-screens) moves it to the full page.

The operator section lets the people who run Mokly Cloud read the users, the
workspaces and the usage of every tenant in one place. The app shows it at
`/admin`, and operations under `/v1/operator/` serve it. The section reads
records. It never shows the content of a publication, and it adds no product
analytics.

Decision: the section is part of the existing app, served by operator
operations of the API. A read-only database login with saved queries was
rejected, because it gives no view and drifts from the schema. Operator
commands with a monitoring dashboard were rejected, because they give no
browser view. A self-hosted analytics tool and a separate console behind an
identity-aware proxy were rejected, because each adds a service or a second
interface to build, patch and check outside the gate.

Decision: code, docs and copy say "operator", because "admin" is already a
workspace role. The route is `/admin`, because `admin` is already a reserved
workspace slug, and a new reserved word needs a collision-audit migration, as
[Platform model](./platform-model.md#slugs) requires.

## Operators

`MKC_OPERATOR_EMAILS` is a comma-separated list of the operator emails of one
environment. The API reads it at startup. Each entry is validated and normalized like any account
email, as [Platform model](./platform-model.md#entities) defines. A malformed
entry fails startup with a typed configuration error that names the key and
never a value. An absent or empty setting means that the environment has no
operator. A change to the list takes effect when the API restarts. Stable
environments receive the list through their secrets, not through a chart value
in this public repository, so that operator emails stay out of the repository.

An account is an operator when its normalized email is on the list. Every
account email is verified when the account is created, so an operator signs in
with that verified address, by an email link or by GitHub. The one exception
is the [preview account](./preview-sign-in.md#account-and-capability), which a
PR preview names on purpose, as [Previews](#previews) says.

Operator is not a workspace role or a project role. It gives no membership,
no seat, no project grant and no access to a catalogue. An operator's own
workspaces and projects follow the [roles](./platform-model.md#roles) of the
platform. Decision: the environment setting defines the operators, not a
database role, because an operator with a stolen session could then make more
operators.

## Operations

Every operator operation is under `/v1/operator/`. Each operation checks on
the server that the caller's session belongs to an operator. Every other
caller receives 404 `not-found`: a signed-out caller, a caller whose session
is unknown, revoked or expired, and every account that is not an operator.
The transport checks of a request still come first for every caller: a wrong
method gets 400 `method-not-allowed`, a body over its limit gets 413
`payload-too-large`, and a body without the JSON content type gets 400
`validation-failed`.
Decision: `not-found` hides the operations, as inaccessible reads already do.
`unauthenticated` and `permission-denied` were rejected, because each tells
the caller that the operation exists.

The operations are reads, and none changes a record:

- The overview: the [totals](#counts) and the [daily history](#daily-history).
- The user list, with a search by email, and one user by ID.
- The workspace list, with a search by slug or name, and one workspace by ID.

A search matches a case-insensitive substring of the email, or of the
workspace slug or name. An empty or blank search means no search, any other
search is used as given at any length, and a cursor is valid only with the
list and the search that gave it. A list returns `items` and a nullable
`nextCursor`, as [REST transport](./rest-transport.md) defines, newest first
by creation. An unknown or deleted user or workspace ID returns `not-found`.
Every operator response sends `Cache-Control: no-store`.

`GET /v1/session` carries `operator`: `true` when the session's account is an
operator and `false` otherwise. The flag only lets the app show the
**Operator** item. It grants nothing, because each operator operation makes
its own check.

Each operator read writes one structured log line with the operator's user
ID, the operation, the target IDs and the time. The line carries no email
address and no search text. A read stores no record in the database.

## What The Section Shows

The section shows records and counts, never what a customer published. It
shows no publication file, screen, build output or log, and no credential. A
project is a row that opens nothing, so the section never opens a catalogue.
Revenue stays in Stripe: the overview links the Stripe Dashboard, and a
workspace with a Stripe customer links that customer there.

- **Users**: each row shows the email, the GitHub login when the account has
  one, the number of workspaces, the creation date and the
  [last-active date](#last-active-date).
- **User**: the email, the GitHub login, the creation date, the last-active
  date, the number of active sessions, the workspaces with the account's role
  in each, and the project grants with their roles. Each workspace row opens
  that workspace.
- **Workspaces**: each row shows the name, the slug, the number of members,
  the number of projects, the creation date and the plan.
- **Workspace**: the slug, the plan, the creation date and, for a workspace
  with a subscription, its state and its editor and collaborator seats; the
  members with their roles, each opening that user; the GitHub accounts; the
  projects with their repository and the time of their last publication; and
  the 10 newest builds and the 10 newest publications, each with its
  reference, commit, result and time.

An account with no last-active date shows "Not recorded". An unknown or
deleted user or workspace shows a not-found state with a way back to its list.

## Counts

The overview counts its totals when it is read. Each window of 7, 30 or 90
days ends at the time of the read.

- **People**: users, sign-ups in the last 7 and 30 days, and accounts active
  in the last 30 and 90 days by their last-active date.
- **Workspaces**: workspaces on each plan, projects and publications.
- **Builds, 30 days**: builds that ended in the last 30 days, by their
  terminal state: published, failed, timed out, cancelled and superseded.
- **Billing and storage**: subscriptions, editor seats, collaborator seats and
  stored bytes.

Decision: Mokly counts its own service records and stores no events. Event
tracking in the app was rejected, because it breaks the published promise of
no product analytics. Current counts with no history were rejected, because
they show no growth.

## Daily History

Once a day, a scheduled maintenance command stores one row of counts for the
UTC day that ended, in each stable environment. A second run on the same day
replaces the row that the first run stored. A day with no run stays missing,
and the history shows only the stored days. The row holds counts only:
no user ID, no email and no other personal data. It holds users, sign-ups,
builds, 30-day and 90-day active users, workspaces on each plan, projects,
publications, stored bytes, subscriptions and seats.

The history shows the 90 newest stored rows, newest first, as a table with
the columns
day, users, sign-ups, builds, 30-day active, workspaces, projects and
publications. A phone shows the first four. Sign-ups and builds count that
day, and builds count the builds that ended that day. Every other column is
the total at the end of that day. Before the first row, the history says
**No daily counts yet.**

## Last-Active Date

Each account has a last-active date with day precision, in UTC. The API sets
it to the current day when a session of the account records activity, which
[Sessions](./auth-sessions.md#sessions) limits to once in five minutes. The
date stays while the account exists, and it goes with the account. Only the
operator section shows it. The [Privacy Policy](./site-legal.md) states it and
its retention.

## Screens

Each screen of the section has a path address:

| Address                          | Screen                     |
| -------------------------------- | -------------------------- |
| `/admin`                         | Overview                   |
| `/admin/users`                   | Users                      |
| `/admin/users/:userId`           | One user, by its UUID      |
| `/admin/workspaces`              | Workspaces                 |
| `/admin/workspaces/:workspaceId` | One workspace, by its UUID |

Decision: path addresses, because a path can be shared and reloaded. A query
form over any page was rejected, because it adds a second address for each
screen.

The section is a [full page](./folio-chrome.md#compositions) outside the
viewer, the third beside account entry and onboarding, as the
[navigation shell](./product-navigation.md#navigation-shell) defines. On
desktop, its bar holds the wordmark, **Operator** and **Back to Mokly**, its
rail lists Overview, Users and Workspaces, and its content takes the window
width up to the product content width. On a phone, the Overview also lists
Users and Workspaces, its bar goes back to Mokly, and every other screen's bar
goes back one step. **Back to Mokly** opens `/dashboard`, which resolves as for
any signed-in reader. Decision: a full page, because the settings dialog frame
was rejected: a dialog limits the width of the operator tables.

A signed-out reader of an `/admin` address signs in and returns to it, as on
the other app routes. A signed-in reader who is not an operator sees the app's
[not-found screen](./product-navigation.md#resolution-and-fallbacks), so the
section does not reveal that it exists.

The section uses the [Folio](./folio-chrome.md) compositions with tables and
no charts. Decision: tables, because the shared controls have a table and no
chart. A list row that opens a record is one link over its whole frame. Records
that open nothing, such as projects, builds and publications, are table rows.
Lists follow the [list pages](./folio-chrome.md#compositions) rule.

The account menu shows the **Operator** item, which opens `/admin`, only when
the session read's `operator` is `true`, as [Account menu](./viewer-chrome-account.md#account-menu)
defines. The desktop and mobile apps show the section through the same web
export, and the operator check of the API is the boundary on each.

## Previews

In a PR preview, `MKC_OPERATOR_EMAILS` names the shared preview account, so
that a reviewer can open the section on the
[seeded data](./preview-seed.md). Previews run no daily counts command, so
their history stays empty.

## Operator Actions

Operator actions are not defined yet: an operator can read records and cannot
change them.

Related: [REST API](./rest-api.md), [Platform model](./platform-model.md),
[Product mockups](./product-mockups-operator.md).
