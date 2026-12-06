# Validation identity reads hold the arena input lock

- **Severity:** High. **Likelihood:** Rare. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-03, from the branch
  `calummoore/conductive-stylesheet-compilations-once-3nk2`, review round 1:
  outside the scope, from the check of finding 3, "Digest reads hash retained
  CSS again". The fresh check of the new items on the same day added the
  risk of a deadlock.
- **Location:** `crates/mokly-compare/src/validation_inputs.rs:40-96`
  (`Arena::value`, with the lock at line 50, the identity read at line 77,
  and the insert at line 94),
  `crates/mokly-compare/src/validation_facts.rs:79` (`Data::inputs`),
  `crates/mokly-compare/src/validation_arena.rs:24-42`,
  `crates/mokly-compare/src/validation_pass.rs:31`,
  `crates/mokly-compare/src/validation_recording.rs:19-34`,
  `crates/mokly-compare/src/validation_outputs.rs:70`,
  `crates/mokly-compare/src/reuse_budget.rs:41-77` and `:119-129`,
  `crates/mokly-server/src/comparison_head.rs:26-33`,
  `crates/mokly-server/src/comparison_graph.rs:162`,
  `crates/mokly-graph/src/session_head.rs:92` and `:128-131`,
  `crates/mokly-graph/src/evaluation.rs:36`, and
  `crates/mokly-graph/src/workers.rs:265-273`.
- **Reason:** The lock code is the same on `origin/main`, and the branch that
  found it changes no validation file of `crates/mokly-compare`.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Attempt:** one Serve classification of Changes, which
    `Attempt::compare_prepared` in
    `crates/mokly-compare/src/comparison_reuse.rs` runs.
  - **Arena:** the private `Arena` of
    `crates/mokly-compare/src/reuse_optional.rs`, which holds the validation
    facts and the current input identities of one attempt.
  - **Identity read:** a call of `RenderGeneration::validation_identity`,
    which returns the current content identity of one input, such as the
    digest of a stylesheet.
  - **Kept text:** the zlib-compressed CSS and SHA-256 digest of each
    generated stylesheet, which each render generation keeps up to 64 MiB,
    in `crates/mokly-graph/src/stylesheet_text.rs`.
- **Background:**
  - Serve validates the head views of an attempt in parallel.
    `Session::complete_head` passes every route to `RenderWorkers::run`, at
    `crates/mokly-graph/src/session_head.rs:92`. `ThreadWorkers::run` makes
    each route one Rayon job of the render pool, at
    `crates/mokly-graph/src/workers.rs:265-273`.
  - Each worker reads the identities of the inputs of its view through the
    arena of the attempt. All workers of one attempt share one arena.
  - Only Serve has an arena. `Engine::compare_reusing` builds the validation
    `Head` only with a reuse collection, which `Attempt::compare_prepared`
    passes. `mokly build` passes none, at
    `crates/mokly-compare/src/comparison.rs:60`.
  - `Arena::value` in `crates/mokly-compare/src/validation_inputs.rs` locks
    the `inputs` mutex at line 50, before its lookup at line 55. On a miss,
    it calls `generation.validation_identity(kind, route)` at line 77, and
    it inserts the result at line 94. The guard stays held until the
    function returns.
  - So each other worker of the attempt waits for the whole identity read.
    That includes a worker whose key the map already holds, and a call of
    `Arena::actual`, which reads nothing.
  - Only the replays make slow identity reads. `Replay::identity` and
    `Head::replay_pass` replay recorded reads, which include the content of
    stylesheets and authored files. `Recording::input` asks only for the
    policy, the document, and generated membership, at
    `crates/mokly-graph/src/closure_walk.rs:28-29` and `:73`.
    `Head::keep_validated` asks only for link targets. A walk records the
    content identities that it read itself through `Arena::actual`.
  - In Serve, an identity read of generated content goes through
    `FrozenResources::head_input` to `Session::digest_resource`, at
    `crates/mokly-server/src/comparison_graph.rs:162`. For a generated
    stylesheet, that read takes the CSS and hashes it with SHA-256. On a
    render cache miss, the read first decompresses the kept text of the
    generation. A stylesheet past its 64 MiB bound compiles again, at
    `crates/mokly-graph/src/evaluation.rs:36`. Before 2026-12-03, every such
    miss compiled the stylesheet again.
  - An identity read of an authored static file hashes the file through
    `SourceTree::digest`, from `Session::head_identity` at
    `crates/mokly-graph/src/session_head.rs:128-131`. A public target calls
    `FilePolicy::check`, at `crates/mokly-graph/src/policy.rs:237-246`. Its
    first call for each path runs `decide`, which reads the source tree.
    Link targets, the policy, the document, and generated membership read
    memory only.
  - Two read locks also stay held during the identity read. One is the
    `data` lock of the arena, at line 48. The other is the registry lock of
    `Resident::with_optional`, at
    `crates/mokly-compare/src/reuse_budget.rs:119-129`. Other readers pass
    them. Their write side waits until the read ends:
    - `Arena::clear` takes the write side of the `data` lock.
    - `Resident::remove_optional` takes the write side of the registry lock.
    - `Resident::reclaim_snapshot`, at `reuse_budget.rs:66-77`, calls
      `Arena::clear` on each arena and then takes the registry write lock.
      `Resident::reserve` runs it when an owned reservation does not fit, at
      `:41-54`, so such a reservation waits too.
  - Nobody measured how long the workers wait.
  - A self-deadlock is possible, but nobody reproduced it:
    - The compile at `evaluation.rs:36` runs on the worker that holds the
      `inputs` lock. `CachedStylesheets::bundle` compiles on the calling
      thread, at `crates/mokly-render/src/stylesheet_cache.rs:190-208`, and
      so does the `lightningcss` call at
      `crates/mokly-css/src/delivery.rs:40-41`.
    - The `lightningcss` 1.0.0-alpha.72 bundler loads the imports of a
      stylesheet with `par_iter_mut`, at `src/bundler.rs:476` of that crate.
      On a render worker, those jobs run on the render pool.
    - The `join` documentation of `rayon-core` 1.13.0 says that a worker
      whose second closure was stolen "will look for other work while
      waiting". That work can be another route of `ThreadWorkers::run`.
    - Such a route can reach `Arena::value` and lock `inputs` again on the
      same thread. The documentation of `std::sync::Mutex::lock` says that
      such a second call "will not return".
    - On this branch, only a stylesheet past the 64 MiB bound of the kept
      text compiles on this path. It compiles only when the render cache and
      the stylesheet store both miss. On `origin/main` before 2026-12-03, the
      same path compiled every stylesheet that the render cache had dropped.
- **Problem:** While one validation worker computes an identity, such as a
  stylesheet digest, every other worker of the attempt waits for the
  `inputs` mutex. A worker waits also when the map already holds its key.
  When the read compiles a stylesheet, the worker can also wait for its own
  lock, a deadlock that nobody reproduced.
- **Impact if no action:** On a large catalogue, the identity reads of a
  Serve edit with Changes can run one at a time while the other render
  workers wait. If the deadlock is real, a classification of a catalogue
  past the 64 MiB bound can stop and never end.
- **Root question:** How can Serve's validation workers read identities in
  parallel, never wait on a lock that they hold, and keep one identity per
  input and attempt?
- **Options:**
  - **A.** Change nothing. The identity reads of an attempt stay one at a
    time, and the deadlock risk stays. Effort: Small.
  - **B.** Read outside the `inputs` lock. Look up the key under the lock,
    release it, read the identity, and then lock again to insert. When
    another worker inserted the key first, use its value, so each input
    keeps one identity per attempt. Charge the index bytes only for the
    insert that wins. `FrozenResources::resource_digest` at
    `crates/mokly-server/src/comparison_graph.rs:224-237` already reads
    outside its lock and checks after. A nested job then never waits for the
    `inputs` lock of its own thread. Cost: two workers can read the same
    input at once, so a shared stylesheet can be hashed more than once. The
    `data` lock and the registry lock stay held during the read. The
    documentation of `std::sync::RwLock` says that a waiting writer might or
    might not block a new read. So a nested job on the same thread can still
    wait, but only while a writer waits at the same time. Effort: Small.
  - **C.** Split the map into several mutexes, each for the keys of one hash
    range. A worker then waits only for a read in its own part. Cost: two
    keys in one part still wait for each other, and the number of parts is a
    new constant. A nested job that needs a key of the same part still waits
    for its own thread. Effort: Small.
  - **D.** One cell per key. Under the lock, insert an empty cell for a new
    key, such as a `std::sync::OnceLock`, and release the lock. The first
    worker fills the cell. A worker that needs the same key waits on that
    cell only, and a worker with another key does not wait. Each input is
    still read once per attempt. Cost: a cell in each map entry, and
    `Arena::actual` must wait for a cell that a read still fills before it
    compares. A nested job that needs the same key on the same thread calls
    `get_or_init` again. The documentation of `OnceLock::get_or_init` calls
    such a call an error that currently deadlocks. So D needs a guard that
    reads again when its own thread fills the cell. Effort: Medium.
  - **E.** Measure first. A temporary probe sums the wait for the `inputs`
    mutex. It also sums the time of the identity reads under it. Run it in
    Serve edits of a large catalogue. When the wait is more than the spread
    of the `review.compare-views` span between samples, apply D. Otherwise
    apply A, and delete this item. A measurement cannot show the deadlock
    risk, so E settles only the waits. Effort: Medium.
  - **F.** Read each identity with no arena lock held. Take the locks only to
    look up a key and to record its identity. `Recording::content` already
    records an identity that the walk read outside the arena. Cost: the
    replays of `Head::closure` and `Head::replay_pass` now run inside one
    `Resident::with_optional` borrow, at
    `crates/mokly-compare/src/validation_head.rs:72-80` and
    `crates/mokly-compare/src/validation_pass.rs:21`. F splits each slow read
    out of that borrow, and it must keep the rule of `reuse_optional.rs` that
    a borrowed arena holds no escaping owner. Two workers can still read the
    same input at once. Effort: Large.
- **Left out:**
  - Cheaper identity reads alone. Options F and G of
    `plans/follow-ups/rebuild-rehashes-unchanged-resources.md` make the
    identity read of a kept stylesheet a map lookup. Authored files still
    hash under the lock, and a stylesheet past the bound still compiles
    there, so this fails the goal. It stays an option of that item.
  - A read-write lock on the map. A miss still needs the write side for the
    whole read, so this fails the goal.
  - All identities in a pass before the parallel validation. The inputs of a
    new walk are known only while it runs. So such a pass would miss them,
    or read inputs that no view needs.
  - A reentrant mutex for the map. It gives only shared access, so the
    insert of a nested job needs a cell that the outer read still holds. The
    waits between keys also stay, so it fails the goal.
  - Compiles off the render pool, for example on a scoped thread. It removes
    only the nested jobs of a compile, and the waits between keys stay, so
    it fails the goal.
- **Wider fix:** F. No arena lock is then held during any identity read, for
  each caller of the arena.
- **Previous examples:** The comparison reuse probes read a current identity
  while they hold the `value` mutex of one probe, at
  `crates/mokly-compare/src/reuse_probes.rs:143` and `:170`, the pattern of
  D. `FilePolicy::check` holds its `decisions` mutex while `decide` reads the
  source tree, at `crates/mokly-graph/src/policy.rs:237-246`.
- **Related:**
  - `plans/follow-ups/rebuild-rehashes-unchanged-resources.md`: the same
    reads. Its options F and G make the identity read of a kept stylesheet a
    map lookup, so that read holds the lock only briefly. Neither item waits
    for the other.
  - `plans/follow-ups/serve-preparation-compresses-stylesheets.md`: its
    option B moves the first hash of each kept stylesheet into a digest
    read, which can run under the lock of this item. Neither item waits for
    the other.
  - `plans/follow-ups/large-react-head-validation-timing.md`: the same code,
    the arena of head validation facts. Its benchmark of Serve edits on the
    large React fixture can also time the wait of option E. Neither item
    waits for the other.
  - `plans/follow-ups/background-walk-records-from-kept-facts.md`: it names
    `crates/mokly-compare/src/reuse_budget.rs:41`, the bound that clears the
    arenas. That clear waits for each identity read that runs. Neither item
    waits for the other.
  - `plans/follow-ups/same-route-waits-hold-workers.md`: the same kind of
    wait. Under D here, a worker waits for the read of another worker for
    the same key. Neither item waits for the other.
  - `plans/follow-ups/stylesheet-rebuild-cache-insert-untested.md`: the same
    rebuild call, at `crates/mokly-graph/src/evaluation.rs:36`, which a
    worker here can run while it holds the `inputs` lock. That item tests the
    render cache insert after the call. Neither item waits for the other.
- **Recommendation:** B. It is the smallest change that ends the waits
  between keys and the reentry on the `inputs` lock. Any nested route job can
  reach that reentry. F best protects the codebase, because it holds no arena
  lock during any read.
- **Action:** fix after merge, apply B, because the same lock code is on
  `origin/main`, outside the files of the branch that found it. When B lands,
  record F as its own follow-up item.
