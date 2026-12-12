# Desktop smoke frame sometimes ends in error

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-03, from the branch `calummoore/element-inspection-core-answers-m13-3bea`: an unrelated flaky test in its local run of the complete gate on commit `1ba2213c9`. Updated on 2026-12-04 on the branch `calummoore/json-data-views-mm0d`, after pull request #706 applied Cal's option A.
- **Location:** `packages/desktop/src/_tests_/desktop.spec.ts:33` and `:132`, `packages/desktop/src/_tests_/viewer.ts:15` and `:34-37`, `packages/desktop/playwright.config.ts:8`, `packages/desktop/src/_tests_/README.md:9-23` and `:41-66`, `packages/desktop/src/_tests_/shell.ts:34-64`, `packages/desktop/src/_tests_/electron-output.ts:27-45` and `:97-124`, `packages/desktop/src/_tests_/frame-record.ts:49-96` and `:99-188`, `packages/desktop/src/_tests_/profile-run.ts:22-62` and `:104-124`, `packages/viewer/src/shell/frame_mount_hook.ts:164-171` (the `error` branch of `receive`) and `:232-239` (the `.catch` of the mount), `packages/viewer/src/shell/frame_failure.ts:10-28`, `packages/viewer/src/shell/frame_session_usage.ts:88-96`, `packages/frame/src/adapters/post_message_adapter.ts:98` and `:259-285`, and `packages/frame/src/adapters/message_transport.ts:131-134`.
- **Reason:** The source is still unknown, because no run has failed since pull request #706 made a failed run keep its evidence on 2026-12-04.

- **Source:** Implementation.
- **Category:** Test.
- **Terms:**
  - **Frame state:** the attribute `data-mokly-frame-state` of each frame of the viewer: `loading`, `ready`, `error`, `outdated`, or `unavailable`.
  - **Desktop smoke test:** the Playwright test of the Electron shell in `packages/desktop`, which `node scripts/smoke.mjs` runs in the cloud-desktop suite of `cargo xtask check`.
  - **Cross-origin adapter:** `postMessageAdapter` (`packages/frame/src/adapters/post_message_adapter.ts:25`), which the cloud app mounts for each published frame (`packages/app/src/viewer/published.web.tsx:48-54`).
  - **Frame probe:** the script in each published page, under `packages/frame/src/probe/`, which answers the adapter.
  - **Handshake:** the `hello` message that the adapter sends to the probe after the frame loads, and the answer that it waits for.
- **Background:**
  - The test "the bundled shell keeps its origin, session, navigation and catalogue boundary" (`desktop.spec.ts:33`) calls `viewerProof` (`:132`). That function makes the project private (`viewer.ts:15`), publishes the frozen fixture `crates/mkc-mokly-contract/fixtures/dogfood.tar.gz` (`packages/app/src/_tests_/publish.ts:12`), and expects both visible frames of the start screen to reach `ready` (`viewer.ts:34-37`). Each frame gets the expect timeout of 20 seconds, one after the other (`playwright.config.ts:8`).
  - The viewer sets the frame state `error` on three paths:
    - The mount rejects (`frame_mount_hook.ts:235-242`, the `.catch` of the mount). A version rejection gives `outdated` instead.
    - The frame sends an error event with the code `disposed`, `origin`, `timeout`, or `version` at any time, or `unavailable` while it loads (`frame_failure.ts:10-28`, `frame_mount_hook.ts:164-171`).
    - A usage update of a mounted frame rejects, for example at the request deadline of 5 seconds (`frame_session_usage.ts:88-96`, `message_transport.ts:131-134`).
  - The adapter sends an error event only for `timeout` (`post_message_adapter.ts:98`) and for probe or subscription errors after `ready`. A second `load` before `ready`, a failed `hello`, or a missing content window reject the mount with `disposed` and send no event (`:259-285`). The handshake deadline is 5 seconds after the load (`:265`). `docs/protocol/mokly-frame-mount-lifecycle.md:11-14` and `docs/protocol/mokly-frame-probe-wire.md:45-47` set the 5-second deadlines, and the wire page says that a timeout disposes the session without retries.
  - A private frame page that answers 401 has no probe, so its handshake times out after 5 seconds, and the frame shows `error`.
  - The failure: on 2026-12-03 a local run of the complete gate, one suite at a time, on a Conductive cloud workspace with 4 vCPUs, 7.8 GiB of memory, and 2 GiB of swap, failed this test once. The cloud-infrastructure suite, which builds container images with BuildKit, ran just before it. The failed run printed `Downloading Electron binary...` just before Playwright started, and the rerun did not. The failure text:

    ```text
    Error: expect(locator).toHaveAttribute(expected) failed
    Locator:  locator('iframe[data-mokly-frame-state]:visible').first()
    Expected: "ready"
    Received: "error"
    Timeout:  20000ms
    44 × locator resolved to <iframe class="mbk-frag mbk-reset" data-mokly-fragment-frame="" data-mokly-frame-state="error" data-workspace-frame="desktop" title="Start — desktop — light" ...>
    ```

  - All 44 polls of the wait saw `error`, so the frame failed before the check began. The failed test took 28.3 seconds, of which 20 were the wait. Passing runs took 7.2 seconds in CI, and 8.4, 9.8, and 11.4 seconds locally.
  - Rerun outcome: the suite passed on its first rerun. The same commit passed the "Desktop checks" job of CI. Two earlier complete runs of the same branch passed. On 2026-12-04 the cloud-desktop suite passed 10 of 10 repeats on each commit of pull request #706.
  - That run kept no evidence. The test then deleted its profile with the Chromium log at its end, and only a failed screenshot printed that log.
  - On 2026-12-04 pull request #706 applied Cal's option A with test code only, except the record of each mount rejection, as the last rule below says. It keeps every assertion of the test and adds no retry, sleep, or longer limit.
    - Each Electron launch writes a frame record, `frames-{pid}-{n}.jsonl`, beside its Chromium log `chromium-{pid}-{n}.log` in its profile (`electron-output.ts:27-45`, `frame-record.ts:49-96`).
    - The record starts after the first document of the launch. It has one JSON line for each frame element that the window adds or removes, and for each `load` event of a frame. It also has a line for each change of the state, the `sandbox`, or the `src` of a frame (`frame-record.ts:99-188`).
    - It also has a line for each navigation and each document of a frame, with its address and its response status. It has a line for each message between the window and a frame that arrives. A message that Chromium drops leaves no line.
    - A failed run keeps its Electron profile under `.context/m5/profile-*`. A failed offline check of the global setup keeps `.context/m5/offline-profile-*`. A passed run whose launches all closed removes its profile (`profile-run.ts:22-62`).
    - The failed run prints the path of each Chromium log and frame record, and the first error of each record that misses lines (`electron-output.ts:97-124`). It also prints the last 200 lines of each frame record. A failed test prints them before it closes the shell (`profile-run.ts:104-124`).
    - In CI, the job `check` uploads no file of a failed run, so only the printed lines stay in the job log. `plans/follow-ups/desktop-ci-failure-evidence-not-uploaded.md` records that gap.
  - Read the lines of the frame whose state became `error` like this:
    - `error` 5.0 seconds after `load` with no `ready` is a handshake timeout.
    - A second `load` before `error` is a disposed mount.
    - An `error` with no mount start is a mount that failed before it used the frame. The mount start is the `sandbox` attribute that the adapter sets before it loads the page (`post_message_adapter.ts:280`).
    - The record holds no code and no stack of a rejection, because the viewer catches a mount rejection and keeps only the frame state (`frame_mount_hook.ts:235-242`, the `.catch` of the mount). `plans/follow-ups/frame-record-lacks-mount-rejection-code.md` asks how a failed run can give that code.
  - To reproduce, run `cargo xtask check --suite cloud-desktop` (`packages/desktop/src/_tests_/README.md:9-23`). It needs Postgres, Python, xvfb, the Playwright Chromium browser, and the GTK 3, NSS, and ALSA libraries of Electron. One run takes about 3 minutes.
  - Source: unknown. The candidates are the three paths above, among them a 401 page, a failed handshake, and the fresh Electron download. Nothing points at one of them.
  - Electron downloads its binary when a Node process requires the `electron` package and the binary is missing. It then prints `Downloading Electron binary...`, as `plans/follow-ups/electron-skip-download-setting-may-be-dead.md` describes.
  - A rejected usage update marks a working frame `error` (`packages/viewer/src/shell/frame_session_usage.ts:93-94`), which is one candidate path here. Since 2026-12-03, the requests of a usage update go through the state channel of `postMessageAdapter`, under the section "State Channel" of `docs/protocol/mokly-frame-adapter-cross-origin.md`, so they get no `limit` rejection. A request can still reject at its deadline of 5 seconds.
- **Problem:** The desktop smoke test failed once because a frame of the start screen reached `error` before the check began, and it passed on a rerun. The run kept no evidence of the cause. No run has failed since pull request #706 began to keep that evidence.
- **Impact if no action:** The cloud-desktop suite fails now and then for a reason that no change caused, and each failure costs a rerun of the suite.
- **Root question:** How does the desktop smoke test prove on every run that both frames of the start screen become ready?
- **Options:**
  - **A.** Keep the evidence of a failure. On a failed run, keep the Electron profile with its Chromium log, and record each frame's `load` events, its `postMessage` traffic, and each mount rejection with an init script of the test. Only test code changes. The next failure then names its path to `error`, but A fixes nothing by itself. Effort: Small.
  - **B.** Do A, then run the suite in a bounded loop on a machine of this size, for example 50 runs in about 2.5 hours, and fix the cause that the evidence shows. When no run fails, the outcome stays `ask the user`. Effort: Medium.
  - **C.** Change the handshake: a longer deadline, or a resent `hello`. This changes the protocol rules of the two pages above for every host, so it needs a user decision. It is a guess until A or B names the cause. Effort: Small.
- **Left out:**
  - A retry of the test or a longer expect timeout, because the `deterministic-tests` reference of the `testing` skill forbids a retry, and the frame reached `error` before the wait began.
  - A product diagnostic that gives each frame failure its code, because `plans/follow-ups/frame-record-lacks-mount-rejection-code.md` owns that choice in its option D.
- **Wider fix:** None. The `deterministic-tests` reference of the `testing` skill already holds the rule for flaky tests.
- **Previous examples:** Another flake of the same suite and harness had an unknown cause and passed on a rerun. Its decision of 2026-11-26 added the Chromium log of each launch, which A keeps. [#666](https://github.com/mokly-ai/mokly/pull/666) deleted the [Chromium screenshot capture follow-up](https://github.com/mokly-ai/mokly/blob/47090e6b79b4a1297c02dc977254498949920501/plans/follow-ups/chromium-screenshot-capture-flakes.md) on 2026-12-04.
- **Related:**
  - The same suite and harness use `shell.ts` and `electron-output.ts`. A here keeps the log that the earlier decision added. [#666](https://github.com/mokly-ai/mokly/pull/666) deleted the [Chromium screenshot capture follow-up](https://github.com/mokly-ai/mokly/blob/47090e6b79b4a1297c02dc977254498949920501/plans/follow-ups/chromium-screenshot-capture-flakes.md) on 2026-12-04.
  - `plans/follow-ups/frame-record-lacks-mount-rejection-code.md`: work that completes the evidence. The record of A holds no code and no stack of a mount rejection or of a failed usage update. That item asks how the next failed run can give them. Neither item waits for the other.
  - `plans/follow-ups/desktop-ci-failure-evidence-not-uploaded.md`: the same evidence. A failed CI run keeps only the printed lines of each frame record, and that item asks how CI keeps the kept profile too. Neither item waits for the other.
  - `plans/follow-ups/viewer-frames-refuse-desktop-host.md`: the same test file and the same symptom, desktop frames that end in `error`. Its cause, a refused host origin, is fixed, so it rules out that cause.
  - `plans/follow-ups/private-frames-break-after-cookie-expiry.md`: the same mechanism. A private frame page that answers 401 has no probe, so the frame times out and shows `error`. It also records that the viewer reports no frame-load failure to its host, which limits A.
- **Recommendation:** A, which Cal chose on 2026-12-04 and pull request #706 applied the same day, except the record of each mount rejection. The fix now waits for the cause that the next failed run names. B spends hours on a failure that occurred once in four local runs and in no repeat of #706.
- **Action:** ask the user, because no option is clearly best until a failed run names the source. The `deterministic-tests` reference of the `testing` skill gives an unknown source that outcome. When the test fails again, the agent who meets the failure does these steps:
  1. Read the output of the failed run. It names the kept profile, each Chromium log and frame record in it, and the first error of a record that misses lines. It ends with the last 200 lines of each frame record.
  2. Read the lines of the frame whose state became `error`, in the frame record of that launch. **Background** says how to read them. `packages/desktop/src/_tests_/README.md`, section "Evidence of a Failed Run", describes each line.
  3. Read the Chromium log of the same launch for a renderer, GPU, or network error near that time.
  4. Record the path and the cause in this item. Then give the user the options for that path. An `error` with no mount start, or an `error` after `ready`, has no code in the record. `plans/follow-ups/frame-record-lacks-mount-rejection-code.md` holds that gap.
