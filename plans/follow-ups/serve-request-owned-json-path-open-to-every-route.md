# Every route can skip the publication gzip cache

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from branch `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`, the wider fix that it split off review item 23.
- **Location:** `crates/mokly-server/src/json_delivery.rs:79-125`, lines 148-175, and lines 177-190, `crates/mokly-server/src/comparison_routes.rs:79`, `crates/mokly-server/src/preview_route.rs:23`, `crates/mokly-server/src/authored_assets.rs:118`, `crates/mokly-server/src/generated_routes.rs:68-99`, `crates/mokly-server/delivery.md`.
- **Reason:** The fix narrows crate-wide encoding helpers that the comparison, preview, and authored asset routes share, which goes past the purpose of the branch that found the class.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **Publication gzip cache:** `GzipFiles` in `json_delivery.rs:148-175`. Serve compresses each current JSON file at most once for each publication, on the first request that accepts gzip, and later requests share that encoding. On 2026-11-22 the user chose this rule, verbatim: "compress at most once for each publication, off the publication path (on the first request that accepts gzip, then reuse the bytes until the publication is replaced), at a fast level; treat `gzip;q=0` as not accepted; free the compressed bytes with their publication." `crates/mokly-server/delivery.md` states the rule.
  - **Request-owned path:** `JsonBody::temporary_response` (`json_delivery.rs:86`). It compresses the body for one request and keeps no encoding. The comparison generation routes (`comparison_routes.rs:79`) and the control preview route (`preview_route.rs:23`) use it, because their stores own their bytes.
- **Background:** The element map route of Serve first used the request-owned path, so each gzip request of one map compressed it again. The branch that found this moved the map route (`generated_routes.rs:68-99`) to the publication gzip cache, as the index and the details use, and gave the request-owned helper back its name `temporary_response`.
- **Problem:** `JsonBody::temporary_response`, `JsonBody::response` (`json_delivery.rs:97`), `JsonBody::compress` (line 122), and `Gzip::get` (lines 177-190) are all `pub(crate)`, so any route of the crate can compress a current JSON file for each request, as the map route did, and no type or test stops it. `authored_assets.rs:118` already calls `Gzip::default()` for each authored request, which its own store needs.
- **Impact if no action:** A later current JSON route can repeat the compression of identical bytes for every request.
- **Root question:** How does Serve make sure that every current JSON route shares one encoding for each publication, while the comparison, preview, and authored asset stores keep their own lifetimes?
- **Options:**
  - **A.** Make the request-owned encoding reachable only through body types that the comparison store, the preview store, and the authored asset store make: limit `temporary_response`, `JsonBody::response`, `JsonBody::compress`, and `Gzip::get` to those types, so that a body of a current file cannot use them. This changes the file types of the three stores. Effort: Medium.
  - **B.** Make the publication's delivery object own the response path for all of its JSON files, and keep the gzip cache private to it. Unlike the single JSON entry point that the user removed on 2026-11-22, it covers only the GET and HEAD routes of current files, not the POST render route. It leaves the request-owned helpers open to other routes, so it does not prevent the class. Effort: Medium.
- **Left out:** A lint for calls of the helpers, because a type removes the wrong case with no rule to maintain. A third approach is not real: the encoding has one of two owners, the publication or the store.
- **Wider fix:** A. Types that only the three stores can make remove the wrong case.
- **Previous examples:** The element map route before the fix (`generated_routes.rs:68-99`). `plans/follow-ups/json-gzip-route-test-gaps.md` records that header and body assertions alone miss duplicate encodes.
- **Related:** `plans/follow-ups/json-gzip-route-test-gaps.md`: the same rule of one encoding for each publication, and its test gaps. `plans/follow-ups/serve-file-delivery-shutdown.md`: its option B changes `Gzip::get` and lists `JsonBody::temporary_response` as a caller that must change, so do the two together or in order.
- **Recommendation:** A. It keeps each store's lifetime and makes the shared path the only one for current files.
- **Action:** fix after merge, apply A, because it narrows helpers that three stores share, which goes past the purpose of the branch that found the class.
