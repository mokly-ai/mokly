# Each rebuild hashes unchanged resources again

- **Severity:** Low. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-23, from the branch
  `calummoore/mokly-viewer-live-update-lpaj`, implementation review round 2:
  the wider fix that the branch split off finding 10, "Served stylesheets
  bypass the render cache limit". Updated on 2026-12-03 from the branch
  `calummoore/conductive-stylesheet-compilations-once-3nk2`, review round 1,
  finding 3, "Digest reads hash retained CSS again". The update added the
  digest-only reads, the kept stylesheet text, and options F and G.
- **Location:** `crates/mokly-server/src/backend.rs` (`GraphDocuments` and
  its `StylesheetSlot` records), `crates/mokly-server/src/authored_assets.rs`
  (the authored records), `crates/mokly-server/src/snapshot.rs`
  (`SnapshotFactory::replace` for `Projector`),
  `crates/mokly-cli/src/serve_state.rs` (a new `GraphDocuments` for each
  installed generation), `crates/mokly-graph/src/evaluation.rs`
  (`Session::resource`), `crates/mokly-graph/src/resource_access.rs:23`
  (`Session::digest_resource`), `crates/mokly-graph/src/stylesheet_text.rs`
  (`StylesheetTexts` and `KeptStylesheet`),
  `crates/mokly-graph/src/types.rs:53` (`ResourcePlan`),
  `crates/mokly-graph/src/graph.rs:144-163` and
  `crates/mokly-graph/src/stylesheet_jobs.rs:48-58` (where preparation keeps
  the text and builds each `ResourcePlan`),
  `crates/mokly-graph/src/_tests_/stylesheet_text_tests.rs:185` (the test
  helper `stylesheet_session`, the one place in the tests that builds a
  `ResourcePlan`),
  `crates/mokly-server/src/comparison_collector.rs:56`,
  `crates/mokly-server/src/comparison_graph.rs:38`, `:162`, and `:224-247`
  (the frozen digests, the read in the current proof mode, and the checked
  reads), `crates/mokly-compare/src/comparison_resources.rs:55`, and maybe
  `crates/mokly-render/src/stylesheet_store.rs`.
- **Reason:** The options reach files that the branch of 2026-12-03 does not
  change: `resource_access.rs` and `stylesheet_jobs.rs` for F and G, and the
  Serve records for B.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **Render generation:** the render plans and the resource rules that Serve
    installs together after a rebuild.
  - **Validator record:** the fixed-size record that Serve keeps for each
    route of a generated stylesheet or an authored file: the length, the
    XXH3-128 digest, and the SHA-256 tag of its bytes.
  - **Stylesheet artifact:** the compiled CSS of one stylesheet route that the
    graph keeps in its byte-bounded render cache.
  - **Official check:** the paired measurement of the performance
    orchestrator, the coordinating session of the Serve speed work of
    2026-11-18 to 2026-11-24, on its own machine.
  - **Cold pair:** one cold Serve start of each compared version, back to
    back, as one sample of an official check.
- **Background:**
  - The user's condition of 2026-11-22 for the validators: "Compute each ETag
    once for each resource version, not on every request." The branch reads
    it as once for each version and render generation.
  - Each generated stylesheet and authored asset carries a strong `ETag` of
    its bytes, under the Routes section of `docs/protocol/mokly-runtime.md`.
    The code makes that tag the SHA-256 of the bytes, in
    `crates/mokly-server/src/validator.rs`. The test
    `changed_stylesheet_at_same_url_rejects_old_etag` in
    `crates/mokly-server/tests/shared_assets/cache_tests.rs` shows that a
    changed stylesheet never gets a 304 for its old tag.
  - Before the review fix of 2026-11-23, Serve kept the first copy of each
    served stylesheet for the rest of its generation. The graph could evict
    its own copy while Serve still held the clone. The kept copies totalled at
    most 132 KB on `examples/basic`. The official check of `c1dc3126c`, which
    had them, passed memory and CPU: +1.1% whole-tree peak and +0.08% core
    CPU.
  - Now Serve keeps no stylesheet body. `StylesheetSlot` in
    `crates/mokly-server/src/backend.rs` keeps one validator record for each
    route for the generation. Each request reads the graph's bytes, as on
    `origin/main`, and computes their length and XXH3-128 digest. A match
    reuses the tag, and a change computes one new SHA-256 tag.
  - The authored records follow the same rule, and they also drop with their
    generation. Each installed generation gets a new `GraphDocuments` in
    `crates/mokly-cli/src/serve_state.rs`. So after each rebuild, the first
    request for each unchanged stylesheet and authored file computes its
    SHA-256 tag again.
  - Generated assets already take their tag from the digest that the graph
    recorded, so their tags survive a rebuild with no hash. So B needs only
    the stylesheet half of the graph change.
  - `Session::resource` in `crates/mokly-graph/src/evaluation.rs` returns an
    owned copy of the cached stylesheet bytes. Since 2026-12-03, a render
    cache miss reads the kept text of the generation, which the next bullet
    describes. Only a stylesheet past the 64 MiB bound of the kept text
    compiles again. Either way, the read puts the bytes into the render
    cache. `Session::digest_resource` in
    `crates/mokly-graph/src/resource_access.rs` returns the recorded digest of
    a generated asset with no read, but it reads and hashes a generated
    stylesheet on each call. Line 23 makes that read. So Serve, build, and
    comparison reads each hash the same stylesheet bytes on their own.
  - Since 2026-12-03, each render generation keeps the zlib-compressed CSS
    and the SHA-256 digest of each generated stylesheet, up to 64 MiB of
    compressed text. `StylesheetTexts` in
    `crates/mokly-graph/src/stylesheet_text.rs` holds this kept text, and
    graph preparation fills it at `crates/mokly-graph/src/graph.rs:144`. A
    text past the bound stays out. The section "Kept Stylesheet Text" of
    `docs/protocol/mokly-imported-styles-assets.md` states these rules.
  - The kept digest comes from `mokly_model::material::digest`, the same
    SHA-256 function that `digest_resource` applies to the bytes. So the kept
    digest answers a digest read of a kept stylesheet whenever the read
    returns the kept bytes. Option F says when a read can return other bytes.
    The comparison capture already takes the kept digest through
    `RenderGeneration::kept_stylesheet`, in place of its own hash, at
    `crates/mokly-compare/src/capture_styles.rs:96-100`. Since #734 merged the
    view pass on 2026-12-06, a `build` or `publish` with Changes captures no
    side. The capture runs for the head side of a `build` or `publish` without
    Changes, at `crates/mokly-cli/src/build_prepare.rs:133`, and of one whose
    base preparation makes Changes unavailable, at
    `crates/mokly-cli/src/build_changes.rs:80`. It also runs for the base side
    of Serve, at `crates/mokly-compare/src/base_classification.rs:161`.
  - A digest-only read asks for the digest of a resource, not for its bytes.
    Only Serve makes such reads of generated stylesheets, and `mokly build`
    makes none. Serve wraps its head and its base generations in
    `FrozenResources`, at `crates/mokly-cli/src/serve_changes.rs:87` and
    `crates/mokly-cli/src/serve_changes_base.rs:169`. A closure edge is a
    resource route that the closure of a view reaches, such as a generated
    stylesheet. The readers:
    - `CheckedEncoder::encode` reads the digest of each closure edge before
      it encodes a view, at
      `crates/mokly-server/src/comparison_collector.rs:56`.
    - `FrozenResources::closure` reads the digest of each closure edge, at
      `crates/mokly-server/src/comparison_graph.rs:241-247`. In Serve, the
      comparison calls it for each compared view, through
      `after.closure(route)` at
      `crates/mokly-compare/src/comparison_resources.rs:55`.
    - `FrozenResources::comparison_identity` reads a digest in the current
      proof mode, at `crates/mokly-server/src/comparison_graph.rs:162`. In
      that mode, `ProofMode::Current` of
      `crates/mokly-graph/src/comparison_proof.rs`, a proof may read the
      current resources of the head generation. Head validation reaches this
      read for each generated content read, through
      `FrozenResources::head_input` at
      `crates/mokly-server/src/comparison_head.rs:28-29`. The comparison
      reuse probes reach it at `crates/mokly-compare/src/reuse_probes.rs:143`
      and `:170`.
  - The first two readers go through `FrozenResources::resource_digest`, at
    `crates/mokly-server/src/comparison_graph.rs:224-237`. It keeps the first
    digest of each route in `FrozenResources::digests`, at line 38. Later
    reads of that route then do not read the graph again while the wrapper
    lives. The reads at line 162 skip that map. The arena of a validation
    attempt and the reuse probes keep each such read once per key.
  - A read that reaches the graph takes the CSS of a kept stylesheet and
    hashes it. On a render cache hit, it copies the cached CSS. On a miss, it
    decompresses the kept text and puts the CSS into the render cache.
    Preparation already holds that digest. A stylesheet past the bound
    compiles again on a miss.
  - A shared handle to the artifact of the graph needs a change in
    `crates/mokly-graph`: `ResourcePlan` is private to that crate, and
    `raw_lookup` rejects routes that are not documents. `origin/main` copied
    the bytes for each request, and the largest example stylesheet has
    15 KB.
  - On 2026-11-24, #488 grew the CSS sources of `examples/basic` from 67,003
    bytes in 39 files to 117,487 bytes in 50 files. The 132 KB and 15 KB
    figures predate that change.
  - `SnapshotFactory::replace` for `Projector` in
    `crates/mokly-server/src/snapshot.rs` already receives the previous
    snapshot, so Serve can hand records to the next generation there.
- **Problem:** Each rebuild drops the validator records, so the first request
  for each unchanged stylesheet and authored file hashes its bytes again.
  Serve, build, and comparison reads have no common source for the bytes and
  the digest of one stylesheet version. Each stylesheet request also copies
  the CSS out of the graph and runs one XXH3 pass. A digest-only read of a
  kept stylesheet also reads and hashes its CSS, although the generation
  already holds that digest.
- **Impact if no action:** After each rebuild, Serve repeats one SHA-256 pass
  for each served stylesheet and authored file, and its comparison checks
  read and hash kept stylesheets again. On `examples/basic`, the
  served stylesheets had at most 132 KB before #488 of 2026-11-24, and its
  only served authored file, `specs/example/workspace.svg`, has 913 bytes.
- **Root question:** How can Serve hash each stylesheet and authored file
  version once, for validators and comparison checks, and keep every
  response byte inside a byte bound?
- **Options:**
  - **A.** Serve stylesheets through shared handles to the artifacts of the
    graph. Carry only validator metadata across rebuilds, with proof that the
    delivered bytes match. For authored files, reuse the metadata after the
    fresh confined read confirms the same bytes. Effort: Medium.
  - **B.** Make the versioned stylesheet artifact of the graph the common
    source of the stylesheet bytes and digest for Serve, build, and
    comparison reads. Serve's comparison checks and its HTTP delivery then
    take each digest from that source, so a digest-only read reads no CSS.
    This reaches the resource interface of the graph and the HTTP validator
    of Serve. Give the validator records an owner that survives a rebuild,
    bounded by the routes of the current generation. Effort: Large.
  - **C.** Use a separate byte-bounded store for delivered resources, with
    verified version identities. The store needs its own eviction policy and
    byte accounting. Effort: Large.
  - **D.** The Serve half of B, inside `crates/mokly-server`. Keep the
    validator records for the life of the Serve process. Each stylesheet
    request reads the bytes of the graph and computes their length and
    XXH3-128 digest. A match reuses the tag of the route, and a change
    computes one new tag. The authored records move to the same store.
    `SnapshotFactory::replace` passes the store to the new `GraphDocuments`
    through a new `Documents` method, and keeps only the routes of the new
    generation. Cost: each request still copies the CSS and runs one XXH3
    pass. The store survives a rebuild. So D needs new cold pairs to measure
    its memory. `backend.rs` and `snapshot.rs` were near the 300-line cap of
    the Rust file length lint on 2026-11-23. Effort: Medium.
  - **E.** Keep the records of the branch: one record for each route for one
    generation. This is the state after the review fix of 2026-11-23.
    Effort: Small.
  - **F.** Return the kept digest for a kept generated stylesheet.
    `Session::digest_resource` checks the kept text of its generation before
    it reads the CSS, at `crates/mokly-graph/src/resource_access.rs:23`. The
    kept digest is the SHA-256 of the kept bytes. All generations and both
    sides share the stylesheet entries of the render cache, at
    `crates/mokly-graph/src/graph.rs:44` and
    `crates/mokly-graph/src/cache_handle.rs:97-103`. A
    deterministic PostCSS plugin still gets a different physical `from` on
    each side, so equal stylesheet input keys do not prove equal bytes. Since
    2026-12-04, the render cache keys each shared stylesheet entry by its
    output identity, `ResourcePlan.document_key`, a hash of the route, the
    CSS, and the asset digests, at
    `crates/mokly-graph/src/stylesheet_keys.rs:63-72`, after review finding 6
    of round 2 of the branch `calummoore/screen-capture-optimization-dtjg`. So
    a byte read returns the prepared bytes on a render cache hit. Only a
    rebuild after an eviction can give other bytes: it delivers its bytes, and
    it fills the cache only when its output matches the prepared identity, at
    `crates/mokly-graph/src/evaluation.rs:30-54`. The bytes of that rebuild
    equal the kept bytes only with deterministic plugins, which the Bundling
    section makes the consumer's responsibility. F relies on that rule for
    that rebuild only, as G does. A digest-only read of a kept stylesheet then
    decompresses nothing and puts no CSS into the render cache. Before
    2026-12-03, such a read compiled the stylesheet on a miss and put it into
    the render cache. A stylesheet past the bound still reads and hashes its
    CSS. Effort: Small.
  - **G.** Record the digest of every generated stylesheet in its
    `ResourcePlan`, kept or not, as generated assets already record
    `OpaqueAsset::digest`. Preparation hashes each root once, also a root
    whose text stays out of the bound, and passes the same digest to the kept
    text. `Session::digest_resource` then returns the recorded digest with no
    read for every generated stylesheet. Cost: about 100 bytes per root,
    outside the 64 MiB bound of the kept text. A root past the bound
    compiles again on a later miss. Its bytes then match the recorded digest
    only with deterministic plugins, which the Bundling section makes the
    consumer's responsibility. G changes five graph files, `types.rs`,
    `graph.rs`, `stylesheet_jobs.rs`, `stylesheet_text.rs`, and
    `resource_access.rs`, the one `ResourcePlan` literal of the tests, at
    `crates/mokly-graph/src/_tests_/stylesheet_text_tests.rs:185` inside the
    test helper `stylesheet_session`, and the graph README. G is also the
    stylesheet half of the graph change that B needs, as the bullet on
    generated assets above says. Effort: Small.
- **Shared assumptions:**
  - A changed resource never gets a 304 for its old tag. Source: the strong
    `ETag` rule of `docs/protocol/mokly-runtime.md` and the test
    `changed_stylesheet_at_same_url_rejects_old_etag`. It stays.
  - The tag is the SHA-256 of the sent bytes. Source: the code of
    `crates/mokly-server/src/validator.rs`. No protocol page names the hash.
  - The bound for the memory of Serve is the whole-tree peak within 2% of
    `main`, not the render cache. Source: the acceptance limits of the
    official check. No protocol page bounds the stylesheet copy of Serve. It
    stays.
  - An unchanged resource keeps its tag across a rebuild. Source: the strict
    reading of the user's condition. A, B, C, and D take the strict reading.
    E drops it, as the branch does. F and G do not change the tags. Their
    digests come from each graph preparation, so they hold for one
    generation only.
- **Left out:**
  - A tag from the stylesheet key of the graph. A key is not the digest of
    the sent bytes, so it breaks the strong `ETag` rule. It also needs
    `crates/mokly-graph`. A digest-only read has the same problem, because
    its readers expect the SHA-256 of the bytes.
  - A wider use of `FrozenResources::digests`, the digest cache that Serve
    already has. The first read of each route still reads and hashes the
    CSS. The reads at line 162 and the other callers of the graph keep the
    same work. F already has the answer with no read.
  - A memo of the first digest read inside the graph. F is better on every
    point, because the kept digest exists before the first read.
  - A streaming hash of the CSS. It still decompresses and hashes every
    byte, where F and G read none.
  - Skipping generated stylesheets in Serve's comparison checks. It drops
    the frozen checks of `FrozenResources`, which keep each comparison on one
    version of each input.
  - Content-addressed URLs. The user rejected them on 2026-11-22.
  - A larger render cache limit. The copy of Serve would stay outside it.
  - A tag from the URL or from a timestamp. A file can change at the same URL
    and keep its timestamp.
- **Wider fix:** B. One bounded owner of the bytes and a validator tied to
  the version of the resource stop two copies from diverging. It also gives
  every digest-only read, and every caller that needs both the bytes and the
  digest, one source.
- **Previous examples:** `ee7d8ea73` shares stylesheet records across rebuilds
  through bounded stores. `c42755bcd` keeps the retained render artifacts
  inside the byte accounting of the graph cache. Since the review fix of
  2026-11-22, generated assets take their tags from the recorded digest of
  the graph. Since 2026-12-03, the comparison capture takes the kept digest
  of each kept stylesheet in place of a second hash, at
  `crates/mokly-compare/src/capture_styles.rs:98`.
- **Related:**
  - `plans/follow-ups/authored-requests-need-temporary-space.md`, the same
    authored record. When B or D keeps the authored records across a rebuild,
    the digest pass of that item can match a record of the previous
    generation. Apply that authored half and option B of that item in one
    change.
  - `plans/follow-ups/stylesheet-cache-across-restarts.md` and
    `plans/follow-ups/certified-core-stylesheet-records.md` change
    `crates/mokly-render/src/stylesheet_store.rs`. When B reaches that file,
    design it with those items.
  - [same-route-waits-hold-workers.md](./same-route-waits-hold-workers.md):
    the same code, `GraphDocuments::read_stylesheet` and the authored records
    in `crates/mokly-server/src/authored_assets.rs`. Its option D needs a
    short lock on an authored record when B or D here keeps the records
    across a rebuild.
  - `plans/follow-ups/serve-preparation-compresses-stylesheets.md`: the same
    kept digest. Its option B computes a digest only at its first request,
    and G here records every digest during preparation, so the two options
    conflict. Choose them together. F or G here gives the Serve head a use
    for the digest that each preparation computes.
  - `plans/follow-ups/validation-identity-holds-input-lock.md`: the same
    reads. Serve's validation workers make digest-only reads while they hold
    the input lock of that item. F or G makes such a read of a kept
    stylesheet a map lookup. Neither item waits for the other.
  - `plans/follow-ups/generated-asset-media-types.md`: the same struct. G
    adds a field to `ResourcePlan` at `crates/mokly-graph/src/types.rs:53`
    and changes both of its builders, `crates/mokly-graph/src/graph.rs:156`
    and `crates/mokly-graph/src/stylesheet_jobs.rs:50`. That item changes the
    asset `ResourcePlan`. Neither item waits for the other.
  - `plans/follow-ups/duplicate-head-closure-walk.md`: the same reader. It
    describes the checked digest read of each closure edge in
    `FrozenResources::closure`, one of the digest-only reads here. Neither
    item waits for the other.
  - `plans/follow-ups/preparation-passes-skip-cancel-check.md`: the same
    loop, `crates/mokly-graph/src/graph.rs:130-203`. G here adds a hash of
    every root to that loop. Option A there checks cancellation at the top of
    each pass, so it also stops that hash. Neither item waits for the other.
  - `plans/follow-ups/stylesheet-rebuild-cache-insert-untested.md`: the same
    code, `Session::resource`. G here answers the digest-only read of every
    generated stylesheet from a recorded digest, so a digest read of a
    stylesheet outside the kept text stops reaching `Session::resource`. F
    here covers kept stylesheets only. The test of that item reads bytes, so
    it works under both. Neither item waits for the other.
  - `plans/follow-ups/capture-style-buffers-charge-length.md`: the same type.
    Its option C changes `KeptStylesheet::encoded` and the charge in
    `StylesheetTexts::keep`, beside the digest that B and G here change.
    Whichever lands second adapts to the first. Neither item waits for the
    other.
  - `plans/follow-ups/graph-preparation-compiles-roots-twice.md`: the same
    store file. Its options A and F change
    `crates/mokly-render/src/stylesheet_store.rs`, which B here can reach.
    Neither item waits for the other.
  - `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md`: the same
    kept digest and the same file. The capture takes the kept digest only
    through `RenderGeneration::kept_stylesheet`, whose default gives no kept
    text. A wrapper that drops that forward makes the capture hash each kept
    stylesheet again, with no error. Option B of that item removes that
    default. `FrozenResources` writes that forward at
    `crates/mokly-server/src/comparison_graph.rs:100-102`, beside the digest
    reads that the Location here names. Neither item waits for the other.
  - `plans/follow-ups/head-only-builds-view-pass.md`: the same capture. Its
    work deletes the head capture of a build without Changes, at
    `crates/mokly-cli/src/build_prepare.rs:133` and
    `crates/mokly-cli/src/build_changes.rs:80`, which the Background here
    names as a reader of the kept digest. After that work, only the base
    capture of Serve reads it. Neither item waits for the other.
  - `plans/follow-ups/hosted-html-revalidation-keeps-an-old-policy.md`:
    options that conflict. Its option E puts the host policy of Serve into
    each asset `ETag`. A tag then stops being the SHA-256 of the sent bytes,
    which the shared assumptions here name. Choose E there and the options
    here together.
  - `plans/follow-ups/rebuild-misses-verdict-after-install.md`: the same
    kind of fix. Its option A keeps the render record of a reused view across
    a rebuild, as options B and D here keep records of the replaced
    generation. Neither item waits for the other.
- **Recommendation:** B. It gives Serve, build, and comparison one source of
  the bytes and the digest of each stylesheet version, and it keeps each tag
  across a rebuild, so each tag is computed once for each version. D is the
  part of B that stays inside `crates/mokly-server`. F and G answer the root
  question only inside one generation, so they do not replace B. G is the
  first graph step of B, because it records the stylesheet digests that B
  needs.
- **Action:** fix after merge, apply B, because it reaches the Serve records
  and `resource_access.rs`, outside the files of the branch of 2026-12-03. A
  later branch may apply G alone first, as the first step of B. Give the
  user the list of files before a change in
  `crates/mokly-render/src/stylesheet_store.rs`.
