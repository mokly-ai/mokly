# Fallback keys still depend on checkout folders

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-01, from review round 1, finding 1, of the branch
  `conductor/rust-rebuild-133-folder-keys`. The final call split the
  finding: that branch applied option D, and this item holds option A.
- **Location:** `crates/mokly-graph/src/render_inputs.rs`,
  `crates/mokly-graph/src/render_preparation.rs` (`exporters`),
  `crates/mokly-render/src/graph.rs`,
  `packages/mokly/src/sidecar/bundle-recipe.ts`,
  `crates/mokly-graph/src/graph.rs`, `crates/mokly-render/src/side.rs`,
  `docs/protocol/mokly-sidecar.md`, the status line of
  `docs/protocol/mokly-shell-delivery.md`, and
  [Document keys](../../docs/protocol/mokly-shell-delivery.md#document-keys).
  Most line numbers below are those of the working tree of the branch
  `calummoore/mokly-config-parts-jx9q` on 2026-12-08.
- **Reason:** A linked preview is a rare setup, and option A changes graph
  identity code outside the diff of the branch that found it.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Document key:** `documentKey`, the input hash of one catalogue document
    in the index, so it also changes the `deploymentId` of a build.
  - **Render input key:** the key of one entry module over its imports, the
    renderer or preview, and the side's bundle environment.
  - **Fallback key:** the whole-bundle key that a module without its own
    render input key uses.
  - **Generation id:** the sidecar's id of one evaluated JavaScript bundle,
    which a render request names to select its side's bundle.
  - **Storybook preview:** the selected `preview.*` module of the Storybook
    folder of a part, one product of the configuration. The default folder
    is `.storybook` in the part's base folder, when that folder exists.
    Option E of 2026-12-03 moved the `storybook` field from each root to the
    part, and answer A of the decision on the default Storybook
    folder of a part, on 2026-12-04, set that default.
- **Background:**
  - Item 133 of the Rust rebuild made document keys independent of the
    checkout folder. On 2026-10-28 the coordinator chose its option B,
    refined, for Cal: write every absolute path in the render environment
    digest relative to the working repository root, or by its base cache
    identity. The root `package.json` stays an input, under decision 3 B of
    PR #227 of 2026-10-27: each key holds the resolution files on the
    directory chains of its closure modules.
  - Commit `3378cb3ba` applied that choice in
    `crates/mokly-render/src/render_environment.rs`. It changed only the
    bundle environment in `render_environment.rs`, at lines 144-150 of
    `derive`. The fallback key still uses physical paths.
  - [Document keys](../../docs/protocol/mokly-shell-delivery.md#document-keys)
    states the requirement. The
    folder of the checkout is not an input of `documentKey`. Two checkouts
    of one commit with equal installed dependencies give equal document
    keys, and their builds give the same `deploymentId`. The status line of
    that page links this item.
  - `RenderKeys::build` at `crates/mokly-graph/src/render_inputs.rs:75` gives
    each entry module its own render input key. `Prepared::exporters` at
    `crates/mokly-graph/src/render_preparation.rs:149-162` skips a stories file
    when the module graph does not name its folder's selected preview. It also
    skips other entry modules when the graph does not name the configured
    renderer. These modules use the fallback key, as
    `docs/protocol/mokly-watch.md:121-125`
    ([Invalidation Through The Render Graph](../../docs/protocol/mokly-watch.md#invalidation-through-the-render-graph):
    "When the module graph does not name ...") requires.
  - `preview_candidates` at `render_inputs.rs:18` derives the ten candidates
    of each folder in Storybook's extension order. `bundle-recipe.ts:120-125`
    records the present and absent candidates. `resolution` at
    `crates/mokly-render/src/render_environment.rs:238-259` drops a folder's
    digests only when the graph names its selected preview. The module graph
    names each module by its real path. When `.storybook` is a symbolic link
    to the in-repository folder `storybook`, the graph names
    `storybook/preview.tsx`. The preview is unnamed for the `.storybook`
    folder. The real-sidecar test
    `an_edit_to_a_linked_preview_moves_only_the_story_keys`, at
    `crates/mokly-render/tests/integration/key_fallback_tests.rs:58`, builds
    this setup.
  - When this item was added, a renderer configured through a symbolic-link
    directory, such as `link/renderer.tsx`, was also unnamed. Then every
    entry module that is not a stories file used the fallback key. The fix
    of the linked-renderer item, which the **Related** line names, removed
    that trigger. Configuration load now names the configured renderer and
    PostCSS module by the repository-relative path of the file that the
    configured path reaches through symbolic links. The module graph names a
    linked renderer by that path, so a linked renderer no longer sends entry
    modules to the fallback key.
  - `crates/mokly-render/src/graph.rs:190-202` builds the fallback
    key from `generation.id`, the class maps digest, and the binding table.
    Under the Vite adapter, lines 198-201 also add `generation.environment`,
    the bundle environment digest.
    Lines 202-205 pass its fingerprint to the render-key builder.
  - `generationId`, at `packages/mokly/src/sidecar/compiled.ts:38-46`, hashes
    the compilation identity and the evaluation digest. The compilation
    identity, at `packages/mokly/src/sidecar/bundle-recipe.ts:187-203`, hashes
    `params.sourceRoot`, the dependency roots, and the
    repository roots. These are physical paths.
  - The live generation key also hashes `RenderKeys::fallback` at
    `crates/mokly-graph/src/graph.rs:268-270`. Decision 5 A of PR #227,
    2026-10-27, keeps the bundle fingerprint in the live generation, so that
    the shell and the Changes identity keep their behaviour. Only Serve has
    a live generation. A static build has no `live` field.
  - The side identity, at `crates/mokly-render/src/side.rs:124-136`,
    is `head` for the head and the base commit for a base. Neither depends
    on the folder. `docs/protocol/mokly-sidecar.md:100` says that the
    whole-bundle key contains the generation id, so it differs on each side.
    Render input keys hold no side marker. The decision at
    `docs/protocol/mokly-build-pass.md:94-97` is that render sharing in a
    build with Changes goes one way, from the head to the base, and it
    rejects a side marker in every key. Serve shares equal keys in both
    directions.
  - The two-folder probe of 2026-11-01 built `examples/basic` with
    `build --no-changes`. 0 of 594 key records differed, and the two
    `deploymentId` values were equal. That catalogue has no linked preview
    or renderer.
  - The checkout-equality test
    `equal_catalogues_in_two_checkout_folders_share_render_input_keys`, at
    `crates/mokly-render/tests/integration/render_key_tests.rs:14`, uses the
    `tests/fixtures/render-keys` fixture with an ordinary `.storybook`
    folder. So no test covers the linked case.
  - The review found the problem by a read of the code. Nobody reproduced
    it at run time.
- **Problem:** A module that uses the fallback key gets a document key that
  holds the generation id, and that id hashes the physical source root. Two
  checkouts of one commit with a linked preview therefore publish different
  story document keys and different `deploymentId` values. Every other
  module that uses the fallback key has the same folder dependency, such as
  an entry module when the module graph does not name the configured
  renderer.
- **Impact if no action:** Equivalent checkouts with a linked preview keep
  different document keys and `deploymentId` values. The folder rule of
  `docs/protocol/mokly-shell-delivery.md` stays unimplemented for them, and
  the status line of that page keeps its link to this item.
- **Root question:** How does every published document key, and so the
  `deploymentId`, leave out the checkout folder, also when the module graph
  does not name the renderer or the preview, while each key still moves with
  every input that can change the render?
- **Options:**
  - **A.** Give every fallback consumer one folder-independent content key
    in Rust. Keep all module and manifest inputs, the normalized
    installation identities, the class maps, and the bindings. Under the Vite
    adapter, also keep the bundle environment digest. Keep the
    generation ids for worker isolation. Extend the checkout-equality test
    with the linked-preview setup of `key_fallback_tests.rs:58`. Align the
    fallback sentence of `crates/mokly-render/README.md:99-101`.
    Remove the status line of `docs/protocol/mokly-shell-delivery.md:3`,
    whose only link names this item. The clause about
    `plans/follow-ups/receiver-read-model-validation.md` stands in the
    status line of `docs/protocol/mokly-entry-details.md` since
    2026-12-01, when the smaller catalogue JSON branch stated index 10 and
    entry detail 5 in the protocol docs, and it stays there.
    Effort: Medium. Keep the link-only read rule and the three conditions
    from the finding check:
    - Leave out the loaded `stories` entries of a link-only read of
      `main.*`, so that adding `url` to a part moves no key. Since
      #664, `e7631becf` of 2026-12-03, those entries travel with `describe` and stay out of
      the bundle request.
      - `main.*` is the main configuration file of a Storybook folder.
      - `url` is the setting of a part's `storybook` object that gives the
        address of the project's Storybook. Option E of 2026-12-03 moved it,
        with the `storybook` field, from each root to the part.
      - A link-only read loads `main.*` for a part with `url` whose roots
        all set their directory with `dir`, only because the part gives
        `url`. The read gives the titles of the Storybook ids, under
        `docs/protocol/mokly-storybook-main.md:33-38`
        ([Reads Before Discovery](../../docs/protocol/mokly-storybook-main.md#reads-before-discovery):
        "For a part with `url`, the `stories` ...").
      - `describe` is the sidecar request that lists the definitions of a
        generation. Only its parameters carry the entries, as
        `storybookEntries`.
    - Change only the whole-bundle key that document and fragment keys use.
      The live generation at `crates/mokly-graph/src/graph.rs:268-270` keeps the
      bundle fingerprint, under decision 5 A of PR #227.
    - Keep a folder-independent side identity in the new key: `head`, or the
      base commit, from `crates/mokly-render/src/side.rs:124-136`. Without it,
      equal content can match across sides. That is a behaviour change that
      needs the user.
    - Rewrite `docs/protocol/mokly-sidecar.md:100`. It says that the
      whole-bundle key contains the generation id and so differs on each
      side.
  - **B.** Make the sidecar's compilation identity folder-independent, with
    a separate identity for each live evaluation. Update its consumers, its
    tests, and its identity contract. This reaches more cache and worker
    lifetime code. It also revisits option C of item 133, a
    folder-independent bundle identity. Effort: Large.
  - **C.** Name a linked renderer or preview by the module that the graph
    holds. The sidecar reports the module-graph names of the renderer and
    the selected preview from `packages/mokly/src/sidecar/bundle-entry.ts`.
    `RenderKeys::build` keys their closures under those names. This needs a
    new bundle result field on both sides of the sidecar boundary, new text
    for `docs/protocol/mokly-watch.md:121-125`
    ([Invalidation Through The Render Graph](../../docs/protocol/mokly-watch.md#invalidation-through-the-render-graph):
    "When the module graph does not name ..."), and new fallback tests. The
    fallback key stays folder-dependent for any later unnamed case.
    Configuration load already names a linked renderer by its resolved path,
    so only the preview still needs this name. Effort: Medium.
  - **D.** Defer the fix. In the branch that found it, add this item and one
    status line below the title of `docs/protocol/mokly-shell-delivery.md`
    that links it. The page keeps the folder rule as the intended behaviour.
    Text only. It pairs with A, B, or C. That branch applied D on
    2026-11-01. Effort: Small.
- **Left out:**
  - Remove the fallback. It breaks the rule of
    `docs/protocol/mokly-watch.md:121-125`
    ([Invalidation Through The Render Graph](../../docs/protocol/mokly-watch.md#invalidation-through-the-render-graph):
    "When the module graph does not name ..."), and the keys would miss inputs
    that can change the render.
  - Narrow the folder rule of `docs/protocol/mokly-shell-delivery.md`. It
    fails the goal of item 133. The rule stays as the intended behaviour,
    with the status line that D gives.
  - Warn about a linked `.storybook`. The keys stay folder-dependent.
  - Publish a separate `documentKey` beside the node key in
    `crates/mokly-graph/src/planning.rs`. It needs the same content key as
    A, and it can drift from the node key.
- **Wider fix:** A. Build it so that `RenderKeys::build` derives the
  whole-bundle key from the folder-independent fields of `RenderInputs`,
  not from a `NodeKey` that the caller passes in. One content key for every
  fallback consumer then separates the published identity from the
  physical worker identity.
- **Previous examples:** Commit `9ce75853`, PR #227, separated ordinary
  document keys from the bundle identity. Commit `c92c1a7f`, PR #235, kept
  the whole-bundle fallback for linked previews and added the real-sidecar
  test above. Commit `3378cb3ba` made the bundle environment
  folder-independent. No later commit removes the folder from the fallback
  key.
- **Related:**
  - [linked-renderer-stylesheet-root.md at its last version on `main`](https://github.com/mokly-ai/mokly/blob/337e619f20d76d3df11b00d5df4172ba8649d7f9/plans/follow-ups/linked-renderer-stylesheet-root.md)
    had the same cause for a linked renderer: the module graph names the
    real path, not the configured link path. Its fix applied its option C:
    configuration load gives every configured module path, the renderer and
    the PostCSS module, one resolved form. That fix removed the renderer
    trigger of this fallback. It covers neither the linked preview nor the
    folder in the fallback key, so this item stays open.
  - [serve-edit-salted-identities.md](./serve-edit-salted-identities.md): the
    same code, the bundle identity of the sidecar. That item covers the random
    runtime key that a Serve edit compile adds to the generation id. This item
    removes the checkout folder from document keys. Each item can merge alone.
  - `plans/follow-ups/vite-output-two-checkouts.md`: the same class. Its
    option D builds one Vite Storybook fixture in two folders and compares
    every generated file. It catches the case of this item only when that
    fixture links its Storybook preview folder.
  - `plans/follow-ups/side-specific-render-store-identity.md`: the same class,
    an identity that holds physical paths, in the same compilation identity
    code of `packages/mokly/src/sidecar/bundle-recipe.ts`. Neither item waits
    for the other.
  - `plans/follow-ups/mockup-determinism-rebuilds-in-same-checkout.md`: work
    that depends on this item. Its option D needs document keys that do not
    depend on the checkout folder. The fallback key of this item is the case
    that remains for D.
  - `plans/follow-ups/entry-changes-move-every-javascript-key.md`: the same
    class, a document key that differs between the sides although the output
    is equal. A view on the fallback key holds the generation id of its side,
    so a build with Changes renders it on both sides. Option A here keeps a
    side identity in the new key, so that stays true. Neither item waits for
    the other.
  - `plans/follow-ups/serve-head-reads-base-renders.md`: the same sharing
    rule. It asks for the one-way sharing of builds in Serve, so that a
    head read never takes a base render under an equal key. Option A here
    keeps a side identity in the new fallback key. Neither item waits for
    the other.
  - [receiver-read-model-validation.md](./receiver-read-model-validation.md):
    a former shared status line. Until 2026-12-01, when the smaller
    catalogue JSON branch stated index 10 and entry detail 5 in the protocol
    docs, the status line of `docs/protocol/mokly-shell-delivery.md` named both items.
    Now that line links only this item, and the status line of
    `docs/protocol/mokly-entry-details.md` links only that item. So option A
    here and step 9 there edit different lines. Neither item waits for the
    other.
  - [base-folder-outside-repository.md](./base-folder-outside-repository.md):
    a weak link, the same class. A base folder outside `repoRoot` gives
    absolute folder strings, so render keys of that setup depend on the
    checkout path. Neither item waits for the other.
- **Recommendation:** A, with the three conditions. It is the only Medium
  option that removes the folder from the fallback key for every trigger. B
  is wider but Large, and C leaves any later unnamed case folder-dependent.
- **Action:** fix after merge, apply A, because the linked setup is rare
  and A changes graph identity code outside the diff of item 133.
- **Done when:** Two checkouts of one commit with a linked Storybook preview
  give equal document keys and an equal `deploymentId`. The branch that fixes
  this item also removes the status line of
  `docs/protocol/mokly-shell-delivery.md`, whose only link names this item.
  The status line of `docs/protocol/mokly-entry-details.md` keeps its clause
  about `plans/follow-ups/receiver-read-model-validation.md`.
