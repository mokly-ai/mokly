# Operator Section

Status: Active. On branch `calummoore/mokly-admin-section-b4a0`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says.

The people who run Mokly Cloud cannot see the users, the workspaces, or the usage of every tenant in one place. Each workspace and project role applies inside one workspace or project only, so no account reads across tenants. Operators use command-line jobs and SQL runbooks today, and no person has a standing database login.

This change adds an operator section to the Mokly Cloud app at `/admin`. New `/v1/operator/...` operations of the API serve it. A configured list of verified account emails defines the operators. The section lists and shows users and workspaces, shows usage counts with daily history, and lets operators take the actions that items 4 to 7 choose. The change does not show the content of customer publications, and it adds no product analytics.

Contract owners:

- A new operator section protocol doc, `docs/protocol/cloud/operator-section.md`, written in Milestone 2.
- [Product navigation](../docs/protocol/cloud/product-navigation.md), [platform model](../docs/protocol/cloud/platform-model.md), [authentication and sessions](../docs/protocol/cloud/auth-sessions.md), [REST API](../docs/protocol/cloud/rest-api.md) and [site legal](../docs/protocol/cloud/site-legal.md).
- The [privacy policy](../apps/site/src/content/legal/privacy.md).
- The [API README](../crates/mkc-api/README.md), the [store README](../crates/mkc-store-pg/README.md), the [config README](../crates/mkc-config/README.md), the [app README](../packages/app/README.md), the [mockups README](../docs/mockups/README.md) and the [cloud architecture](../docs/architecture/cloud.md).

## Decisions

The brainstorm of 2026-12-08 is in `.context/admin-section/brainstorm.md`.

- **Decision 1: Where the operator view lives.** On 2026-12-09 the user chose D: an operator section in the existing app, backed by operator operations in the API. The user added that operators can act, not only read. Left out: A, a read-only database login and saved queries, which gives no view and drifts from the schema. B, operator commands and a Cloud Monitoring dashboard, which has no browser view. C, self-hosted Metabase behind IAP, which adds a service to patch and keeps its SQL outside the gate. E, a separate console behind IAP, which isolates best but needs the most new infrastructure and a second UI stack. Option D changes the navigation rule that only account entry and onboarding are full pages outside the viewer.
- **Decision 2: Which counts, and new stored data.** On 2026-12-09 the user answered "B/C". This plan reads the answer as C, because C holds all of B: a daily job stores aggregate counts in a new table, and each user gets a stored last-active date for 30-day and 90-day active users. Left out: A, current counts only, which gives no growth trend. Event tracking in the app, which breaks the published promise of no product analytics.
- **Decision 3: Privacy policy.** On 2026-12-09 the user chose B: the policy says that authorised operators can view account, workspace, and project records to run and support Mokly, and that Mokly counts service records for internal statistics. The legal contract changes to match. With decision 2, the policy also states the last-active date and its retention. Left out: A, change nothing.
- **Decision 4: Which actions operators take.** On 2026-12-09 the plan asked one item with nested options, from sign-out up to a complimentary plan. The options check of 2026-12-09, in `.context/operator-section/options-check.md`, found that the item mixed separate questions and that its effort grades were low. Items 4 to 7 below replace it. Two of its questions became design calls: a new owner for an ownerless workspace, and a free Team plan. Each item is open.
- **Decision 5: The section is a full-screen page.** On 2026-12-10 the user said that the operator section is a full-screen view. This replaces the design call of 2026-12-09 that opened it in the frame of the settings dialog. The rule of product navigation that only account entry and onboarding are full pages outside the viewer changes: the operator section is the third. Left out: the settings dialog frame, which the user replaced, because a dialog limits the width of the operator tables.
- **Decision 6: The section gets a stronger visual design.** On 2026-12-11 the user asked for a better-looking operator section and left the design to the agent. The design calls of 2026-12-11 below follow from it.

### 4. Operators cannot act on accounts

- **Severity:** High. **Effort:** Large.
- **Source:** Design.
- **Category:** security.
- **Location:** None.
- **Background:** A session ends only on sign-out, expiry, or rotation, and the store deletes one session by its credential only. Nobody can end the other sessions of an account. Accounts have no suspended state. No API operation deletes an account, though an unused store query does. The Security page asks users to report a suspected compromise, and the Terms let Mokly restrict or suspend access.
- **Problem:** An operator cannot stop a compromised or abusive account. A suspension must refuse a new session in four places: email links, GitHub sign-in, desktop grants, and preview sign-in.
- **Impact if no action:** Operators answer a compromise report with SQL, or not at all.
- **Root question:** What can an operator do to a customer's account?
- **Options:**
  - **A.** Sign the user out everywhere: end all sessions and desktop grants. Effort: Medium.
  - **B.** A, plus suspend and restore the user. A suspended user cannot sign in, and each sign-in page shows a refusal. Effort: Large.
  - **C.** B, plus delete the account. It needs a rule for a workspace whose only owner is the deleted user. Effort: Large.
- **Left out:** No account action, because the user said that operators can act.
- **Wider fix:** None. This is a design question.
- **Previous examples:** None found.
- **Related:** Item 5: its safeguard applies to each action here.
- **Recommendation:** B. It stops a compromised or abusive account and stays reversible.
- **Action:** ask the user, because each option sets a different power over every account, and no option is clearly best.

### 5. Operator writes need a safeguard

- **Severity:** High. **Effort:** Medium.
- **Source:** Design.
- **Category:** security.
- **Location:** None.
- **Background:** A session lasts up to 30 days. Each operator write can change any tenant. A session keeps the 30-day deadline of its first sign-in, so the sign-in time is known without a migration.
- **Problem:** A stolen or unattended operator session can act on every tenant until it expires.
- **Impact if no action:** One stolen browser session gives every operator action.
- **Root question:** What must an operator prove before a write?
- **Options:**
  - **A.** A typed confirmation of the target's email or slug only. Effort: Small.
  - **B.** A, plus a sign-in within the last 15 minutes for each operator write. Otherwise the app sends the operator through sign-in and back. Effort: Medium.
  - **C.** A, plus a recent sign-in only for an irreversible write, such as a deletion. Effort: Medium.
- **Left out:** A second operator's approval, because it fails when only one operator is available. A delay before a deletion, because the content keeps serving during the delay.
- **Wider fix:** B. One check covers every operator write, the later ones included.
- **Previous examples:** None found.
- **Related:** Items 4, 6, and 7: this safeguard applies to each of their actions.
- **Recommendation:** B. One rule for every write is simpler to test and protects every tenant.
- **Action:** ask the user, because B adds a new refusal to operator writes, and the user decides each new rejection.

### 6. Operators cannot remove a workspace

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** security.
- **Location:** `apps/site/src/content/legal/terms.md:198`.
- **Background:** The Terms tell owners to email hello@mokly.ai to delete a workspace. The API has an owner deletion operation. It cancels a live Stripe subscription and detaches GitHub installations. The app has no control for it.
- **Problem:** An operator answers a deletion email with SQL. An operator cannot stop a workspace that publishes abusive content.
- **Impact if no action:** Deletion requests stay manual, and abusive catalogues keep serving.
- **Root question:** How does an operator remove a workspace or stop what it serves?
- **Options:**
  - **A.** Operator deletion through the owner deletion operation, with the operator as the actor. It is irreversible. Effort: Medium.
  - **B.** Restrict and restore a workspace. Its publications stop serving, uploads and builds are refused, and members see why. Effort: Large.
  - **C.** A and B. Effort: Large.
- **Left out:** Self-service deletion in Workspace settings. It does not help an owner who cannot sign in, and it does not stop abuse. It can be its own change.
- **Wider fix:** None. This is a design question.
- **Previous examples:** The owner deletion operation in `crates/mkc-api/src/platform/workspaces.rs`.
- **Related:** Item 5: its safeguard applies.
- **Recommendation:** A. It serves the deletion route that the Terms promise, and it reuses the tested Stripe and GitHub steps.
- **Action:** ask the user, because A is fast but irreversible, B keeps evidence but costs more, and no option is clearly best.

### 7. Failed deliveries need the command line

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** process.
- **Location:** `crates/mkc-api/src/cli.rs:50`.
- **Background:** GitHub check deliveries and Stripe event deliveries stop after too many failures. Commands in the API image count them and requeue them. A runbook lists them with `psql`.
- **Problem:** An operator cannot see or retry a failed delivery from the section.
- **Impact if no action:** A failed check or billing event waits until an operator runs a command in the cluster.
- **Root question:** How does an operator see and retry failed deliveries?
- **Options:**
  - **A.** Keep the commands. Effort: Small.
  - **B.** List the failed check and billing deliveries in the section, each with a requeue action that reuses the commands' services. Effort: Medium.
- **Left out:** Re-running a failed build, because a member's own build request does it better.
- **Wider fix:** None. This is a design question.
- **Previous examples:** `crates/mkc-api/src/cli_recovery.rs` and `docs/ops/check-recovery.md`.
- **Related:** Item 5: its safeguard applies to B.
- **Recommendation:** B. It changes no customer record, so its risk is low, and it removes a cluster step.
- **Action:** ask the user, because B adds a new operator write that no requirement covers.

## Design

Design calls of 2026-12-09, each mine:

- Code, docs, and protocol text say "operator", because "admin" is already a workspace role. The route is `/admin`, because `admin` is already a reserved workspace slug, and a new reserved word needs a collision-audit migration.
- `MKC_OPERATOR_EMAILS` lists the operator emails of each environment, read at startup and normalized like any account email. An operator must sign in with that verified email. A database role was not chosen, because an operator could then make more operators from a stolen session.
- Every operator operation checks the operator list on the server and answers `not-found` to every other caller, as inaccessible reads already do.
- The session read gains an `operator` flag. The account menu shows an **Operator** item only when it is true.
- Each operator write stores one row in a new `operator_actions` table: the operator user ID, the action, the target IDs, and the time. Operator reads write one log line with the same fields and no emails. A write is a new control over a customer, so it gets a durable record, and a read does not.
- A destructive action asks the operator to type the target's email or slug, as workspace deletion asks for the name. No second sign-in step in the first version. Item 5 reopened this second sign-in question on 2026-12-09, so it waits for the user.
- The section uses Folio, the design system of the account and settings screens, with tables and no charts, because `@firna/ui` has tables but no chart control.
- Billing details show the plan, the subscription state, and the seats, and link to the Stripe Dashboard for revenue.
- The last-active date has day precision. It is updated when a session records activity, which happens at most once in five minutes. It stays while the account exists.
- The daily counts job runs as a scheduled maintenance command in each stable environment, like publication cleanup. Its table holds counts only and no personal data.
- Each operator write calls the customer operation where one exists, with the operator as the actor, so that the Stripe, GitHub, and cascade rules cannot drift. Added 2026-12-09 from the options check.
- An operator action cannot target an operator account, so that a stolen operator session cannot lock out the other operators. Added 2026-12-09 from the options check.
- An `operator_actions` row keeps its target IDs without a cascading foreign key, so that the record outlives a deleted user or workspace. Added 2026-12-09 from the options check.
- Not in the first version: promoting a member to owner of a workspace whose only owner is gone, and a free Team plan. Operators use SQL for the first and Stripe coupons for the second. Both cases are rare, and both new powers add risk. Added 2026-12-09 from the options check.
- In a PR preview, the operator list names the shared preview account, so that reviewers can test the section on seeded data.
- The desktop and mobile apps get the section through the same web export. The API check is the boundary.

Design calls of 2026-12-09 from the mockups, each mine:

- On desktop, `/admin` opens the operator section in the frame of the settings dialog, with its own Overview, Users, and Workspaces rail, over the current page. On a phone it uses the full-screen settings layer. An operator with no open project sees it over the blank stage, as settings do. Folio has no full-page layout, and the dialog keeps the rule that only account entry and onboarding are full pages. So decision 1 needs no change to that rule. Close returns to the page under the dialog.
- Lists that open a record use whole-row links. Records that open nothing, such as projects, builds, and publications, are tables. Projects do not open, so the section never shows customer publications.
- Lists use cursor pages, newest first, with **Next page** only. The browser's back step returns to the earlier page. Folio's inline control row holds the button.
- "Builds by result" counts the last 30 days.
- The daily-history table shows day, users, sign-ups, builds, 30-day active users, workspaces, projects, and publications on desktop, and four of them on a phone. Sign-ups and builds are counts for that day. The other columns are totals at the end of that day. The stored row also keeps plans, storage, subscriptions, and seats for later use.
- An account with no last-active date, such as an account from before the new column, shows "Not recorded".
- The workspace detail's Stripe row links to the customer in the Stripe Dashboard, so the operator read model carries the Stripe customer ID.
- An unknown or deleted user or workspace shows a not-found state with a way back to its list.
- Full page, from the mockups of 2026-12-10, each my call: the shared `FullPage` composition has a 48px bar with the wordmark, **Operator**, and **Back to Mokly**, a 212px rail, and content up to 1120px wide, left-aligned, so that long tables stay readable on a wide window. The current rail item takes the signal-soft fill of the settings rail, so both rails look the same. The phone bar holds the back link and the wordmark, and the page title names the page, as the settings layer does. **Back to Mokly** opens `/dashboard`, which resolves as for any signed-in reader: the last opened project, or onboarding. The Mac window drag lists in `docs/mockups/styles/product/shared.css` and `packages/app/src/layout/drag-covers.ts` both gain `.fo-page-bar` in Milestone 6C.
- Visual design, 2026-12-11, each my call under decision 6. It replaces the call "tables and no charts" of 2026-12-09, because small inline charts need no chart library and show trends that a table of numbers hides.
  - The overview leads with a row of four metric tiles: users, 30-day active users, workspaces, and storage. Each tile shows the value large in tabular figures, a change over 7 or 30 days from the stored history, and a sparkline of the 90 stored days.
  - Below the tiles, two trend charts from the stored history: sign-ups per day as bars, and 30-day active users as a line. Then builds of the last 30 days as one stacked bar by result with a labelled legend and the success rate, and a billing card with subscriptions, seats, storage, and the Stripe link. The daily history table stays last, for exact numbers.
  - Charts are hand-drawn SVG in a small shared component, with no new dependency. They follow the `dataviz` skill: one accent series, muted gridlines, labels and values reachable without colour, and a text alternative.
  - Lists are dense tables with a header row: an initials avatar, the email or the workspace name in semibold, muted secondary text, plan badges, right-aligned tabular numbers, and relative last-active times with the exact date in the title. The search field has a leading glyph.
  - A detail page opens with a header: a large avatar or workspace mark, the name, its secondary line, and badges for the plan and the subscription state. A strip of key facts follows. Sections are cards with headers.
  - The shell keeps the full page of decision 5. The rail gains a section label and the signed-in operator at its foot. The content is centred at up to 1200px, with more space between sections.
- From the redesign mockups, 2026-12-11, each my call:
  - Builds of the last 30 days are ranked bars, one per result, largest first, with Published in the accent and the rest in neutral ink, each with its count and share. A stacked bar was dropped, because it needs five new chart colours, and ranked bars read as well. The success rate is published builds divided by published, failed, and timed-out builds.
  - Tile values use the sans figures, and tables and axes use tabular figures, as the `dataviz` skill says.
  - Storage is a tile, not a row of the billing card. The overview has no stat strip, because each tile's second line holds its related total.
  - The daily history table shows the 14 newest stored days. The charts show all 90.
  - The storage tile's trend needs the stored bytes of each day, so each history row of the API gains `storedBytes`. The daily table already stores it.
  - The rail keeps its "Operator" label.
  - A tile's change compares the newest stored day with the stored day 7 or 30 days before it. When that earlier day is missing, the tile shows no change, because an estimate from another day could mislead.
  - A relative last-active time reads "Today", "Yesterday", or "N days ago" up to 30 days, then the date, such as "14 Aug", from the stored UTC day.
  - The 1200px content width is the design token `layout.contentWide`, which Milestone 6G adds to `packages/tokens`.
- Replaced on 2026-12-10 by decision 5: the section is a full-screen page on desktop, not the settings dialog frame. The link back to Mokly opens `/dashboard`, as Close did.

Design calls of 2026-12-09 from the documentation milestone, each mine:

- The users list keeps its "No users yet." state as a guard, though the operator's own account always fills the list. Added 2026-12-09 from the mockups.
- The overview history holds the 90 newest stored days, stated in the protocol doc like the 10 newest builds. It keeps the response small. Added 2026-12-09 from Milestone 5.

- A request with the wrong method on an operator path keeps the API's usual 400 `method-not-allowed`. The paths are already public in the OpenAPI document of this public repository, so `not-found` there would hide nothing. Added 2026-12-09 from Milestone 3.
  - The orchestrator's call of 2026-12-09, from item 2 of the Milestone 4 report: the router's body checks also stay before the operator check, for the same reason. A body over its limit gets 413 `payload-too-large`, and a body without the JSON content type gets 400 `validation-failed`. The operator section protocol doc states this order.

- The addresses are paths: `/admin`, `/admin/users`, `/admin/users/:userId`, `/admin/workspaces`, and `/admin/workspaces/:workspaceId`. On desktop the dialog sits over the blank stage, and Close opens `/dashboard`. This replaces the call "over the current page" above, because a path address can be shared and reloaded, and a query form over any page would add a second address for each screen.
- A signed-out reader of an `/admin` address signs in and returns to it, as on other app routes. A signed-in reader who is not an operator sees the app's not-found page, so the section does not reveal that it exists.
- Search matches a case-insensitive substring of the email, or of the workspace slug or name.
- The 7, 30, and 90-day windows end at the time of the read. Each daily row is for one UTC day. A second run on the same day replaces that day's row. A missed day stays missing, and the history shows only the stored days.
- `MKC_OPERATOR_EMAILS` is a comma-separated list. Stable environments receive it through their secrets, not a chart value in this public repository, so operator emails stay out of the repository. The shared preview account is already public in the preview configuration.
- Operator responses send `Cache-Control: no-store`.
- The workspace detail lists the 10 newest builds and the 10 newest publications.
- The docs agent's added requirements stand: a malformed `MKC_OPERATOR_EMAILS` stops startup with an error that names the key, an absent or empty value means no operator, and a change takes effect on restart. An unknown, revoked, or expired session also gets `not-found`. The read log line holds no search text. Only the operator section shows the last-active date. The overview totals are counted when read. The builds history column counts builds that ended that day. PR previews run no daily counts. The last list page shows no **Next page**, and lists show no page number, previous page, or total.

Design calls of 2026-12-09 from Milestone 3, each by its implementor:

- The stable API mounts the `operator-emails` secret only when the chart value `operators.enabled` is true, and it is false by default. A CSI mount of a secret with no version stops the API pod, and the Foundation run of the merge creates the secret ID, so an always-on mount would stop the main-preview deploy of the merge. The flag goes in the reviewed environment file under `infra/helm/mokly-cloud/environments/`, beside `desktopClient`, and it holds no email.
- A list that is empty after a trim names no operator. Inside a non-empty list, an empty entry is malformed, like an entry that is not an email, as the other comma-separated settings of `mkc-config` already treat an empty entry.
- The operator check answers an authentication failure other than an unknown, revoked or expired session with 500 `internal`, so that an outage does not look like `not-found`.

Design calls of 2026-12-09 from Milestone 4, each by its implementor:

- The operator lists take `search`, `cursor` and `limit`, each once, and nothing else. A search has 1 to 254 characters, the length of the longest account email, and no control character, so an empty `search` is refused like an empty viewer `branch`. A cursor is valid only for its list and its search, as the viewer cursors bind their filters. The two detail reads take no query key, because unknown parameters return 400.
- The orchestrator's call of 2026-12-09, from item 1 of the Milestone 4 report, replaces the search limits of the call above: the operator lists accept a search of any length and content, and an empty or blank `search` means no search. The cursor stays bound to its own list and search, like the viewer cursors, and `%`, `_` and `\` stay literal. The always-on rules prefer graceful handling and forbid a new rejection without the user. A search that holds a NUL character matches no row, because no stored text holds one, so it returns an empty page and not an error. The operator section protocol doc states the search rule.
- The router's transport checks still run before the operator check, as the wrong method does: an oversized body gets 413 `payload-too-large`, and a body that is not JSON gets 400 `validation-failed`. The paths are already public in the OpenAPI document, so `not-found` there would hide nothing.
- An admitted read writes its log line after its input parses and before the store read, so a read of an unknown ID also leaves a line with that target ID.
- The members of a workspace detail and the counts of both lists take accepted memberships only, because a pending invitation has no account to open.
- The GitHub accounts of a workspace are its connected installations, active or suspended, each with its state, as the product's own installation list shows them.
- The last publication of a project is its newest ready publication, by admission time.
- The 10 newest publications include every state, an upload attempt included, with a null reference and commit before the envelope is accepted, so that an operator sees a failed or stuck upload.
- The workspace detail carries the editor and collaborator seats in use for every workspace, and the subscription in the billing `Subscription` schema, null without one.
- `lastActiveOn` is a nullable date in both user reads, so the shape stays when Milestone 5 stores the date. Until then it is null.
- No search index: a substring search cannot use a B-tree index, and the tables are small. A trigram index can serve the same `ILIKE` predicates when they grow.
- The operator lists reuse the opaque cursor of the viewer and the build history, with their own scopes, so the API keeps one cursor format.

Design calls of 2026-12-09 from Milestone 5, each by its implementor:

- A trigger on `sessions` records the last-active date. After each insert of a session and each update of `last_seen_at`, it sets `users.last_active_on` to the UTC day of `last_seen_at` when that day is later than the stored one. So every session issue and every five-minute touch records the day, the touch stays one independently atomic statement, and no issue path can leave the date out. The day comes from the API's clock through `last_seen_at`. A separate store call from each issue path in `mkc-auth` and `mkc-api` was not chosen, because six paths could drift and the touch would need a second statement.
- The migration does not fill the date from existing sessions, so an account from before the column shows "Not recorded" until its next session activity, as the design call of the mockups says.
- A count window holds its start and stops before its end. "Totals at a time" count the records created before it: users, workspaces by their current plan, ready publications, and the bytes of the blobs stored before it. Projects store no creation time, so every project counts.
- An account is active in the N days that end at a time when its last-active day is on or after the UTC day of that time minus N days. A day with any part in the window counts, and the daily row has no upper bound, so an account active after midnight but before the run still counts.
- "Publications" counts ready publications. "Subscriptions" counts the subscriptions of the workspaces on Team, because the billing worker derives the plan from the status, so no status list is copied. "Seats" are the Editor and Collaborator quantities that those subscriptions bill, so the seat rule is not copied into SQL.
- The daily command is `mkc-api record-daily-counts`. One clock reading selects the UTC day before the run's date. It counts at READ COMMITTED, so whole-table counts take no serializable read locks from the writes of the day, then stores the row in one transaction as an upsert on the day. The row also keeps `counted_at`, the time of the run.
- The CronJob `daily-counts` runs at 00:07 UTC, from the chart value `maintenance.dailyCountsSchedule`, in production and main preview only, with the database URL only. `rollout.sh` stops it before a database reset, with the other maintenance CronJobs.
- The overview is `GET /v1/operator/overview` and takes no query. The history is part of its response: the newest 90 stored days, newest first, with the eight columns of the screen. Its `workspaces` column is the sum of the plans. A cursor page of the history was not chosen, because the screen draws no **Next page** for it. The plan totals are a list of every plan in catalogue order, so the screen labels each plan without a copy of the catalogue.
- The `down.sql` reversal is a one-time proof, saved under `.context/operator-section/m5/down-proof/`, not a test, because a merged migration is frozen.

Design calls of 2026-12-09 from Milestone 6, each by its implementor:

- The section draws in the settings dialog's own frame and layer frame, which the app now shares between settings and the operator section, so the two cannot drift. Close, Escape and the backdrop open `/dashboard`, a new history entry, as a link does.
- While the session read runs, an `/admin` route draws its own screen's wait, because an operator is the reader who arrives there, as every product route draws its destination's wait. The source of the section is public, so the wait reveals nothing that the not-found answer hides.
- An overview or list read that the API refuses as `not-found` also draws the app's not-found screen, so a reader who stops being an operator after the session read still meets it.
- A record read refused as `validation-failed` draws the record's unavailable state, as `not-found` does. The read takes only the ID, so the refusal can only mean an ID that names no record. No client-side ID check was added, because it would be a new rejection.
- A search replaces the address's `search` 250 ms after the last keystroke and returns to the first page, so a typed word is one read. **Next page** pushes a history entry with the API's cursor. Clear search replaces the address.
- The search field draws its waiting form only on the list's first read. A later read, for a search or a page, keeps the field live and focused and draws the list's placeholder row, because a field that turned read-only while the operator typed would lose the typing.
- A list with no record and no search says "No users yet." or "No workspaces yet." in the muted line the records use. The mockups draw no such state, because the operator's own account is always a user, but a fresh environment has no workspace.
- The lists send no `limit`, so a page holds the API's 50 records.
- The workspace detail shows the seats for a workspace with a subscription only, as the mockups draw them. A suspended GitHub account says "Suspended" on its row's line. A project with no ready publication says "Not published". A publication before its envelope is accepted has empty reference and commit cells. A build's time is its scheduling time, the one time the read carries.
- The Stripe customer link is `https://dashboard.stripe.com/customers/{id}`, the Dashboard's live path.
- An instant reads as a day or a minute in the reader's time zone, and a stored day or a last-active date reads as its UTC calendar day, with English month abbreviations written out, as the billing facts do.
- The browser suite's API names one fixed operator address in `MKC_OPERATOR_EMAILS`. Every other test signs in with a fresh address, so no other reader is an operator.

## Milestone 1: Mockups

Tags: mockup

Depends on: none

Draw the operator section under `product/operator/` in the cloud mockup catalogue, in the desktop and mobile layouts, light and dark. Each screen draws its default, empty, loading, and error states.

Screenshots of each drawn screen, desktop light, desktop dark and mobile, are in `.context/operator-section/mockups/`.

- [x] Overview: current totals and a daily-history table of sign-ups, workspaces by plan, projects, publications, builds by result, storage bytes, subscriptions, seats, and 30-day and 90-day active users.
- [x] Users list with search by email, and user detail: email, GitHub login, creation date, last-active date, sessions count, workspaces with roles, and project grants.
- [x] Workspaces list with search by slug or name, and workspace detail: plan, subscription state, seats, members with roles, projects, GitHub installations, and recent builds and publications.
- [x] The **Operator** item in the account menu, shown only to operators.
- [x] The not-found state of the user detail and the workspace detail, and "Not recorded" for an account with no last-active date.
- [x] The "no records, no search" state of the users list and the workspaces list, which the app build found missing.
- [ ] The controls and confirmation dialogs of the actions that items 4 to 7 choose. Waits for items 4 to 7.
- [x] Run the mockup check that `docs/mockups/README.md` gives. Smoke-test the changed pages.
- [x] Update the design and the TODOs of this plan for each problem that the mockups show.

## Milestone 2: Documentation and protocol

Depends on: 1, except its TODO for the action controls, which waits for items 4 to 7. The actions part of the protocol doc waits for the same items.

- [x] Write `docs/protocol/cloud/operator-section.md`: operator identity, the operations, the `not-found` rule, the audit record, the counts and their history, and the actions. Give it a status line.
- [x] Update `product-navigation.md` with the `/admin` route and the changed full-page rule, `platform-model.md` with the operator role outside the workspace roles, `auth-sessions.md` with the last-active date, and `rest-api.md` with any new reasons.
- [x] Update the privacy policy and `site-legal.md` for decisions 2 and 3. This is external docs work.
- [x] Update `docs/architecture/cloud.md` and the `docs/ops` environment and maintenance runbooks.
- [x] Add the operator family to `docs/protocol/cloud/mockups.md` and `product-mockups.md`, give `mockup-tooling.md` the new stylesheet pattern, and give `folio-chrome.md` the list paging rule.

Docs agent reports and check logs are in `.context/operator-section/` and `.context/op-docs-*.log`.

## Milestone 3: Operator identity

Depends on: 2

- [x] Add `MKC_OPERATOR_EMAILS` to `mkc-config` with typed validation, and set it for previews and local development.
- [x] Add the stable operator-list secret: its ID, its mount into the API only, its inventory row in `docs/ops/secrets.md`, and the `docs/ops/environment.md` table row, as the runbooks now describe.
- [x] Add the operator policy in `mkc-domain` and `mkc-api`, the session read's `operator` flag, and the read log line.
- [x] Regenerate `docs/api/openapi.json` and the app client. Add tests for operators, other users, and signed-out callers.

Check logs, the failing runs of each new test and the 10-run record are in `.context/operator-section/m3/`.

## Milestone 4: Operator reads

Depends on: 3

- [x] Add the operator read model to `mkc-store-interface` and `mkc-store-pg`: user list and search, user detail, workspace list and search, workspace detail with the Stripe customer ID, with cursor pagination.
- [x] Add the operator read operations to `mkc-api`, regenerate the OpenAPI document and the client, and add the tests.
  - Give the dispatcher an `OperatorGate` from `operator_access.rs`. Call `admit` before the input of an operator operation is parsed, call `Operator::log_read` once for each read, and remove the `expect(dead_code)` on the module in `lib.rs`.

The design note, check logs, the deliberate-break runs of each new test and the 10-run record are in `.context/operator-section/m4/` and `.context/operator-section/m4-design.md`.

## Milestone 5: Counts and history

Depends on: 3

- [x] Add a migration with `users.last_active_on` and the daily counts table, with a `down.sql` that reverses it.
- [x] Record the last-active date where sessions record activity.
- [x] Add the daily counts maintenance command, its CronJob in `infra/helm` with golden tests, and the overview operation.

The design note, the `down.sql` proof, check logs, the deliberate-break runs of each new test and the 10-run record are in `.context/operator-section/m5/` and `.context/operator-section/m5-design.md`.

## Milestone 6: Operator section screens

Tags: ui

Depends on: 1, 4, 5

- [x] Add the `/admin` routes, the account menu item, and the overview, users, and workspaces screens in `packages/app`, as the mockups draw them. Put the screens at `packages/app/src/operator/{overview,users,user,workspaces,workspace}.tsx`, the paths that `docs/mockups/src/_tests_/owners/operator.ts` names, or update that file.
- [x] Add the app tests and the browser specs.

The design note, check logs, the deliberate-break runs of each new test, the 10-run record and the smoke screenshots are in `.context/operator-section/m6/`, `.context/operator-section/m6-design.md` and `.context/operator-section/app/`.

## Milestone 6A: Full-page operator mockups

Tags: mockup

Depends on: none

Redraw every operator page as a full-screen page, as decision 5 says. Keep the content, the states, and the copy of each page.

- [x] Draw the full-page operator layout on desktop: a top bar with the wordmark, **Operator**, and a link back to Mokly, a rail with Overview, Users, and Workspaces, and a content area that uses the window width. Give it as a Folio composition, not a layout of one screen.
- [x] Redraw the overview, the users list and detail, and the workspaces list and detail, with every state, in that layout. Keep the phone drawings full-screen, with the back link in the bar.
- [x] Run the mockup check that `docs/mockups/README.md` gives. Smoke-test the changed pages.
- [x] Update the design and the TODOs of this plan for each problem that the mockups show.

Screenshots are in `.context/operator-section/mockups-fullpage/`.

## Milestone 6B: Full-page operator documentation

Depends on: 6A

- [x] Update `product-navigation.md` so that the operator section is the third full page outside the viewer, with the reason, and replace the dialog wording in `operator-section.md`, `folio-chrome.md`, `product-mockups-operator.md`, and every other doc that names the dialog frame.
- [x] Add the full-page composition to `folio-chrome.md`.

## Milestone 6C: Full-page operator screens

Tags: ui

Depends on: 6A

- [x] Add `.fo-page-bar` to the Mac window drag lists in `docs/mockups/styles/product/shared.css` and `packages/app/src/layout/drag-covers.ts`, in one change.
- [x] Move the `/admin` screens in `packages/app` from the settings dialog frame to the full-page layout, as the mockups draw it. Remove the operator use of the shared dialog frame where nothing else needs it.
- [x] Update the app tests and browser specs, and save new screenshots.

Design calls of 2026-12-10 from Milestone 6C, each by its implementor:

- The app's `FullPage` is its own component beside the catalogue's, as the other shared compositions are. The settings dialog's frame goes back to the settings code alone, because nothing else draws in it now, so the settings dialog is unchanged.
- The page chooses its wide or compact form from the app's one breakpoint reading, as every other screen does, and the shared stylesheet lays out each form.
- A new Mac window spec checks that the page bar moves the window, that its links take clicks, and that it keeps clear of the window buttons, as the specs of the other bars do.

Check logs, the deliberate-break runs, the 10-run record and the screenshots are in `.context/operator-section/m6/` (the `c-` files) and `.context/operator-section/app-fullpage/`.

## Milestone 6D: Operator visual design mockups

Tags: mockup

Depends on: none

Redraw the operator section with the visual design of decision 6. Keep the data, the states, and the copy of each page, apart from the new tile, chart, and header labels.

- [x] Add the shared metric tile, sparkline, bar chart, line chart, and stacked bar components, and the list table and detail header compositions.
- [x] Redraw the overview, the users list and detail, and the workspaces list and detail, with every state, desktop and phone, light and dark.
- [x] Run the mockup check that `docs/mockups/README.md` gives. Smoke-test the changed pages.
- [x] Update the design and the TODOs of this plan for each problem that the mockups show.

Screenshots are in `.context/operator-section/mockups-v3/`.

## Milestone 6E: Operator visual design documentation

Depends on: 6D

- [x] Replace the "tables and no charts" rule in `operator-section.md` with the overview's tiles, trends, build results, success rate, and the 14-day history table, and state `storedBytes` in the history. Add the tile, card, list table, detail header, rail foot, and chart rules to `folio-chrome.md` or a split page. Add the `icon` prop of the design input to the shared-controls doc.

## Milestone 6F: Stored bytes in the operator history

Depends on: none

- [x] Add `storedBytes` to each row of the operator overview history, from the stored daily counts. Regenerate the OpenAPI document and the app client, and update the tests.

Check logs and the deliberate-break runs are in `.context/operator-section/m6f/`.

## Milestone 6G: Operator visual design screens

Tags: ui

Depends on: 6D, 6F

- [x] Add the `layout.contentWide` token of 1200px to `packages/tokens`, and use it in the catalogue and the app.
- [x] Build the new components and screens in `packages/app`, as the mockups draw them, with their tests and screenshots.

Design calls of 2026-12-11 from Milestone 6G, each by its implementor:

- The app's dashboard and chart parts are its own components beside the catalogue's, under `components/dashboard` and `components/charts`, with the catalogue's classes and stylesheets, as `FullPage` is. The token package emits `contentWide` at run time, so no generated token file changes.
- The charts keep the drawn static form: each time chart is one image named by its summary, and each column carries its day and count as title text. A focusable readout was left out, because 90 columns would need a roving keyboard model that the drawing does not show.
- The active users chart's summary says "rising to", "falling to" or "holding at" by the newest day against the first.
- The builds card's count line says "1 build" for one, where the drawing writes "builds" for any count.
- Every build, publication and subscription state is a badge with a dot, also the publication states that the drawing writes as a plain word. Each badge's tone comes from one table in `states.ts`.
- A project with no ready publication says "Not published" in its last-publication cell.
- The rail's foot stays empty until the session read answers, because a placeholder there would draw a part that the loaded page has elsewhere.
- The relative last-active day reads today's UTC day from the reader's clock. A day after it, which only a clock behind the API's gives, reads "Today".
- The app's `RecordTable` loses the alignment, muted and mono columns that Milestone 6 added, because nothing uses them now.

Check logs, the deliberate-break runs, the 10-run record and the screenshots are in `.context/operator-section/m6/` (the `g-` files) and `.context/operator-section/app-v3/`.

## Milestone 6H: Compact empty cards

Tags: mockup

Depends on: 6G

A card with no records draws about 200px of space around one line of text, which looks hollow on a record page. My call of 2026-12-11: an empty card draws its one line directly under its header, at the padding of a card row.

- [x] Draw the empty state of every operator card compactly in the shared dashboard stylesheet, which the app also links, and check the app's screens against it.
- [x] Run the mockup check that `docs/mockups/README.md` gives. Smoke-test the changed pages.

## Milestone 7: Operator actions

Depends on: 3, and the answers to items 4 to 7

- [ ] Add the `operator_actions` migration and the actions that items 4 to 7 choose, with their tests.

## Milestone 8: Operator action controls

Tags: ui

Depends on: 1, 6, 7

- [ ] Add the action controls and confirmation dialogs, as the mockups draw them, with their tests.

## Milestone 9: Verification, commit, review, and pull request

Depends on: every other milestone

- [ ] Move the effective date of the four legal pages and of `apps/site/tests/legal.test.ts` to the planned merge date, because the privacy policy change is material and `apps/site/README.md` moves the four dates together.
- [ ] Run the targeted tests and the complete gate named in `AGENTS.md`.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the `implementation-review` skill after the push. Report the findings, then apply the fix rule: fix the `fix now` findings, record follow-up items under `plans/follow-ups/` for the rest, re-review once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the plan".
- [ ] Open the pull request as the `finish-work` skill says. Its description into `main` starts with the `Needs an answer before merge` section. It also gives the decisions and the design calls of this plan with their dates, a permalink to this plan, and the follow-up items that the change adds.

## Post-merge follow-up (non-blocking)

- [ ] Add the first version of `mkc-{environment}-operator-emails` in main preview and production, set `operators.enabled: true` in each environment's file under `infra/helm/mokly-cloud/environments/`, and smoke-test the section there.
- [ ] Ask the user whether and how to notify users of the privacy policy change, because section 12 of the policy promises reasonable steps to notify users of a material change.
