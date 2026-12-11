# Operator Section: Pages

Status: The app does not draw the overview's tiles and charts, the list tables or the record headers yet. [Operator visual design screens](../../../plans/operator-section.md#milestone-6g-operator-visual-design-screens) draws them. The history rows do not carry `storedBytes` yet. [Stored bytes in the operator history](../../../plans/operator-section.md#milestone-6f-stored-bytes-in-the-operator-history) adds it.

This page is part of [Operator section](./operator-section.md). It says what
each page of the section shows. The section's
[counts](./operator-section.md#counts) and its
[daily history](./operator-section.md#daily-history) are defined there. The
compositions are in [Folio dashboard](./folio-dashboard.md).

The section shows records and counts, never what a customer published. It
shows no publication file, screen, build output or log, and no credential. A
project is a row that opens nothing, so the section never opens a catalogue.
Revenue stays in Stripe: the overview links the Stripe Dashboard, and a
workspace with a Stripe customer links that customer there.

## Overview

The overview's title has a muted line that names the newest stored day, such
as "Last daily count 14 Sep 2026". Before the first stored day, the line is
absent.

Four [metric tiles](./folio-dashboard.md#compositions) lead the page. Each
shows its total when the overview is read, a change, a second line, and a
sparkline of the stored days:

| Tile                | Change over | Second line                         |
| ------------------- | ----------- | ----------------------------------- |
| Users               | 7 days      | Sign-ups in the last 30 days        |
| 30-day active users | 30 days     | Accounts active in the last 90 days |
| Workspaces          | 30 days     | Workspaces on Free and on Team      |
| Storage             | 30 days     | Publications and projects           |

A tile's change compares the newest stored day with the stored day 7 or 30
days before it. When that earlier day is missing, the tile shows no change.
Decision: no change rather than an estimate from another day, because an
estimate could mislead. The sparkline draws the series of every stored day. The
Storage tile reads the stored bytes of each day. Before the first stored day,
each tile shows its total and its second line, with no change and no
sparkline.

Two trend charts follow, side by side on a wide page, over the stored days:
**Sign-ups per day** as one column for each day, and **30-day active users**
as a line. Each card names its span, "Last 90 days", and shows the newest
stored day's value at its head. Before the first stored day, each card says
**No daily counts yet.**

The **Builds** card shows the builds that ended in the last 30 days as ranked
bars, one for each result, largest first, each with its count and its share.
Published takes the accent and every other result the neutral ink. The card's
head shows the success rate: published builds divided by published, failed
and timed-out builds, as a percentage with one decimal. Cancelled and
superseded builds stopped before a result, so they do not count in the rate.
With no build in the last 30 days, the card says **No builds in the last 30
days.** and shows no rate. Decision: ranked bars, not one stacked bar, because
a stacked bar needs five new chart colours and ranked bars read as well.

The **Billing** card shows the subscriptions, the editor seats, the
collaborator seats and a **Revenue** row that links the Stripe Dashboard. It
does not repeat the stored bytes, because the Storage tile holds them.

The **Daily history** card ends the page with the exact counts of the 14
newest stored days, newest first, in the columns that
[Daily history](./operator-section.md#daily-history) defines. A phone shows
the day and the three daily counts. The charts draw all of the stored days
that the overview reads. Decision: 14 rows, because the table is for exact
recent numbers and the charts already show the longer trend.

On a phone, the overview first lists Users and Workspaces, because the page
has no rail.

Decision: the overview uses small inline charts with no chart library. The
rule of tables and no charts was replaced, because the charts show trends that
a table of numbers hides, and they need no new dependency.

## Lists

**Users** and **Workspaces** are [list tables](./folio-dashboard.md#compositions)
under a search field with a leading search glyph. Each row opens its record.
They follow the [list pages](./folio-chrome.md#compositions) rule.

- **Users**: User, with the initials avatar, the email in semibold and the
  GitHub login beneath it when the account has one; Workspaces, the number of
  workspaces; Joined, the creation date; and Last active.
- **Workspaces**: Workspace, with the workspace mark, the name in semibold
  and the slug beneath it in mono; Plan, as a badge; Members; Projects; and
  Created, the creation date.

Last active is a relative day from the stored UTC
[last-active date](./operator-section.md#last-active-date): "Today",
"Yesterday" or "N days ago" up to 30 days, then the date, such as "14 Aug".
The exact date is its tooltip. An account with no last-active date shows "Not
recorded".

A list with no record and no search says "No users yet." or "No workspaces
yet." under the empty field and shows no **Next page**. A search that matches
nothing keeps the search text and offers **Clear search**.

## Records

A record page opens with a [detail header](./folio-dashboard.md#compositions)
and a [stat strip](./folio-dashboard.md#compositions) of key facts. Its
sections are cards.

- **User**: the header shows the initials avatar, the email as the page's
  heading and the GitHub login beneath it. The strip shows Joined, Last
  active, Active sessions, Workspaces and Project grants. The cards list the
  workspaces with the account's role in each and the project grants with
  their roles. Each row opens that workspace.
- **Workspace**: the header shows the workspace mark, the name as the page's
  heading, the slug beneath it in mono, a plan badge and, on a paid plan, the
  subscription state as a badge and a link to the customer in the Stripe
  Dashboard. The strip shows Members, Projects, Created and, on a paid plan,
  Editor seats and Collaborator seats. The cards list the members with their
  roles, each opening that user; the GitHub accounts; the projects with their
  repository and the time of their last publication; and the 10 newest
  builds and the 10 newest publications, each with its reference, commit,
  result badge and time.

On a wide page, the header names the list that it came from as a link back to
it. A phone's bar already goes back to the list, so a phone shows no such
link. An unknown or deleted user or workspace shows a not-found state with a
way back to its list.
