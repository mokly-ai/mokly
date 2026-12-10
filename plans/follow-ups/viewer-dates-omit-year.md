# Viewer dates omit the year

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-03, from the branch `calummoore/branch-status-indicator-c8mj`, review round 2, outside its scope.
- **Location:** `packages/app/src/viewer/resolution.ts:50-70`, `docs/mockups/src/fixtures/publications.ts`, `docs/mockups/src/fixtures/builds.ts`.
- **Reason:** The branch that found it changed the publication pill, not the History and switcher date formats.

- **Terms:**
  - **Switcher:** The viewer panel that lists branches and pull requests, each with the day of its newest attempt.
  - **History:** The viewer panel that lists the publications and builds of one branch or pull request, with the minute of each.
- **Background:**
  - `publishedDay` formats a switcher row's day, and `publishedMoment` formats a History row's time. Both use `Intl.DateTimeFormat` with the reader's locale, day and month, and no year, so an English (UK) reader sees `15 Sep` and `15 Sep, 14:20`, and an English (US) reader sees `Sep 15`.
  - No protocol page states the date format. `docs/protocol/cloud/folio-viewer.md` says only "the publication time".
  - No test covers `publishedDay` or `publishedMoment`.
  - Since the user's decision of 2026-12-08, History lists an open publication older than its page first, pinned above a hairline. That row is the likeliest to be from an earlier year. Its mockup date is `olderCurrentTime` in `docs/mockups/src/fixtures/build-history.ts`, drawn on `product/viewer/history/older`.
  - The mockups write their dates as fixed strings in `docs/mockups/src/fixtures/publications.ts` and `docs/mockups/src/fixtures/builds.ts`, because `docs/protocol/cloud/mockup-source-policy.md` forbids a drawing to read the clock.
- **Problem:** Every ready publication is kept until its project or workspace is deleted (`docs/protocol/cloud/retention.md`). So a row can describe a publication from an earlier year, and its date reads like one from this year.
- **Screenshot:** None, because no fixture or drawing holds a publication from an earlier year.
- **Impact if no action:** A reader can take an old publication for a recent one.
- **Root question:** How do the viewer's dates say which year they belong to?
- **Options:**
  - **A.** Add the year to `publishedDay` and `publishedMoment` only when the date is not in the current year. Add a unit test of both formatters with a fixed date in this year and one in an earlier year. Add one mockup row with a fixed earlier-year date string. Cost: two formats per formatter, and the mockup string does not follow the reader's locale. Effort: Small.
  - **B.** Always show the year. Cost: wider rows for every date, and every mockup date string changes. Effort: Small.
- **Left out:** A relative date such as "3 months ago": the rows give exact times so that a reader can match a publication to a commit.
- **Wider fix:** A. One rule in the two shared formatters covers every caller.
- **Previous examples:** None found.
- **Recommendation:** A. It keeps this year's rows short and makes older ones exact.
- **Action:** fix after merge, apply A, because it is a small change to two formatters outside the branch that found it, and no protocol page states the date format, so no requirement changes.
