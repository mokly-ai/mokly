# Store keys depend on the checkout path

- **Severity:** Medium. **Effort:** Large. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from round 1 of the review of the branch
  `calummoore/remote-cache-feature-jkjb`, stage 1 of the remote render cache,
  finding 52.
- **Location:**
  - `packages/mokly/src/sidecar/bundle-recipe.ts:235`, `metadataIdentity`,
    which names each input by its path relative to the source root.
  - `packages/mokly/src/sidecar/resolution-evidence.ts:93`,
    `ResolutionEvidence.peers`, which records each resolved peer manifest.
  - `packages/mokly/src/sidecar/module-paths.ts:113` and line 128,
    `ModulePaths.name` and `ModulePaths.metadataName`, the logical names of
    the render input keys.
  - `packages/mokly/src/sidecar/toolchain.ts:38-51`, `computeIdentity`, which
    hashes the real path of the Mokly package into the toolchain identity.
  - `crates/mokly-graph/src/session_persistence.rs:63`,
    `Session::stored_key`, which adds `metadataIdentity` to the store key.
  - `docs/protocol/mokly-sidecar-recipes.md`, section "Compiled Recipe".
  - `docs/protocol/mokly-render-store.md`, section "Identity", and
    `docs/protocol/mokly-render-cache-exchange.md`, section "Lookup".
- **Reason:** The recommended option changes a rule of the recipe page, that
  each file counts by its path relative to the source root.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Head and base:** the head is the checked-out catalogue that a command
    builds. The base is the earlier commit that the command compares with the
    head, which Mokly extracts under its source cache.
  - **Store key:** the key of one stored document: its document key and the
    build identity of the Mokly build that rendered it.
  - **Render input key:** the key of the render inputs of one entry module,
    such as its module closure. The document key of each view of that module,
    published as `documentKey`, uses it.
  - **`metadataIdentity`:** the SHA-256 digest of the compilation inputs that
    no render input key covers, such as `jsconfig.json` candidates, `extends`
    targets, resolved peer manifests, and configuration files above the source
    root.
  - **Exchange:** the open render cache exchange of stage 2, through which
    `mokly publish` fetches stored documents from a receiver, such as Mokly
    Cloud, by their store keys.
- **Background:**
  - The store key of a JavaScript document holds the toolchain identity and
    `metadataIdentity` of its generation (`Session::stored_key`). The exchange
    looks up documents by these same store keys.
  - `metadataIdentity` hashes each input file by its path relative to the
    source root and by its content or its absence. The recipe page states
    this rule: "Each file counts by its path relative to the source root".
  - The inputs include the `tsconfig.json` and `package.json` candidates above
    the source root, also the absent ones, and each resolved peer manifest.
  - The user decision of 2026-12-01 lets a pull request build read the part
    of the Mokly Cloud cache that default-branch builds write, so that it
    reuses work on both sides. A default-branch cloud build has no base, so it
    stores only head renders of the checkout at `/workspace/repo`
    (`crates/mkc-publications/src/build_scheduler.rs:113`).
  - A pull request build renders its base from an extraction under the
    source cache, a deeper path. When neither root has an ancestor
    configuration file, the extraction still lists more absent candidates
    above its root. So the two `metadataIdentity` values differ for the same
    JavaScript view.
  - The peer manifests have the same cause. When a base shares the head
    installation, its resolved peer manifest lies under the checkout.
    `metadataIdentity` then names it relative to the extraction, such as
    `../../…/workspace/repo/node_modules/react-dom/package.json`. So the base
    keys of a React catalogue differ even at equal depths.
  - The same naming stops the base side of one `build --base` or
    `publish --base` from reading the stored JavaScript documents of its
    head. The document keys are equal, but the `metadataIdentity` values
    differ. When a head render leaves the in-memory render cache of the
    process, the base view renders again.
  - The render input keys already use logical names, which hold no checkout
    path. `ModulePaths.name` gives them, for example for the React manifests
    at `bundle-recipe.ts:170` and line 178. `ModulePaths.metadataName` gives
    them for the resolution inputs, at
    `packages/mokly/src/sidecar/resolution-inputs.ts:76`, `:82`, `:87`, and
    `:98`.
  - A base with its own installation keeps other document keys, because the
    render environment names its roots as `cache:` paths
    (`crates/mokly-render/README.md:71-76`). The test
    `a_base_with_its_own_installation_shares_no_javascript_render` in
    `crates/mokly-render/tests/integration/side_reuse_tests.rs` covers it. So
    under every option, a pull request that changes its lockfile still
    renders its whole JavaScript base.
  - The toolchain identity keeps the real path of the Mokly package
    (`docs/protocol/mokly-sidecar-recipes.md`, "Reuse And Identity", and
    `computeIdentity` in `packages/mokly/src/sidecar/toolchain.ts`). No option
    changes it. Cloud builds share it, because they all run at
    `/workspace/repo`. A computer with the Mokly package at another path,
    such as a CI runner, gets other store keys under every option.
  - Nobody ran this case. The mismatch comes from a read of the code at
    `d50477642`.
- **Problem:** A checkout and an extraction of one commit give different store
  keys for the same JavaScript view. The cause is that `metadataIdentity`
  names its inputs by their paths relative to the source root. So a pull
  request base misses the documents that the default branch stored, and a
  `--base` command misses the stored documents of its own head.
- **Impact if no action:** A pull request build can render its whole
  JavaScript base again, although a default-branch build already cached that
  exact revision. The remote cache then saves only head renders.
- **Root question:** How does the store key name the compilation inputs of a
  JavaScript view, so that a checkout and an extraction of one commit give
  equal keys, and an input that can change the output moves the key?
- **Options:**
  - **A.** State that this reuse needs equal source layouts. The key stays
    as it is, and a pull request still pays for its base renders. Effort:
    Small.
  - **B.** Give the exchange a separate key, built from equivalent
    compilation inputs. Each local document then needs a map to that key. The
    entry header, the lookup, and the commit carry the exchange key in place
    of the store key. The local store keeps its mismatch. Effort: Large.
  - **C.** Use one identity for local and remote reuse that compares the same
    effective compilation inputs in a checkout and in an extraction. Name each
    input with the logical names of `ModulePaths.name`, as the render input
    keys do. Give the candidates above the source root one record that does
    not depend on the depth of the root. The peer manifests then match too.
    Leave a view out of reuse when its inputs cannot be compared safely. Test
    equal builds and changed ancestor inputs. Build it in the milestone that
    adds the exchange to `mokly publish`, Milestone 5 of
    `plans/remote-render-cache.md`. The stage 2 pull request deletes that
    plan, so after that merge, build it in a change of its own. Effort:
    Large.
  - **D.** Move the inputs of `metadataIdentity` into the render input keys,
    with the same logical names and the same depth-free record. The store key
    is then the document key with the native and toolchain identities. Cost:
    the published `documentKey` and `deploymentId` move when a `jsconfig.json`
    candidate, an `extends` target, a peer manifest, or a `tsconfig.json` or
    `package.json` candidate above the source root changes. Unless each input
    belongs only to its closures, every JavaScript document key of the side
    moves. It also changes the build identity decision of
    `docs/protocol/mokly-render-store.md`, "Identity", lines 68 to 73: the
    build identity reuses the toolchain identity and the compilation evidence
    of the recipe rules, and adds the native core build. Under D, the
    compilation evidence leaves the build identity. Effort: Large.
- **Left out:**
  - Leaving all ancestor metadata out of the key, because a change of an
    ancestor configuration that changes the output would then still hit.
  - Compiling the base with the ancestor chain of the head. It fails the goal
    alone, because the names stay relative to the extraction root and the
    peer manifests still differ.
  - A second key that default-branch builds upload in the extraction layout.
    It binds cloud keys to one cache layout: each default-branch build must
    compute the key as if its checkout were at the extraction path of a later
    pull request build. B gives a second key without that layout.
  - A map from one key to another in the receiver, because a receiver holds
    only opaque digests and no sources.
- **Wider fix:** C. One logical naming rule then covers every input of
  `metadataIdentity`, the peer manifests included, for both the local store
  and the exchange. The toolchain identity keeps the real path of the Mokly
  package under every option, so no option makes keys equal on computers with
  other paths.
- **Previous examples:**
  - Commit `3378cb3ba` (2026-11-01) removed the checkout folder from the keys
    of the render environment.
  - `plans/follow-ups/fallback-keys-checkout-folder.md` records a fallback key
    that still depends on the checkout folder.
- **Related:**
  - `plans/follow-ups/fallback-keys-checkout-folder.md`: the same class, a key
    that depends on where the checkout is.
  - `plans/follow-ups/unchanged-uncaptured-views-render-base.md`: the same
    base renders. Under A or B, a base view whose document key equals that of
    its head still renders, because the store keys differ. C and D remove that
    render.
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: the other
    renders of one view more than once in one `build` or `publish`.
  - `plans/follow-ups/render-cache-downloads-cost-egress.md`: work that waits
    for the answer. Under A, a first pull request build fetches almost no
    JavaScript base document from the default scope, which changes the bytes
    that a build fetches.
  - `plans/follow-ups/render-cache-entry-encryption.md`: under B, a remote
    entry carries an exchange key, so the entry key of its option D comes
    from that key.
  - `plans/follow-ups/jsconfig-resolution-input.md`: options that conflict.
    Its options A and B move `jsconfig.json` files and `extends` targets into
    the render input keys. Option D here moves every input of
    `metadataIdentity` there, the absent candidates and the peer manifests
    included. Its Left out rejects a move of the absent candidates and the
    peer manifests into the metadata inputs, which feed the render input keys
    and the watch. They would then move render input keys and start rebuilds
    for unrelated files.
  - `plans/follow-ups/package-tsconfig-extends-reuse.md`: the same inputs. Its
    option B records absolute `extends` targets, and its options F and G also
    record package-name targets. Each `extends` target that the sidecar reads
    enters `metadataIdentity`. Under C here, each such target needs a logical
    name. An absolute target outside the source root and the dependency roots
    has none, so C leaves its views out of reuse.
- **Recommendation:** C. Unlike B, it fixes both the local store and the
  exchange, and unlike D, it keeps the published document keys.
- **Action:** ask the user, because C changes the rule of
  `docs/protocol/mokly-sidecar-recipes.md`, "Compiled Recipe", that each file
  counts by its path relative to the source root.
