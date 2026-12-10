# Base views never reuse stored head documents

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-03, from branch
  `calummoore/conductive-skip-base-renders-research-u6oz`, item 4 of its
  research report. On 2026-12-03 the performance orchestrator, for Cal,
  chose fix after merge with option A, in the render store area.
- **Location:** `crates/mokly-graph/src/session_persistence.rs:33-59`,
  `crates/mokly-render/src/persistent_identity.rs:6-25`,
  `crates/mokly-render/src/graph.rs:270-281`,
  `packages/mokly/src/sidecar/bundle-recipe.ts:203-219`,
  `packages/mokly/src/sidecar/config-inputs.ts:118-133`,
  `packages/mokly/src/sidecar/physical-inputs.ts:87-95`,
  `docs/protocol/mokly-sidecar-recipes.md:12-17`, and
  `docs/protocol/mokly-render-store.md:57-62`. The line numbers are those of
  the working tree of the branch `calummoore/json-data-views-mm0d` on
  2026-12-09, after its merge of `main`.
- **Reason:** Option A waits for a user decision on a protocol rule, and the
  open branch `calummoore/remote-cache-feature-jkjb` changes the render store
  code now.

- **Terms:**
  - **Render store:** the disk store of complete rendered documents in the
    Mokly cache (`docs/protocol/mokly-render-store.md`). On `main` only Serve
    reads and writes it (`:15-17`).
  - **Store key:** the key of one stored document: its document key and the
    build identity of the Mokly build that rendered it.
  - **Persistence identity:** the code's name for the sidecar inputs of the
    build identity of a JavaScript document, as
    `docs/protocol/mokly-render-store.md`, section "Identity", calls them. It
    hashes the identity of the installed sidecar program and the metadata
    identity of one compilation
    (`crates/mokly-render/src/persistent_identity.rs:6-25`).
  - **Metadata identity:** the hash of the physical identity inputs of a
    compilation, each named by its path relative to the side's source root,
    with its digest or its absence
    (`packages/mokly/src/sidecar/bundle-recipe.ts:203-219`).
  - **Performance orchestrator:** the agent session that runs the official
    performance checks and merges for Cal, the maintainer of Mokly
    (`calummoore` on GitHub).
- **Background:**
  - `Session::stored_key` builds the store key of a JavaScript document from
    its document key, the identity of the native core build, and the
    generation's persistence identity
    (`crates/mokly-graph/src/session_persistence.rs:33-59`).
    `crates/mokly-render/src/graph.rs:270-281` passes that identity in.
  - The identity of the native core build keeps two builds at one Mokly
    version from sharing a document.
  - The identity of the installed sidecar program, the toolchain identity in
    the code, covers the real path and version of the Mokly package, the
    esbuild version, the Node version, and the digests of the package's
    `dist` files (`packages/mokly/src/sidecar/toolchain.ts:38-77`).
  - The contract shares stored documents one way, from the head to the
    base: "A head read never takes a document that the base stored. A base
    read of an equal key takes the stored head document first."
    (`docs/protocol/mokly-render-store.md:57-62`). Cal chose one-way sharing
    in Serve on 2026-12-05, answer A of item 1 of that day, and #746
    (`dd92c9bca`) wrote it on the page. Before, the page said that the two
    sides share a stored document when both keys are equal.
  - So the contract still wants a base read to take a stored head document
    under an equal store key. For a JavaScript document, the store key holds
    the persistence identity, and the sides never get equal identities. So a
    base read never takes a stored head JavaScript document. This item treats
    the gap as lost reuse, not as wrong output. The head part of the one-way
    rule is not built yet, under the status line of the page, and
    `plans/follow-ups/serve-head-reads-base-renders.md` builds it.
  - The decision at `docs/protocol/mokly-render-store.md:63-68` keeps the
    sidecar inputs in the identity, because a short list of inputs could serve
    an older document.
  - `docs/protocol/mokly-sidecar-recipes.md:12-17` lists the identity files:
    every `jsconfig.json` candidate, `extends` targets, workspace layout
    inputs, resolved peer manifests, and `tsconfig.json` and `package.json`
    candidates above the source root. "Each file counts by its path relative
    to the source root and by its content or its absence."
  - The candidate walk records `tsconfig.json` and `jsconfig.json` in every
    parent folder up to the file system root, also when they are absent, and
    stops only at a present candidate outside the source root
    (`packages/mokly/src/sidecar/config-inputs.ts:118-133`,
    `packages/mokly/src/sidecar/physical-inputs.ts:87-95`).
  - The base side compiles from its extraction in the cache namespace, the
    folder of the Mokly cache that holds the base extractions and installs of
    one repository. The extraction lies deeper in the file system than the
    checkout.
  - When the lockfile and the manifests of the base equal those of the
    working tree, the base resolves packages from the working `node_modules`
    (`docs/protocol/mokly-comparison-packages.md:17-20`).
  - The render input keys solved the same problem with a path mapper: a path
    under the working root becomes relative, and a path under the cache
    namespace gets the `cache:` prefix
    (`crates/mokly-render/src/render_environment.rs:51-101`). The persistence
    identity has no such mapping.
  - On 2026-12-01 Cal chose a remote render cache in stages, which the open
    branch builds. Its stage 1 lets `build` and `publish` read and write the
    render store. Its stage 2 lets a pull request's base side fetch the
    documents that a default-branch build rendered, through a cache exchange
    with a receiver such as Mokly Cloud.
  - Conductive is the repository `Firna-AI/conductive`, a large Mokly
    catalogue that the team uses to measure build time.
  - Measured on 2026-12-03 with a research patch that dumps the identity:
    - Conductive pull request #709 (head `fa86dd8b1`, base `9d94cdcc`), two
      cold builds: head
      `c97aab098bc7960f496f3aab24a4d092852b7991139ad9fcf485290179c3a2d5`, base
      `d4ba96f9ed93a8a4a4bea07544dd0451a10962f9a8e78e3ad671da21262095e8`. Each
      side gave the same value in both builds.
    - `examples/basic` with `--base HEAD`, so with identical sources: head
      `84eeaed707ce0b89557a76f6f1e5be7b4d0b6b12d32285114e0797c4ec141d70`, base
      `165f2bd6b99093a2d37c16fb1e97bb37ef542646c4167c7ad2a857b054cfd064`.
    - Guess, from a read of the code, for the two causes: files outside the
      extraction, such as the working `node_modules`, get paths relative to the
      extraction, and the deeper extraction records more absent candidates
      above its source root.
- **Problem:** The persistence identity differs between the sides, also for
  identical sources, so a base read never takes a stored head JavaScript
  document, as the one-way rule of the render store page wants. The
  research patch of 2026-12-03 found different head and base values on
  Conductive pull request #709 and on `examples/basic` with `--base HEAD`.
- **Impact if no action:** A base view never gets a store hit from a head
  render, in Serve today, and in `build` and `publish` with stage 1. With
  stage 2, a pull request's base side never gets the documents that the
  default-branch build rendered for its base commit as its head. Guess: that
  is the largest base gain that the store can give.
- **Root question:** How should a base view reuse a stored document that a
  head render with equal inputs wrote?
- **Options:**
  - **A.** Name each identity input independently of the side. A file inside
    the source root keeps its relative path. A file under the working root,
    such as a file of the working `node_modules`, is named relative to the
    working root, and a file in the cache namespace gets the `cache:` prefix,
    as the render environment names its paths. Absent candidates above the
    source root leave the identity, so the depth of the folder does not count,
    while a present candidate still counts by its content. Add a test that
    builds identical sources on both sides and expects one persistence
    identity. It changes the rule of `docs/protocol/mokly-sidecar-recipes.md:16-17`
    that each file counts by its path relative to the source root and by its
    absence. That change needs no user decision, as the performance
    orchestrator found on 2026-12-03: for a fixed source root, a file that
    appears, changes, or disappears above the root still adds, changes, or
    removes its record, so the identity still changes in every case that the
    rule protects. Only the encoding of absence changes, and it lets two roots
    with no such file above them get one identity. On 2026-12-03 a check of
    this item found that the change still needs the user. The performance
    orchestrator is an agent, so its finding is not a user decision. The fix
    updates `docs/protocol/mokly-sidecar-recipes.md:12-17` in the same change.
    Effort: Medium.
- **Left out:**
  - Change nothing: it fails the goal.
  - Drop the sidecar inputs from the store key: it fails the goal, because a
    stored document could then come from other compilation inputs, as the
    decision at `docs/protocol/mokly-render-store.md:63-68` says.
  - Stop the candidate walk at the repository root on both sides: it hides
    a present `tsconfig.json` above the checkout, which the identity covers
    on purpose.
  - Keep the identities per side and add a lookup alias between equal
    identity inputs: A is better on every point, with one naming rule instead
    of a second lookup.
- **Wider fix:** A. One naming rule then serves both the render input keys and
  the store identity.
- **Previous examples:** The render environment path mapper
  (`crates/mokly-render/src/render_environment.rs:51-101`) made the render
  input keys side-independent. `plans/follow-ups/fallback-keys-checkout-folder.md`
  records the same class for the whole-bundle fallback key.
- **Related:**
  - `plans/follow-ups/fallback-keys-checkout-folder.md`: the same class, a
    key that holds physical paths, and the same compilation identity code in
    `packages/mokly/src/sidecar/bundle-recipe.ts`. Neither item waits for
    the other.
  - `plans/follow-ups/serve-edit-salted-identities.md`: the same identity code
    in `packages/mokly/src/sidecar/bundle-recipe.ts` and
    `crates/mokly-render/src/persistent_identity.rs`. Neither item waits for
    the other.
  - `plans/follow-ups/jsconfig-resolution-input.md`: its options change the
    set of identity inputs that option A names. Neither item waits for the
    other.
  - `plans/follow-ups/unchanged-uncaptured-views-render-base.md`: a shared
    cost in Serve. There, the base read of an uncaptured view renders when
    the render cache and the render store miss. With option A here, a base
    view whose document key and identity inputs equal those of a head render
    can take that stored document. Neither item waits for the other.
  - `plans/follow-ups/serve-head-reads-base-renders.md`: the same store
    rule. Until that item lands, a head cache miss in Serve can read a
    document that the base stored under an equal key, against the one-way
    rule of 2026-12-05, and option A here widens that to JavaScript
    documents. Option A there gives base documents a side part in the store
    key, so the change that lands second keeps the one-way rule for both
    kinds of documents.
- **Recommendation:** A. Only it lets a stored head document serve an equal
  base view.
- **Action:** ask the user, because option A changes the rule of
  `docs/protocol/mokly-sidecar-recipes.md:16-17` that each file counts by its
  path relative to the source root and by its absence, and no recorded user
  decision covers that change.
