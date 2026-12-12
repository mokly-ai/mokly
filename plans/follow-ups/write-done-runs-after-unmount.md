# A write's done step runs after its screen is gone

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-06, from the check of finding 42 of the round 1 review of `calummoore/skeleton-sizing-mismatch`.
- **Location:** `packages/app/src/settings/write.ts:215` (`run` calls `done`), with callers such as `sent` in `packages/app/src/screens/account/entry-screen.tsx:177-182` and `openInstall` in `packages/app/src/screens/account/create-workspace-screen.tsx:137-140`.
- **Reason:** The same call exists on `origin/main`, so the fix belongs to a separate branch.
- **Checked:** 2026-12-03, in the round 1 review of `calummoore/public-private-choice-95pl`. `run` still calls `done` at `write.ts:215`. The two setup forms of that branch meet it too. The repository step's `useRepositoryProject` in `packages/app/src/screens/account/repository-project.ts` and `CliFormScreen` in `packages/app/src/screens/account/cli-form-screen.tsx` create the project in a write whose `done`, `openSetup`, calls `router.replace` with the new project's setup page. So a late create also moves a reader who left the form. The same `done` was on `origin/main`.
- **Category:** Product bug.

- **Background:** A write's `done` step runs after a successful answer; many forms use it to open the next screen.
- **Problem:** `run` calls `done` even when the screen that started the write has unmounted, so a late answer to Continue with email or Create workspace moves a reader who already left.
- **Screenshot:** None, because nobody reproduced the timing in a browser. A picture would mark the screen that a late answer opens over the one that the reader chose.
- **Impact if no action:** A slow answer takes a reader away from the screen that they chose.
- **Root question:** Does a write's next step run when its screen is gone?
- **Options:**
  - **A.** Run `done` only while the screen is mounted, as `leave` does for writes that leave the page. Effort: Small.
- **Left out:** Cancel every request on unmount. The write's effect on the server still happens, and the reader may need it. Fewer than three approaches are real, because the next step either waits for its screen or runs without it. The screen-bound router hook of `plans/follow-ups/password-sign-in-redirects-after-leaving.md` is the wider form of A.
- **Wider fix:** A. It covers every write in one place.
- **Previous examples:** `packages/app/src/navigation/leave-page.ts`.
- **Related:** `plans/follow-ups/password-sign-in-redirects-after-leaving.md`, same class: a late password answer moves a reader who left Sign in. Its options B and D also stop a late `done` from moving the reader. `plans/follow-ups/build-request-opens-after-leaving.md` and `plans/follow-ups/desktop-stripe-opens-after-leaving.md` are the same class for a build request and a Stripe answer. `plans/follow-ups/agent-start-moves-a-reader-who-left.md` is the same class for an agent branch start. A here does not cover it, because both starts move inside the work that `run` awaits. `plans/follow-ups/pressed-writes-bypass-use-write.md` changes the same `write.ts`: its option H changes the signature of the work that `run` takes, so one branch rebases on the other.
  - `plans/follow-ups/late-create-erases-newer-setup-draft.md` covers the same class in setup. It clears the draft after the request answers, inside the write's work. A only guards `done`.
  - `plans/follow-ups/retry-removes-the-refusal.md` changes the same `run` function. `plans/follow-ups/write-failure-survives-changed-input.md` changes `useWrite` and its callers.
- **Recommendation:** A. One check in `run` covers every write, as `leave` already does for writes that leave the page.
- **Action:** fix after merge, apply A, because the call is outside the change that found it.
