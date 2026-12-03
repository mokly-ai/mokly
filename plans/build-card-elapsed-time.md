# Build card elapsed time

Status: Active. On branch `calummoore/running-timer-d5qi`, no pull request
yet. The pull request that completes the work deletes this plan, as the
`plans` skill says.

The build card is the card that the hosted viewer shows in its stage for one
cloud build. It titles the build's state, names its branch or pull request
with the short head SHA, and shows the three steps and the output. Today it
shows no time, so a reader cannot tell a slow build from a stuck build until
the build fails at its 30-minute limit. This change shows the build's total
time on the card's reference line, after the short SHA, as `5d2e9a1 · 1:42`.
It counts up each second while the build runs, and it keeps the final time
after the build ends. It needs no API change, because the build read already
gives `startedAt` and `finishedAt`. It does not add a time for each step.

Decisions, answered by Cal on 2026-12-03 after the proposal mockups of
2026-12-03:

- Decision 1, where the timer shows. Chosen: A, the total time on the
  reference line after the short SHA. Alternatives: B, the total time in the
  card head before the action, which competes with Cancel for space on a
  phone, and C, a time for each step, which needs a start time for each step
  in the API, the database and the OpenAPI document. Reason: A shows the main
  fact with no backend change, and the line has free space.
- Decision 2, what the timer shows after the build ends. Chosen: A, keep the
  final time, `finishedAt` minus `startedAt`. Alternative: B, remove the time
  when the build ends. Reason: a finished build's time lets the reader compare
  it with the next build.

Design calls, made by the agent on 2026-12-03:

- A build with no `startedAt` shows no time. A queued build has none, and its
  card already reads "Waiting to start." A build that ended before a worker
  claimed it, such as one cancelled while queued, has none either.
- An ended build with `startedAt` but no `finishedAt` shows no time, because
  no final time exists. The API sets both for every ended build that ran.
- The time reads `m:ss`, and `h:mm:ss` from one hour. A build stops at 30
  minutes, so the hour form is a guard, not a normal case.
- The running time is the browser's clock minus `startedAt`. It never reads
  less than `0:00` when the server's clock and the browser's clock differ.
- The `time` element carries the whole seconds as its duration, such as
  `PT102S`.
- The mockup fixtures give a time to every build that started, and none to the
  queued build or the plan refusal, which no worker started.
- The time counts from `startedAt` as the build read gives it. When a retry
  starts a new attempt and the API moves `startedAt`, the time counts from the
  new attempt.
- The digits keep one width, so the text beside the time does not move each
  second.
- Screen readers do not hear each tick, because a ticking live region would
  interrupt all other speech. The time is a `time` element with its duration
  in `dateTime`, so a reader who moves to it hears the current value.
- One timer of one second ticks only while the card shows a live time: a
  queued or running build with `startedAt`. It stops when the card unmounts
  and when the build ends. `buildElapsed` returns no time, a live time or a
  final time, and only a live time mounts the clock (review finding 7).
- The timer starts when the live time first shows, not at a whole second of
  the build, so the shown time can trail the true time by under one second.
  The spec sets no phase for the tick.
- The short SHA, the dot and the time wrap as one group, so the dot never
  ends a line on its own (review finding 2).
- The mockup fixtures hold the time in milliseconds or `null`, and the
  mockup formats it as the app does (review finding 9).

Contract owners:

- [Viewer builds](../docs/protocol/cloud/viewer-builds.md#build-card).
- The [mockup catalogue README](../docs/mockups/README.md).
- The [App package README](../packages/app/README.md).

## Milestone 1: Mockups

Tags: mockup

Depends on: none

The build pages of the cloud mockup catalogue under
`docs/mockups/src/entries/product/viewer/standalone/build/` show the time on
the reference line of every build that started. The temporary proposal page
`build/timer` goes away.

- [x] Delete the proposal page `build/timer.mockup.tsx`, its screens in
      `build-timer-screen.tsx`, and the `head` and `steps` places of
      `build-timer.tsx`.
- [x] Give `FixtureBuild` in `docs/mockups/src/fixtures/build-types.ts` an
      optional elapsed time. Give each fixture in
      `docs/mockups/src/fixtures/builds.ts` that started a time, and leave it
      out of the queued build and of each build with no step run.
- [x] Draw the time on the reference line of the mockup `BuildCard` from the
      fixture, with the stylesheet that `builds.css` already loads.
- [x] Update the build entries' descriptions that name what the reference
      line shows.
- [x] Run `npm run mockups:check`, `npm run mockups:typecheck` and
      `npm run mockups:test`. Smoke-test the running, published, failed,
      queued and cancelled build pages at both widths.
- [x] Update the design and the TODOs of this plan for each problem that the
      mockups show. The mockups showed no problem. The test results are in
      `.context/running-timer/`.

## Milestone 2: Documentation and protocol

Depends on: 1

- [x] Add the elapsed time rule to the Build Card section of
      `docs/protocol/cloud/viewer-builds.md`: where it shows, when it shows,
      what it counts, and its format. The page is at its 250-line cap, so
      shorten other text in it. Do not raise the cap.
- [x] Update the build screen lines of `docs/mockups/README.md` when they say
      what the reference line shows.

## Milestone 3: App build card

Tags: ui

Depends on: 2

- [x] Add a pure function in `packages/app/src/viewer/` that gives a build's
      elapsed time from `startedAt`, `finishedAt`, its state and a given now,
      and its `m:ss` or `h:mm:ss` text.
- [x] Add a hook that gives the current time each second while the build is
      queued or running, and stops otherwise.
- [x] Draw the time on the reference line of `build-card.tsx`, in a `time`
      element with the stylesheet rule that the app copies from the
      catalogue.
- [x] Add logic tests under `packages/app/src/_tests_/viewer/` for the
      function: no start, running, finished, clock skew, and the hour form.
- [x] Add or extend a browser spec that moves the page clock forward and
      checks that a running card's time counts up and a published card's time
      stays fixed.
- [x] Update `packages/app/README.md` when it describes the build card.

## Milestone 4: Verification, commit, review, and pull request

Depends on: 1, 2, 3

- [x] Run the targeted tests and the complete gate named in `AGENTS.md`.
      The targeted app and mockup suites passed. The complete gate could not
      run on this computer: disk space, no `git-lfs` and no `rustdoc`. The
      results are in `.context/running-timer/`.
- [x] Commit with Conventional Commits and push the branch.
- [x] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report. Two rounds ran. Findings 1 to 4 and 6 to 9 are
      fixed. Finding 5 is
      `plans/follow-ups/build-time-hour-overflow-narrow-card.md`.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.

## Post-merge follow-up (non-blocking)

- [ ] Open a running build on mokly.ai and check that its time counts up and
      that it stays fixed after the build publishes.
