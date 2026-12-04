# Desktop smoke frame sometimes ends in error

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from the branch `calummoore/element-inspection-core-answers-m13-3bea`: an unrelated flaky test in its local run of the complete gate on commit `1ba2213c9`.
- **Location:** `packages/desktop/src/_tests_/desktop.spec.ts:37`, `:143`, and `:204-206`, `packages/desktop/src/_tests_/viewer.ts:15` and `:34-37`, `packages/desktop/playwright.config.ts:8`, `packages/desktop/src/_tests_/shell.ts:26` and `:94-102`, `packages/desktop/src/_tests_/electron-output.ts:22-34`, `packages/viewer/src/shell/frame_mount_hook.ts:152-157` and `:209-216`, `packages/viewer/src/shell/frame_failure.ts:10-28`, `packages/viewer/src/shell/frame_session_usage.ts:88-96`, `packages/frame/src/adapters/post_message_adapter.ts:98` and `:250-276`, and `packages/frame/src/adapters/message_transport.ts:123-126`.
- **Reason:** Cal chose A on 2026-12-04, and a separate pull request into `main`, outside the element inspection branch, applies it.

- **Source:** Implementation.
- **Category:** Test.
- **Terms:**
  - **Frame state:** the attribute `data-mokly-frame-state` of each frame of the viewer: `loading`, `ready`, `error`, `outdated`, or `unavailable`.
  - **Desktop smoke test:** the Playwright test of the Electron shell in `packages/desktop`, which `node scripts/smoke.mjs` runs in the cloud-desktop suite of `cargo xtask check`.
  - **Cross-origin adapter:** `postMessageAdapter` (`packages/frame/src/adapters/post_message_adapter.ts:25`), which the cloud app mounts for each published frame (`packages/app/src/viewer/published.web.tsx:48-54`).
  - **Frame probe:** the script in each published page, under `packages/frame/src/probe/`, which answers the adapter.
  - **Handshake:** the `hello` message that the adapter sends to the probe after the frame loads, and the answer that it waits for.
- **Background:**
  - The test "the bundled shell keeps its origin, session, navigation and catalogue boundary" (`desktop.spec.ts:37`) calls `viewerProof` (`:143`). That function makes the project private (`viewer.ts:15`), publishes the frozen fixture `crates/mkc-mokly-contract/fixtures/dogfood.tar.gz` (`packages/app/src/_tests_/publish.ts:12`), and expects both visible frames of the start screen to reach `ready` (`viewer.ts:34-37`). Each frame gets the expect timeout of 20 seconds, one after the other (`playwright.config.ts:8`).
  - The viewer sets the frame state `error` on three paths:
    - The mount rejects (`frame_mount_hook.ts:209-216`). A version rejection gives `outdated` instead.
    - The frame sends an error event with the code `disposed`, `origin`, `timeout`, or `version` at any time, or `unavailable` while it loads (`frame_failure.ts:10-28`, `frame_mount_hook.ts:152-157`).
    - A usage update of a mounted frame rejects, for example at the request deadline of 5 seconds (`frame_session_usage.ts:88-96`, `message_transport.ts:123-126`).
  - The adapter sends an error event only for `timeout` (`post_message_adapter.ts:98`) and for probe or subscription errors after `ready`. A second `load` before `ready`, a failed `hello`, or a missing content window reject the mount with `disposed` and send no event (`:250-276`). The handshake deadline is 5 seconds after the load (`:256`). `docs/protocol/mokly-frame-adapter.md:105-108` and `docs/protocol/mokly-frame-probe-wire.md:45-47` set the 5-second deadlines, and the wire page says that a timeout disposes the session without retries.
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
  - Rerun outcome: the suite passed on its first rerun. The same commit passed the "Desktop checks" job of CI. Two earlier complete runs of the same branch passed.
  - The run kept no evidence. Each launch writes a Chromium log into its profile (`electron-output.ts:22-34`, `shell.ts:26`). Only a failed screenshot prints that log (`shell.ts:94-102`), and the test deletes the profile with its log at the end (`desktop.spec.ts:204-206`).
  - To reproduce, run `cargo xtask check --suite cloud-desktop` (`packages/desktop/README.md:116-125`). It needs Postgres, Python, xvfb, and the GTK 3, NSS, and ALSA libraries of Electron. One run takes about 3 minutes.
  - Source: unknown. The candidates are the three paths above, among them a 401 page, a failed handshake, and the fresh Electron download. Nothing points at one of them.
  - A rejected usage update marks a working frame `error` (`packages/viewer/src/shell/frame_session_usage.ts:93-94`), which is one candidate path here. Since 2026-12-03, the requests of a usage update go through the state channel of `postMessageAdapter`, under the section "State Channel" of `docs/protocol/mokly-frame-adapter-cross-origin.md`, so they get no `limit` rejection. A request can still reject at its deadline of 5 seconds.
- **Problem:** The desktop smoke test failed once because a frame of the start screen reached `error` before the check began, and it passed on a rerun. The run kept no evidence of the cause.
- **Impact if no action:** The cloud-desktop suite fails now and then for a reason that no change caused. Each failure loses its evidence, because the test deletes the profile and its log.
- **Root question:** How does the desktop smoke test prove on every run that both frames of the start screen become ready?
- **Options:**
  - **A.** Keep the evidence of a failure. On a failed run, keep the Electron profile with its Chromium log, and record each frame's `load` events, its `postMessage` traffic, and each mount rejection with an init script of the test. Only test code changes. The next failure then names its path to `error`, but A fixes nothing by itself. Effort: Small.
  - **B.** Do A, then run the suite in a bounded loop on a machine of this size, for example 50 runs in about 2.5 hours, and fix the cause that the evidence shows. When no run fails, the outcome stays `ask the user`. Effort: Medium.
  - **C.** Change the handshake: a longer deadline, or a resent `hello`. This changes the protocol rules of the two pages above for every host, so it needs a user decision. It is a guess until A or B names the cause. Effort: Small.
- **Left out:**
  - A retry of the test or a longer expect timeout, because the `deterministic-tests` reference of the `testing` skill forbids a retry, and the frame reached `error` before the wait began.
  - A product diagnostic that reports each frame failure with its code to the host, because `plans/follow-ups/private-frames-break-after-cookie-expiry.md` owns that choice.
- **Wider fix:** None. The `deterministic-tests` reference of the `testing` skill already holds the rule for flaky tests.
- **Previous examples:** Another flake of the same suite and harness had an unknown cause and passed on a rerun. Its decision of 2026-11-26 added the Chromium log of each launch, which A keeps. [#666](https://github.com/mokly-ai/mokly/pull/666) deleted the [Chromium screenshot capture follow-up](https://github.com/mokly-ai/mokly/blob/47090e6b79b4a1297c02dc977254498949920501/plans/follow-ups/chromium-screenshot-capture-flakes.md) on 2026-12-04.
- **Related:**
  - The same suite and harness use `shell.ts` and `electron-output.ts`. A here keeps the log that the earlier decision added. [#666](https://github.com/mokly-ai/mokly/pull/666) deleted the [Chromium screenshot capture follow-up](https://github.com/mokly-ai/mokly/blob/47090e6b79b4a1297c02dc977254498949920501/plans/follow-ups/chromium-screenshot-capture-flakes.md) on 2026-12-04.
  - `plans/follow-ups/viewer-frames-refuse-desktop-host.md`: the same test file and the same symptom, desktop frames that end in `error`. Its cause, a refused host origin, is fixed, so it rules out that cause.
  - `plans/follow-ups/private-frames-break-after-cookie-expiry.md`: the same mechanism. A private frame page that answers 401 has no probe, so the frame times out and shows `error`. It also records that the viewer reports no frame-load failure to its host, which limits A.
- **Recommendation:** A, which Cal chose on 2026-12-04. It changes only test code and makes the next failure name its cause, which every fix needs, while B spends hours on a failure seen once in four local runs.
- **Action:** fix after merge, apply A, because Cal chose A on 2026-12-04, and a separate pull request into `main` applies it. The branch that found the failure changed no source file of the desktop shell, the frame adapters, the viewer, or the cloud app. So the change of the test code goes outside the element inspection branch.
