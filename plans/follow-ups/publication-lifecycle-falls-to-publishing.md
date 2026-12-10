# Unknown publication states read Publishing now

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-10, from the branch `calummoore/branch-status-indicator-c8mj`, the check of review finding 22, outside its scope.
- **Location:** `packages/app/src/viewer/resolution.ts:22-43`, `packages/app/src/_tests_/viewer/resolution.test.ts:51-56`.
- **Reason:** `resolution.ts` is the same on `origin/main`, and the fix makes the typecheck stricter.

- **Terms:**
  - **Lifecycle field:** the API's `Publication["state"]`, one of `uploading`, `validating`, `ready`, `failed` and `expired` (`packages/app/src/api/generated/schema.ts`).
  - **Publication state:** the viewer's four states, ready, publishing, failed and none, which the pill, History and the switcher show.
- **Background:**
  - `publicationState` maps the lifecycle field to a publication state. It names ready, failed and expired, and every other value falls to publishing.
  - `stageStatus` in the same file maps the lifecycle field with the same fall-through.
  - `buildSlot` in `packages/app/src/viewer/build-state.ts` is an exhaustive switch over every build state, so a build state that the API adds fails the typecheck.
- **Problem:** A lifecycle value that the API adds reads Publishing now in the pill, History and the switcher, with no typecheck error.
- **Screenshot:** None, because no such value exists today.
- **Impact if no action:** A new API state can show a wrong state until someone notices it.
- **Root question:** How does the typecheck make each new lifecycle value get a publication state?
- **Options:**
  - **A.** Make `publicationState` and `stageStatus` exhaustive switches over the lifecycle field, with no default, naming `uploading` and `validating` as publishing. The tests in `resolution.test.ts` keep their cases. Cost: an API change that adds a value fails the app's typecheck until the app names it. Effort: Small.
  - **B.** Map the lifecycle field through a table typed `satisfies Record<Publication["state"], PublicationState>`, as `stateWords` is. Cost: the same as A. Effort: Small.
- **Left out:** A runtime warning for an unknown value: it catches the case only after release.
- **Wider fix:** B. One table serves both functions, so a new value needs one entry.
- **Previous examples:** Commit `60fabc866` made `buildSlot` exhaustive.
- **Recommendation:** B. A new value then fails the typecheck at one place until the app names it.
- **Action:** decide after merge, because both options make the typecheck stricter, which the always-on rules leave to the user.
