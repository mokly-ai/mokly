# App device storage guards repeat

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from branch `calummoore/mokly-dashboard-for-logged-in-users-f68s`, review finding 2.
- **Location:** `packages/app/src/session/signed-in-flag.ts:21-32`, `packages/app/src/theme/choice.ts:16-23`, `packages/app/src/navigation/last-opened.ts:8-23`, `packages/app/src/navigation/github-flow.ts:56-63`, `packages/app/src/navigation/desktop-sign-in.ts:24-31`.
- **Reason:** One shared helper changes the theme and navigation modules, which the branch that added the signed-in key does not otherwise touch.

- **Terms:**
  - **Device storage:** the browser's `localStorage` and `sessionStorage`, which the app uses to keep small values on the device or in the tab.
  - **Signed-in key:** the `localStorage` key `mokly.signed-in` that the app writes while it is signed in, so the site home can send the reader to `/dashboard`.
  - **Logic tests:** the Node tests under `packages/app/src/_tests_/**/*.test.ts`, run by `npm run test:logic` in `packages/app`.
  - **`withWindow`:** the helper in `packages/app/src/_tests_/page-window.ts:50` that sets only `globalThis.window` to a stub page for one test. `memoryStorage` in the same file is its storage stub.
- **Background:** The Expo app in `packages/app` keeps values in device storage: the reader's Theme (`theme/choice.ts`), the last opened project (`navigation/last-opened.ts`), the signed-in key (`session/signed-in-flag.ts`), and the tab-scoped GitHub flow and desktop sign-in values (`navigation/github-flow.ts`, `navigation/desktop-sign-in.ts`). Each module guards the storage itself. Server rendering has no `window`. A React Native runtime sets `global.window = global` in `react-native/Libraries/Core/setUpGlobals.js:20` and defines no storage. A browser can throw when storage is blocked.
- **Problem:** Five modules repeat a storage guard, in two behaviours. `theme/choice.ts` (`deviceStorage()`), `signed-in-flag.ts`, `github-flow.ts` and `desktop-sign-in.ts` (`browserStorage()`) check `typeof window`, then read the storage from `window` in a `try`. `last-opened.ts` reads `globalThis.localStorage?.` in a `try`. Node 24 has no default `globalThis.localStorage`, so under `withWindow` the `last-opened.ts` guard sees no storage.
- **Impact if no action:** The guards can drift apart, and a new storage user can copy the `globalThis` form, which `withWindow` tests cannot reach.
- **Root question:** Where does the app get device storage, so that each module that uses it has one correct guard?
- **Options:**
  - **A.** Move `last-opened.ts` alone to the `window` form. Browser behaviour does not change. Its callers are `navigation/destinations.ts:52`, `settings/scope.ts:48` and `screens/viewer/viewer-screen.tsx:131`, and no test calls `readLastProject`. Four copies of the guard stay. Effort: Small.
  - **B.** Add one shared module, such as `src/storage/device-storage.ts`, with `localDeviceStorage()` and `tabStorage()`. Each reads `window.localStorage` or `window.sessionStorage` in a `try`, and returns `undefined` for no window, no storage, or a refusal. Use it in all five modules. Keep the tests that cover them green: `_tests_/theme/choice.test.ts`, `_tests_/theme/provider.test.ts`, `_tests_/session/signed-in-flag.test.ts` and `_tests_/session/signed-in-key.test.ts`, and the GitHub flow and desktop sign-in tests. Effort: Small.
- **Left out:** Passing the storage into each function as a parameter: it adds a parameter at every call site and still needs a default guard, so option B is better on every point. A shared helper for `localStorage` only: it leaves the two `sessionStorage` copies, so option B is better on every point.
- **Wider fix:** B. Every storage user takes the one helper.
- **Previous examples:** `browserStorage()` in `navigation/github-flow.ts:56-63` and `navigation/desktop-sign-in.ts:24-31`, and `deviceStorage()` in `theme/choice.ts:16-23`, which each repeat the guard.
- **Related:**
  - `plans/follow-ups/site-copies-app-signals-by-hand.md`, same code: its fix moves the signed-in key's constants out of `signed-in-flag.ts` into a module with no imports, which this item's storage import must not reach.
  - `plans/follow-ups/tab-records-serve-another-account.md`, same code. `packages/app/src/navigation/tab-storage.ts`, which came after this item, repeats the guard in `tabStorage()` at `:9-16`. Its option B changes that module, and B here builds a shared `tabStorage()`, so plan the two together and keep one tab storage module.
- **Recommendation:** B. One helper removes the repeated guard from all five modules.
- **Action:** fix after merge, apply B, because it changes modules outside the signed-in key change.
