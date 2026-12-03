# Rejected link refreshes drop bundle reuse

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-30, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 4,
  finding 105. The root question and options D, E, and F come from the
  finding check of that finding.
- **Location:**
  - `crates/mokly-render/src/bundle.rs`, `describe`, the link refresh at
    line 106 to line 125. It builds a refreshed `BundleState` and calls
    `bundle_attempt::remember` before catalogue validation.
  - `crates/mokly-render/src/bundle.rs`, `describe`, the full `bundle` path
    from line 199 to line 236. It builds another state for a generation
    whose lease is live, and it remembers that state too.
  - `crates/mokly-render/src/bundle.rs:32` to line 49, `BundleState`.
  - `crates/mokly-render/src/bundle_attempt.rs:88` to line 105, `existing`,
    the lookup by generation, and `remember`, which points both weak lookup
    entries at the new state.
  - `crates/mokly-render/src/leases.rs:33` to line 71, `BundleLease` and
    `BundleLeases`, the lease that all states of one generation share.
  - `crates/mokly-catalogue/src/preparation.rs:265`, in `Builder::validate`,
    which `Builder::prepare` runs. There validation rejects a catalogue with
    issues.
  - `crates/mokly-render/tests/integration/storybook_cache_tests.rs`, the
    test `a_rejected_storybook_link_refresh_preserves_the_live_class_maps`.
- **Reason:** The active catalogue still renders right, and the fix changes
  who owns the cached render state, which needs its own branch.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **Generation:** A compiled JavaScript bundle that a Node sidecar
    evaluates and reuses, named by an ID.
  - **Bundle state:** `BundleState`, the core record of one catalogue's use
    of a generation. It holds the lease, the render inputs, the Storybook
    entries, and the definitions.
  - **Weak lookup:** `Runtime::bundles`, which maps the settings key of
    `bundle_inputs::cache_key` and `generation:{id}` to weak references of
    bundle states.
  - **Link refresh:** A rebuild in which only the `stories` entries of
    `main.*` changed. Mokly keeps the evaluated JavaScript and sends only a
    new `describe` with the new entries.
  - **Live lease:** A `BundleLease` that a catalogue still holds, which
    keeps its generation loaded in the pool through an epoch number and
    records its class-map digest.
- **Background:**
  - An entry of the weak lookup expires when the last owner drops its
    state.
  - `describe` in `bundle.rs` first looks in the weak lookup for states
    with the same settings key. When one of them has the same class-map
    digest, `describe` reuses its generation and sends no `bundle` request.
  - When the Storybook entries of that state differ, `describe` sends a
    sidecar `describe` with the new entries. It builds a refreshed state
    that shares the old lease, and it calls `remember` before catalogue
    validation. `remember` points both weak entries at the refreshed state.
  - Serve keeps the previous catalogue when validation rejects a rebuild,
    for example for invalid front matter in a Markdown document. The
    rejected catalogue drops the refreshed state, and both weak entries
    expire. The previous catalogue still holds its own state and the live
    lease.
  - The next attempt then finds no state, so it sends a `bundle` request.
    The sidecar checks its inputs and returns the same generation. The core
    finds the live lease and installs no class maps. `existing` finds no
    state either, so the core sends another sidecar `describe` and builds
    one more state.
  - The full `bundle` path also builds a new state when the returned
    generation has a live lease, and `remember` points both weak entries at
    it. A rejected catalogue drops that state in the same way.
  - The test `a_rejected_storybook_link_refresh_preserves_the_live_class_maps`
    rejects two link refreshes in a row. It checks the sidecar `describe`
    calls and the class-map installations, but not the `bundle` calls. So
    the extra `bundle` request of the second refresh passes it.
  - On 2026-11-30, the branch that found this item fixed a release race in
    `describe`. The pool now sets `already_described` of `results::Bundle`,
    in `crates/mokly-sidecar/src/results.rs`, when the replying process had
    already described the returned generation.
  - `describe` reads that flag when no live lease holds the returned
    generation. When the flag is set and the request key lacks the final
    class-map digest, it sends a second `bundle` request with that digest.
    So the core does not install new class maps under a generation that the
    replying process has already evaluated.
- **Problem:** A rejected link refresh removes the weak lookup entries of a
  generation that the previous catalogue still holds. The next attempt then
  pays for a `bundle` request and a sidecar `describe` that the live state
  could have served.
- **Impact if no action:** After a rejected link refresh, a later attempt
  pays for an extra sidecar request and its input checks. This happens when
  the previous catalogue holds the only reusable bundle. The rendered result
  stays right.
- **Root question:** How does Serve keep reusing the compiled JavaScript
  that a live catalogue holds when another attempt that shares it fails?
- **Options:**
  - **A.** Keep weak entries for all live bundle states, and select a
    surviving entry when the latest one expires. Cost: candidate
    bookkeeping. Effort: Medium.
  - **B.** Share one render state across the catalogue descriptions. Keep
    the Storybook definitions apart, so that a rejected description cannot
    replace the reusable render state. Assert zero extra `bundle` calls
    across the two rejected refreshes. Cost: the full `bundle` path still
    builds a second state. Effort: Medium.
  - **C.** Publish the reuse entry only after Serve accepts the catalogue.
    Cost: cache publication moves into the callers that accept catalogues.
    Effort: Large.
  - **D.** Do B at both places that build a state for a live generation.
    Effort: Medium.
    - Key the core lookup by generation. Register one render record for
      each live generation, only when no live record exists.
    - The refresh path and the full `bundle` path share that record.
    - Keep the Storybook entries and the definitions of each catalogue with
      that catalogue.
    - Keep the weak references and the release-race check. A record can
      expire before the pool records the release of its generation.
      `describe` must then still send the second `bundle` request.
    - In the test above, assert zero extra `bundle` calls across the two
      rejected refreshes.
    - Cost: a new record type, and the shared render inputs move from each
      catalogue's state to the record.
  - **E.** Add a separate sidecar request for the Storybook ids, so that a
    link refresh needs no new state. Cost: a new wire method with its
    generated types and protocol row. Effort: Large.
  - **F.** Keep the latest description of each live generation on its
    shared record. A later attempt with the same entries then reuses it
    without a sidecar `describe`, and the test then expects one `describe`.
    F can join D. Cost: each shared record keeps one more set of
    definitions. Effort: Small.
- **Left out:** Keep the newest state alive with a strong cache reference.
  It would keep rejected catalogues and extend their sidecar lifetimes.
- **Wider fix:** D. One render record for each live generation removes the
  copies that a failed attempt can drop, on both paths.
- **Previous examples:**
  - Commit `6ae96ed08` of 2026-11-19 kept the adopted watch plan for reuse
    across attempts with equal inputs.
  - Commit `a7513489f` of 2026-11-30 fixed a correctness case of the same
    refresh path. A dropped refreshed state let a later attempt install new
    class maps under a live generation. The commit added the shared live
    lease of `crates/mokly-render/src/leases.rs`.
- **Related:**
  - `plans/follow-ups/bundle-reply-resends-preparation.md`: the same reuse
    of a live generation, and the same release-race flag. That item changes
    when the pool clears the record that sets `already_described`. This
    item changes the core lookup that runs before `describe` reads the flag.
    Neither waits for the other.
  - `plans/follow-ups/serve-edit-salted-identities.md`: the same reuse of
    definitions by generation ID, through `bundle_attempt::existing`. The
    salt there gives each incomplete compilation a new ID, so that the core
    never reuses the definitions of an earlier generation for it. D here
    must keep that reuse keyed by the generation ID. Neither waits for the
    other.
- **Recommendation:** D. It keeps bundle reuse on both paths, removes the
  render-state copies, and asserts the missing `bundle` count. F can join it
  at small cost.
- **Action:** fix after merge, apply D, because the active catalogue still
  renders right and the fix changes who owns the cached render state.
