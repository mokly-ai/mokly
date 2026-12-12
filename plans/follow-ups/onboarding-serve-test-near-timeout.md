# Served product flow tests flake on slow runners

- **Severity:** Medium (estimate). **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-10-29, from [PR #79](https://github.com/mokly-ai/mokly-cloud/pull/79). Updated on 2026-10-30 with four CI failures on the closed re-land pull requests, and with the recurrences that two deleted plans recorded. Updated on 2026-12-02 with a failure at a 5-second wait in the complete gate of the branch `calummoore/smaller-json-milestone-7-family-files-jxf1`.
- **Location:** `docs/mockups/src/_tests_/product-serve.spec.ts:103-181`, with the `wrapper` selector at line 19 and its waits at lines 133-140 and 148-151, `apps/mockups/playwright.config.ts:33` and `apps/mockups/playwright.serve.config.ts:8-9`.
- **Reason:** The test and its configuration were the same on `main` of the old cloud repository, so a separate branch fixes it.
- **Checked:** 2026-10-31, at commit `f568853e`. Not verified. One test still visits all screens of a flow in both schemes under one 45-second timeout. No current CI duration or failure trace shows how close it runs to that guard.
- **Checked:** 2026-12-11, on the branch `calummoore/determining-mock-path-mfid` after its rebase onto pull request 826. In a local `cargo xtask check --suite cloud-mockups`, "product flow onboarding visits every owning mobile screen" failed with "Test timeout of 45000ms exceeded." after 1428 static tests passed. Alone it then passed 5 of 5 runs, the last at 35.0 seconds, so it runs at about 78 percent of its guard on that computer.
- **Checked:** 2026-12-02, on the branch `calummoore/json-optimisation-plan-4bg8`. The test and both configurations are at the lines above. Neither configuration sets an expect timeout, so each web-first assertion of the test waits 5 seconds, the default of Playwright.
- **Category:** Test.

- **Terms:**
  - **Product flow test:** `product flow <journey> visits every owning mobile screen` in `docs/mockups/src/_tests_/product-serve.spec.ts`, which the serve suite runs.
  - **Hang guard:** A test-runner timeout that only stops a hung test. The "Allowed clock uses" in `references/deterministic-tests.md` of the `testing` skill keep it at least three times the typical duration.
  - **Polling deadline:** The time that a web-first assertion, such as `toHaveAttribute`, retries until its expected state appears. The same "Allowed clock uses" ask for at least 10 seconds.
- **Background:** The list below gives the facts.
  - The product flow test runs once for each of the onboarding, browse, invitation and private-project flows. The private-project flow was added on 2026-12-11; its served walk took 4.9 to 11.2 seconds in ten runs.
  - Each run visits every screen of its flow in both color schemes. The eight onboarding screens make 16 captures.
  - Each screen needs one load of its Browse page, which shows its Light and Dark Mobile frames at once. Each capture needs one load of the screen's own fragment page. So the onboarding run makes 24 page loads.
  - It checks that each owning mobile screen opens with no page error and no failed request.
  - All visits share one 45-second timeout. `apps/mockups/playwright.config.ts:33` sets it, and `apps/mockups/playwright.serve.config.ts` inherits it. Since the cloud moved into this repository on 2026-11-17, the `cloud-mockups` suite runs this test.
  - Three local runs took 16.1 to 19.3 seconds on the base of the PR #79 stack, and 17.1 to 20.5 seconds on PR #79. So PR #79 did not slow the test.
  - Earlier CI failures suggest that CI runners run the test close to 45 seconds. No current CI duration confirms it.
  - The served suite runs with one worker. `apps/mockups/playwright.serve.config.ts:18-23` starts Serve once for the whole suite, with `npm run mockups:serve:test`.
  - After each Browse page load, the first wait of the test, at `product-serve.spec.ts:133-136`, waits for the `wrapper` element `[data-color-scheme][data-viewport]` inside the frame of a screen. Serve renders a document on its first request, so that wait can include a render.
  - Neither `apps/mockups/playwright.config.ts` nor `apps/mockups/playwright.serve.config.ts` sets `expect.timeout`. So the polling deadline of each wait is 5 seconds, below the 10-second minimum of the `testing` skill.
  - The served configuration spreads the disk configuration, at `apps/mockups/playwright.serve.config.ts:9`. The disk suite of `apps/mockups/playwright.config.ts` runs 18 specs, and the served suite runs 3. `apps/site/playwright.config.ts` sets no `expect.timeout` either, so the site suite also keeps the 5-second default.
  - To run the served suite, run `npm run build` and `npm run mockups:build` from the repository root. Then run `npm run test:serve --workspace @mokly-cloud/mockups`, the script at `apps/mockups/package.json:22`. To repeat one flow, add `-- -g "product flow onboarding visits" --repeat-each=20`. CI runs the served suite in shard 2 of the `cloud-mockups` suite, and `cargo xtask check --suite cloud-mockups --shard 2/5` repeats that shard.
  - A failed test keeps its trace, because `apps/mockups/playwright.config.ts:40` sets `trace: "retain-on-failure"`. The served suite writes it under `.context/mockups-playwright-serve`, its `outputDir` at `apps/mockups/playwright.serve.config.ts:15`.
  - `docs/protocol/ci-test-timing.md` holds the timing values of the Node tests and of the browser specs under `tests/browser/`. It does not cover the specs under `docs/mockups/src/_tests_/`.
- **Problem:** Earlier CI runs failed at the hang guard, and the reruns passed. So the guard was then less than three times the CI duration. On 2026-12-02 the onboarding flow failed once at a 5-second polling deadline, and its reruns passed.
- **Impact if no action:** CI can keep failing at random on the product flow test. Each failure costs a rerun, and its message reads like a product defect.
- **Root question:** How does the product flow check fail only for a product defect, also on a slow runner?
- **Options:**
  - **A.** Give the test a timeout of at least three times its typical CI duration, with `test.setTimeout`. It is a longer time limit, which the flaky-test rule of the `testing` skill allows only with the user's approval. Effort: Small.
  - **B.** Make one test for each screen and scheme. Each test then does one visit and one capture, far below the shared timeout. Keep every assertion. Cost: each test loads the Browse page of its screen for one scheme only, so the onboarding flow makes 32 page loads, against 24 now, and each test gets a new browser context. A flow then no longer runs in one page session, so an error that only several visits in one page cause can stop showing. Effort: Small.
  - **C.** Give each web-first assertion of the mockup suites a polling deadline of at least 10 seconds. Set `expect: { timeout: 10_000 }` in `apps/mockups/playwright.config.ts`, which the served configuration spreads, so one line reaches the 18 disk specs and the 3 served specs. A narrower form sets it only in `apps/mockups/playwright.serve.config.ts`, or with `expect.configure({ timeout: 10_000 })` in the spec. It is a longer time limit, which the flaky-test rule allows only with the user's approval. Cost: a wait that finds a real defect fails after 10 seconds, not 5. Alone, C lets each wait of the 16 onboarding captures take up to 10 seconds inside the one 45-second timeout. Effort: Small.
  - **D.** B and C. Each test does one visit and one capture, and each wait allows at least 10 seconds. Cost: the costs of B and of C. Effort: Small.
  - **E.** Wait for an explicit readiness signal before the timed waits. The served fixture or the test waits until Serve has rendered the documents of the flow, so no timed wait includes a first render. This is a deterministic method that the flaky-test rule names, and it raises no time limit. Cost: Serve gives no stable signal of that state. The only one is the `serve.background` timing record of `--debug-timings`, at `docs/protocol/mokly-timings.md:57`. That page says that stage names are diagnostic details, not a stable public API. So E needs a new Serve signal, a behaviour at the Serve boundary that no requirement covers, and the wait for it still needs its own deadline. The test then no longer meets a first render on demand, and E does not stop a growing flow from reaching the hang guard. Effort: Medium.
- **Left out:**
  - A retry of the test. The flaky-test rule forbids a retry.
  - A removal of the test. It is the only served check of every owning screen of the product flows.
  - A request for each document before the timed waits, so that Serve renders it first. The test learns each document URL from the mounted frame, so that request needs another source of the URLs, and it still needs a deadline for the render.
- **Wider fix:** B, for the hang guard. It is the structural fix, because the duration of each test no longer grows with its flow. For the polling deadline, C with its line in `apps/mockups/playwright.config.ts` reaches both mockup suites, because the served configuration spreads it. `apps/site/playwright.config.ts` keeps the same 5-second default, so the class closes only with one more line there.
- **Previous examples:** Three other Playwright configurations of this repository already apply the fix of C. The root `playwright.config.ts:18` sets `expect: { timeout: 10_000 }` for the specs under `tests/browser/`, since commit `d935e6a66` (#199). `packages/app/playwright.config.ts:61` sets 15 seconds, and `packages/desktop/playwright.config.ts:8` sets 20 seconds. [flaky-frames-viewport-page-hang.md](./flaky-frames-viewport-page-hang.md) records an earlier flaky Playwright wait, in `tests/browser/frames_viewport.spec.ts`.
- **Related:** [serve-cannot-skip-changes.md](./serve-cannot-skip-changes.md): a weak link, the same fixture. Its option B changes how `apps/mockups/src/_tests_/serve-fixture.ts` starts Serve, and `npm run mockups:serve:test` runs that fixture for this suite, at `apps/mockups/playwright.serve.config.ts:19`. The failure of 2026-12-02 suspects the first on-demand render right after Serve starts, so a change of that start can change the timing of the waits here.
- **Recommendation:** D, changed from B. C alone lets each wait of the 16 onboarding captures take up to 10 seconds inside one 45-second timeout, so several slow waits can add up to a hang-guard failure. B keeps each test to the waits of one capture, and C gives each wait the 10-second minimum, so D covers both kinds of failure. D keeps the costs of B: 32 page loads for onboarding against 24, and no flow in one page session. B is the best option that is not blocked, so B can go ahead alone if the user rejects C.
- **Action:** decide after merge, because the failures did not reproduce, their sources are only suspected, and C raises a time limit, which the flaky-test rule leaves to the user.

Failures, as history. They do not prove a failure at commit `f568853e`. Each failure before 2026-12-02 starts with `Test timeout of 45000ms exceeded.`

- The complete gate of the branch
  `calummoore/smaller-json-milestone-7-family-files-jxf1` on 2026-12-02 failed
  "product flow onboarding visits every owning mobile screen", at
  `product-serve.spec.ts:103`, in the `cloud-mockups` suite. The failure was
  `expect(locator).toHaveAttribute` on `[data-color-scheme][data-viewport]`:
  "element(s) not found" within the 5-second timeout. The record of that run
  keeps no line number, and the selector serves the waits at lines 133, 137
  and 148. The test then passed 3 of 3 runs alone and 20 of 20 runs in suite
  order. The suspected source is the 5-second wait on the first on-demand
  render right after Serve starts, on a loaded machine.
- CI run 40907872529 on PR #79, 2026-10-29, failed the onboarding flow. A
  local run on 2026-10-29 failed the browse flow the same way on its last
  capture. Both passed on a rerun, and the same tests passed on PR #77 and
  PR #78.
- CI run 40396307516 on PR #62, 2026-10-26, attempt 1: the second line is
  `Error: page.goto: Test timeout of 45000ms exceeded.` The test was opening
  `/view/product/viewer/standalone/publish/publishing/`. Attempt 2 passed.
- CI run 40424731681 on PR #66, 2026-10-27, attempt 1: the same `page.goto`
  error, while the test was opening `/view/product/account/project-created/`.
  Attempt 2 passed.
- CI run 40431240029 on PR #67, 2026-10-27, attempt 1: no second error line.
- The same run, attempt 2: the second line is
  `Error: page.evaluate: Target page, context or browser has been closed`, at
  `product-serve.spec.ts:161` in the capture step. Attempt 3 passed.
- The deleted [desktop app shell plan](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/desktop-app-shell.md?plain=1#L751-L754)
  recorded the onboarding flow at its 45-second guard in hosted CI, before
  2026-10-21. The baseline and the local gate passed.
- The deleted [Foundation plan](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/foundation-terraform-from-ci.md?plain=1#L559-L562)
  recorded the same timeout for the onboarding flow on PR #54 and PR #51. Both
  passed on a rerun.

The suspected source of the failures before 2026-12-02 is runner speed against
the one shared 45-second timeout. The suspected source of the failure of
2026-12-02 is the 5-second wait on the first render of a document. Nobody
reproduced either cause. No failure points to a product defect.
