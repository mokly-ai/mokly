# Site copies app signals by hand

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from branch `calummoore/mokly-dashboard-for-logged-in-users-f68s`, review finding 3.
- **Location:** `apps/site/src/components/signed-in-island.js:27-31`, `packages/app/src/session/signed-in-flag.ts:10-13`, `packages/app/src/navigation/paths.ts:2` and `:6`, `apps/site/src/navigation.ts:44`, `packages/app/src/_tests_/session/signed-in-key.test.ts`.
- **Reason:** One shared source changes how the site build puts the home's head script together and adds the site's first import of app source, which is more than the signed-in redirect needs.

- **Terms:**
  - **Signed-in key:** the `localStorage` key `mokly.signed-in` with the value `1`. The app writes it while it is signed in, and the site home reads it, as `docs/protocol/cloud/marketing-site.md#signed-in-readers` says.
  - **Signed-in island:** `apps/site/src/components/signed-in-island.js`, a self-contained classic script that `apps/site/src/layouts/Site.astro` emits as raw source (`?raw`) before the scheme island in the home's head script. It moves a signed-in reader who arrives from outside the site to `/dashboard`.
  - **Site typecheck:** `npm run typecheck --workspace @mokly-cloud/site`, which runs `astro check && tsc --noEmit` with stricter settings than the app (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`). The `cloud-typecheck` gate suite runs it.
- **Background:** The site (`apps/site`) and the Expo app (`packages/app`) share the production origin. The site holds its own copies of four app values: the key `mokly.signed-in`, the value `1` and the path `/dashboard` in the signed-in island, and `/sign-up` as `APP_PATHS.signUp` in `apps/site/src/navigation.ts:44`. The app holds the originals as `SIGNED_IN_KEY` and `SIGNED_IN_VALUE` in `session/signed-in-flag.ts`, and `dashboardPath` and `signUpPath` in `navigation/paths.ts:2` and `:6`. The site has no dependency on `@mokly-cloud/app` and imports no app source today.
- **Problem:** Each value is kept twice. Today the logic test `packages/app/src/_tests_/session/signed-in-key.test.ts` catches drift of the key, the value and the dashboard path: it runs the island source against the storage that the real `SessionProvider` wrote and compares the move with `dashboardPath`. Nothing removes the copies, and `/sign-up` has no such test.
- **Impact if no action:** A new app signal that the site reads repeats the pattern, and each needs its own drift test.
- **Root question:** How do the app and the site read one source for the values that the site takes from the app?
- **Options:**
  - **A.** Keep the copies and the drift test. Add a logic test in `packages/app/src/_tests_/` that reads `apps/site/src/navigation.ts` as text and checks that it holds `signUpPath`, because an import of the site module would bring the site's Astro types into the app test. Text matching is fragile. Effort: Small.
  - **B.** Add an app module with no imports, such as `packages/app/src/site-signals.ts`, that holds the key, the value and the app paths that the site links. The app modules import it. `Site.astro` imports it and puts the values in front of the island source as constants. The site's `navigation.ts` imports the paths. The site imports it by a relative path, because the site has no dependency on the app package. A module with no imports is needed, because an import of `signed-in-flag.ts` pulls the app API client into the site typecheck, which then reports 3 errors (`packages/app/src/api/client.ts:16` and `:17`, `packages/app/src/api/errors.ts:128`). Reproduce them with `npm run typecheck --workspace @mokly-cloud/site` after such an import. Two parts change with the island: its `// @ts-check` needs a `/* global */` or JSDoc declaration of the injected constants, because the site sets `checkJs`, and the drift test in `signed-in-key.test.ts`, which runs the island source alone in `vm.runInNewContext`, must supply them in its context. Effort: Medium.
  - **C.** Put the values in a JSON file under `packages/app` that both projects read. It avoids the typecheck reach, but it gives the values no TypeScript names. Effort: Medium.
- **Left out:** Putting the values in `@mokly-cloud/tokens`: the package holds design tokens, so it is the wrong owner, and B is better on every point. A generated inventory with a drift check, as the origin router's site-segment list has (`apps/site/scripts/generate-site-segments.ts`, `apps/worker/src/site-segments.ts`, `apps/site/tests/site_segments.test.ts`): it adds a generator and a gate, and B removes the copy without one.
- **Wider fix:** B. One module removes every copy.
- **Previous examples:**
  - `APP_PATHS.signUp` in `apps/site/src/navigation.ts:44`.
  - The HTTP status overrides of `crates/mkc-api/src/response.rs`. Two tests and the OpenAPI text copied them by hand until decision 201 D of 2026-12-04 gave them one function. [The closed item](https://github.com/mokly-ai/mokly/blob/218468b1e5ddebe420a6b21bc3f15081825d6f87/plans/follow-ups/api-status-overrides-copied-by-hand.md) recorded them.
  - `plans/follow-ups/callback-reason-maps-are-not-type-checked.md`.
- **Related:** `plans/follow-ups/app-device-storage-guards-repeat.md`, same code: its fix adds a storage import to `signed-in-flag.ts`, so the shared values of option B must stay in a module with no imports.
- **Recommendation:** B. One source with no imports removes the class of drift and passes the site typecheck.
- **Action:** fix after merge, apply B, because it changes how the site build assembles the home's head script.
