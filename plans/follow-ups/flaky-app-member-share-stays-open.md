# App member test sees Share stay open

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-05, from CI run 47541458511 of pull request #731, branch `calummoore/element-inspection-answers-of-2026-12-05-qgcr`, an unrelated flaky test.
- **Location:** `packages/app/src/_tests_/viewer/entry-states.spec.ts:51-103` (the test), with the held read at lines 86-95, the release and the unroute at lines 97-99, and the failed assertion at line 101. `needsPublication` at `packages/app/src/viewer/selection.ts:50-52` (the route correction that drops `panel=share` when the address resolved no publication). `packages/app/playwright.config.ts:56` (`retries: 0`) and line 66 (`trace: "off"`).
- **Reason:** The test fails now and then on a commit that does not touch the app, so one fix in its own branch reaches every open branch.

- **Source:** Implementation.
- **Category:** Test.
- **Terms:**
  - **Share:** the viewer panel of the Mokly Cloud app that shows and copies a link to a publication, opened by the address parameter `panel=share`.
  - **Route correction:** the rule in `packages/app/src/viewer/selection.ts` that drops `panel=share` from an address that resolved no publication, which closes Share.
  - **Entry:** how the viewer route resolves the address into a publication, a build, or a card, in `packages/app/src/viewer/entry.ts`.
  - **App checks:** the CI job that runs the app's Node tests and its Playwright browser tests, in seven shards.
- **Background:**
  - The test "a member is told who publishes, and is offered no way to do it" signs in a member of a workspace whose project has nothing published.
  - It holds the read of `**/v1/projects/{projectId}/branches*` with `page.route`, opens the project with `?panel=share`, and checks that Share is visible and prepares its link.
  - It then releases the held read, calls `page.unrouteAll({ behavior: "wait" })`, and expects Share to close, because the entry resolves without a publication and the route correction drops `panel=share`.
  - The app's Playwright configuration runs with `retries: 0` and `trace: "off"`, so a failed run keeps no trace.
  - The failure:
    - On 2026-12-05, CI run https://github.com/mokly-ai/mokly/actions/runs/47541458511 of pull request #731 failed the test, in attempt 1 of the job "App checks 1/7". It ran commit `e1d9be1ad`, which changes only Markdown files.
    - The same code, at commit `3a712db62`, passed every app shard in CI run https://github.com/mokly-ai/mokly/actions/runs/47509857277.
    - The failure text:

      ```text
      Error: expect(locator).toHaveCount(expected) failed
      Locator:  getByTestId('viewer-panel-share')
      Expected: 0
      Received: 1
      Timeout:  15000ms
        - waiting for getByTestId('viewer-panel-share')
          34 × locator resolved to 1 element
             - unexpected value "1"
        at packages/app/src/_tests_/viewer/entry-states.spec.ts:101:56
      ```

    - 52 of the 53 browser tests of that shard passed. The rerun of the failed jobs, attempt 2, passed.
  - Suspected source, not reproduced: after the release, the entry does not resolve without a publication within 15 s, or the route correction does not run. A read that the held route answers late can cause it, the class of `plans/follow-ups/app-build-tests-fail-on-late-route-fetch.md`.
- **Problem:** The test fails now and then with Share still open, on a commit that changes nothing it covers.
- **Impact if no action:** The app checks fail at random, so a branch needs a rerun before its pull request passes CI.
- **Root question:** How does the member test see Share close each time once the entry resolves without a publication?
- **Options:**
  - **A.** Change nothing. A failed run passes on a rerun. Effort: Small.
  - **B.** Reproduce the flake with repeated runs of the test and a trace of a failed run. Then fix its source with an explicit readiness signal, such as a wait for the response of the released read before the assertion. Effort: Medium.
  - **C.** Turn on `trace: "retain-on-failure"` in `packages/app/playwright.config.ts`, so that the next failure in CI keeps its trace. It finds the source only after the next failure, and it adds the cost of tracing to each run. Effort: Small.
- **Left out:** A retry of the test or a longer time limit, because both hide the flake, and the `testing` skill forbids them without the user.
- **Wider fix:** Unknown until the source is known. When a trace shows a late route fetch, the wider fix of `plans/follow-ups/app-build-tests-fail-on-late-route-fetch.md` covers it.
- **Previous examples:** `plans/follow-ups/app-build-tests-fail-on-late-route-fetch.md` records other app browser tests that fail on a late route fetch.
- **Related:**
  - `plans/follow-ups/app-build-tests-fail-on-late-route-fetch.md`: a possible same cause. That item names `viewer/entry-states.spec.ts` among the specs that call the waiting unroute. No option of either item depends on the other.
  - `plans/follow-ups/share-empty-state-shows-only-while-loading.md`: the same route correction. Its options change what Share shows after the entry resolves without a publication, so they change the assertion of this test.
- **Recommendation:** B, because a trace of a failed run names the source, and an explicit readiness signal removes it.
- **Action:** fix after merge, apply B, because the test is unrelated to the branch that found it, and one fix in its own branch reaches every open branch.
