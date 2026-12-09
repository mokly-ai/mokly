# Reused bundle responses are serialized twice

- **Severity:** Low. **Effort:** Small (estimate). **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-18, from the options check of the sidecar bundle JavaScript cuts on `calummoore/mokly-bundle-hot-path-2-1bc5`. It is the wider fix of the size-check item of that change. Narrowed on 2026-11-21 by `calummoore/mokly-sidecar-bundle-tail-mge9`, which applied option B to new compile responses. Narrowed again on 2026-11-21 by `calummoore/mokly-restored-bundle-reuse-answer-pspj`, which answers a reuse of a restored generation with a short reply.
- **Location:** The reuse branch is in `packages/mokly/src/sidecar/session.ts:111-159`.
  It calls `reuse` at line 111 and `bundleResult` at line 124.
  It chooses the reply at line 150.
  The helpers are `bundleResult` at `packages/mokly/src/sidecar/compiled.ts:117`,
  `recipeBytes` at `packages/mokly/src/sidecar/recipe-size.ts:8`,
  `prepareRecipeEncoding` at `packages/mokly/src/sidecar/recipe-encoding.ts:3`,
  and `encodeResponse` at `packages/mokly/src/sidecar/transport.ts:49`.
- **Reason:** The user's scope for the 2026-11-21 change kept the reuse branch of `session.ts` unchanged, so that change shared text only for new compiles.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **Sidecar:** Mokly's Node process under `packages/mokly/src/sidecar` that bundles catalogue modules with esbuild.
  - **Recipe:** the compiled bundle result, its `compiled` member and its `modules` graph, which the core can install again later with `restoreGeneration`.
  - **`jsonText`:** the transport encoder in `json.ts`. It sorts object keys in UTF-16 order and writes negative zero as `-0`.
  - **Reuse branch:** the path of the `bundle` case in `session.ts` that answers from an earlier compilation, which `reuse` in `compiled.ts` accepted, with no compile.
  - **Restored generation:** a compilation that a `restoreGeneration` request installed in the sidecar process. `Session` keeps these in its `restored` set.
  - **Short reply:** the `bundle` result `{ generation, restoredGeneration }`. It names a restored generation instead of sending `compiled` and `modules`.
- **Background:**
  - Each bundle response and each `restoreGeneration` request must fit the 64 MiB frame limit of `docs/protocol/mokly-sidecar.md`. `docs/protocol/mokly-sidecar-recipes.md` requires the rejection before the sidecar installs the generation. `checkRecipeSize` in `recipe-size.ts` checks both envelopes.
  - Since 2026-11-18, the check serializes the compiled recipe and the module graph once each and counts their bytes. The recipe types hold no numbers, so a `JSON.stringify` count equals the `jsonText` bytes.
  - Since 2026-11-21, a new compile shares its texts. `bundleRecipe` in `bundle-recipe.ts` passes a request-local map through `bundleResult`, and the check fills it with the `jsonText` texts of both members. As its last step, `bundleRecipe` stores the map with `prepareRecipeEncoding` in `recipe-encoding.ts`, keyed by the result object. `send` in `sidecar.ts:29` calls `encodeResponse`, which takes the entry and lets `jsonText` write the saved texts. The wire bytes stay the same.
  - The reuse branch calls `bundleResult` with no map. Its check counts the `JSON.stringify` texts of both members.
  - Since 2026-11-21, when `reuse` selected a restored generation, the check kept the same reuse evidence, and the result has no plan, the sidecar sends the short reply. That reply carries no recipe text, so it pays only for the count. The "Restored reuse" section of `docs/protocol/mokly-sidecar-recipes.md` requires that a short reply still runs the full size check first.
  - Every other reuse response is full: the reuse of a generation that a `bundle` request installed in the same process, and a restored reuse whose check replaced the reuse evidence. For these, `encodeResponse` finds no entry and encodes the whole response again with `jsonText`.
  - When the check removes complete reuse evidence to fit a frame, the late identity step of `bundleRecipe` (`bundle-recipe.ts:262-270`) deletes `metadataIdentity` and writes a new compilation identity and generation id. Saved texts would then be stale, so `bundleRecipe` stores none, and that response gets the normal encoding. Only an oversized `full` compile reaches this step, because Serve edit evidence is never complete.
  - On 2026-11-18, on a synthetic result with the `mokly-cloud` head bundle shape, the check took about 11 ms. The shape is 2.58 MB of code, 4,638 modules, and 15,251 import edges. The `jsonText` send pass took 20 to 34 ms for a Serve edit bundle and 48 to 94 ms with full reuse evidence. `JSON.stringify` of the whole result took about 20 ms and 23 ms.
  - On 2026-11-21, isolated warm rounds at `beb87a53a` measured the shared text of a new compile on one recorded result of `mokly-ai/mokly-cloud` at `194fdb78`. It saved about 9 ms after the faster `jsonText` of the same change. The saving varied from 1.7 to 15.9 ms between rounds. These rounds do not show an end-to-end gain.
- **Problem:** A full reuse response still pays for two serializations of the same recipe: a `JSON.stringify` count of its members and the `jsonText` send pass. A short reply pays only for the count.
- **Impact if no action:** Each full reuse response keeps its separate count beside the send pass. That count took about 11 ms on the 2026-11-18 `mokly-cloud` shape.
- **Root question:** How can the sidecar size and send a full reuse response with one serialization, with the same wire bytes, accepted limit, and rejection text, while a short reply keeps its size check and builds no send text?
- **Options:**
  - **A.** Change nothing. Effort: Small.
  - **B.** Give the reuse branch the shared encoding of a new compile when the reuse source is not a restored generation. Pass a request-local map to `bundleResult`, and store it with `prepareRecipeEncoding` before a full response. A restored source keeps the plain count, because its reply is usually short. Its rare full reply after the check replaced the evidence keeps two serializations. The count then uses the `jsonText` texts, and the send reuses them. The wire bytes stay the same. It changes the reuse branch of `session.ts`. Effort: Small (estimate).
  - **C.** As B, for the same full reuse responses, but with the `JSON.stringify` texts of the current count. This also removes the slower `jsonText` pass of both members. Reuse frames then lose the sorted key order that the transport gives every other frame, also a new compile frame of the same recipe. Effort: Small (estimate).
- **Left out:** Removing the check, because an oversized frame would then fail after the sidecar installs the generation. A byte counter inside the transport encoder, because B shares the text itself and needs no second pass. Texts kept with each retained generation, because they would live as long as the generation, and a change inside its objects would make them stale. Shared text after the late identity step, because it must know which members that step changes, and only an oversized `full` compile reaches that step.
- **Wider fix:** B. The count of a full reuse response then measures the text that the transport sends, so the two cannot drift.
- **Previous examples:** #312 replaced the sorted copies of the check with `JSON.stringify`. The bundle change of 2026-11-18 counts the shared members once. The change of 2026-11-21 shares the `jsonText` texts of new compile responses.
- **Related:**
  - `plans/follow-ups/vite-recipe-shared-module-copies.md`: the same code, the size check in `recipe-size.ts`. That item removes repeated module code from each Vite recipe. A shorter recipe makes the count and the send of a full reuse response shorter, but neither fix replaces the other.
  - [bundle-file-parts-completed-per-reader.md](./bundle-file-parts-completed-per-reader.md): the same code. Its option B adds a call that completes `fileParts` just before `reuse` in the session `bundle` case, in the block that B here changes. Neither item waits for the other.
- **Recommendation:** B. It removes the second serialization and keeps the wire bytes. C is faster, but it changes the bytes of reuse frames.
- **Action:** fix after merge, apply B, because it changes the reuse branch of `session.ts`, which the user's scope for the 2026-11-21 change kept unchanged.
