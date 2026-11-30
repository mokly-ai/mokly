# Link-only `main.*` reads contradict the Node-free rule

- **Severity:** High. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-11-28, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 1,
  finding 6, with the options C and D and the seven more places of its
  finding check. On 2026-11-29 review round 2 of the same branch added the
  new problem 1 of the check of finding 59, the evaluation digest.
- **Location:**
  - `docs/protocol/mokly-root-discovery.md:153`, section "Roots From
    `main.*`", the rule that a root with `dir` keeps discovery free of Node.
  - `docs/protocol/mokly-sidecar.md:205`, the `mainError` rule of
    `readStorybook`, and line 238.
  - `docs/protocol/mokly-watch-runtime.md:37`, section "Configuration
    Changes".
  - `docs/protocol/mokly-storybook.md:70`, section "Storybook Folders".
  - `docs/protocol/mokly-configuration.md:14`, `docs/protocol/mokly-watch.md:13`,
    `docs/protocol/mokly-sidecar-pool.md:12`,
    `docs/protocol/mokly-base-preparation.md:18`,
    `docs/protocol/mokly-eager-base-preparation.md:23` and `:67`, and
    `crates/mokly-cli/README.md:243`, `:269`, and `:478`.
  - `packages/mokly/src/generated/sidecar/ReadStorybookParams.ts`,
    `ReadStorybookReply.ts`, and `ReadStorybookResult.ts`, the generated
    types of `readStorybook`.
  - `crates/mokly-catalogue/src/storybook_roots.rs:80`, `reads_storybook`.
  - `crates/mokly-cli/src/changes_base_sources.rs:122` and `:177`.
  - `packages/mokly/src/sidecar/storybook-main.ts:50` and `:80`, where an
    optional read skips `mainError`.
  - `crates/mokly-render/src/bundle.rs:114` to line 120, where `describe` puts
    the digest of the loaded main files into `params.evaluation`, and
    `crates/mokly-render/src/bundle_inputs.rs:110`, `storybook_main_key`,
    which makes that digest.
  - `packages/mokly/src/sidecar/compiled.ts:35`, `generationId`, and
    `crates/mokly-render/src/graph.rs:179`, where the whole-bundle key hashes
    the generation id.
  - `packages/mokly/src/sidecar/story-reader.ts:74`, where the story ids read
    the loaded main files of the bundle request.
- **Reason:** The recommended option narrows the user's answer of 2026-11-20
  for roots with `dir`, and no user decision covers that change.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Root with `dir`:** A configured root that names its source directory.
    Its files need no `main.*` for discovery.
  - **Link-only read:** A read of `main.*` that a root with `dir` and `url`
    needs only for the titles of its Storybook ids.
  - **Optional read:** The form of `readStorybook` that a link-only read
    uses. A missing or failed `main.*` then gives ids from the meta alone,
    not `mainError`.
  - **`mainError`:** The reply of the sidecar method `readStorybook` for a
    missing or unloadable `main.*` or invalid `stories`. It fails the
    configuration.
  - **Base side:** The side of Changes that renders the base commit, with
    its own extraction and dependency installation.
- **Background:**
  - On 2026-11-20 the user answered how Mokly learns which files the
    `stories` field of `main.*` selects. The user chose to run `main.*` in a
    sidecar before discovery, for roots that opt in.
    - The Node step runs only for a root that names a Storybook folder and
      has no `dir`.
    - A root with `dir`, and every catalogue without such a root, keep
      configuration and discovery free of Node.
    - The reason: only the projects that ask for it pay for Node and an
      early base install.
  - `docs/protocol/mokly-root-discovery.md:151` to line 156 states that
    answer.
  - Track G added story links on 2026-11-28, under two design calls of its
    own:
    - For the auto title of a Storybook id, Mokly reads `main.*` of a root
      that sets `url`, also when the root has `dir`.
    - When that `main.*` is missing or fails to load, the root's files take
      their ids from the meta `id` or the meta `title` alone. Mokly gives no
      error and no warning.
  - `docs/protocol/mokly-storybook.md:70` already says that a root with
    `dir` reads `main.*` when it gives `url`. It does not say when the read
    runs or what a failure gives.
  - The code reads it before discovery. `reads_storybook` is true for a root
    with `url` whose `main.*` has not loaded. `needs_storybook` then makes
    Build, Serve, and the base side load `main.*` before discovery.
  - On the base side, `changes_base_sources.rs:122` then skips discovery in
    the source phase, and `configured_sidecar` at line 177 asks for a
    sidecar. The base titles are never published, because the index comes
    from the working side, and a removed record has no `story`.
  - These rules contradict the code:
    - `docs/protocol/mokly-root-discovery.md:153`: a root with `dir` keeps
      configuration and discovery free of Node.
    - `docs/protocol/mokly-sidecar.md:205`: a missing or unloadable
      `main.*` gives `{ mainError }`, with no case for an optional read.
    - `docs/protocol/mokly-watch-runtime.md:37`: the configuration inputs
      are those of a root without `dir`. Serve loads only the `main.*` of
      such roots again.
  - Seven more places say that only a root without `dir` reads `main.*`
    early:
    - `docs/protocol/mokly-configuration.md:14`: no sidecar starts for the
      configuration, except for a root without `dir`.
    - `docs/protocol/mokly-watch.md:13`: the configuration node watches the
      configuration inputs of a root without `dir`.
    - `docs/protocol/mokly-sidecar-pool.md:12`: the sidecar loads `main.*`
      before discovery for a root without `dir`.
    - `docs/protocol/mokly-sidecar.md:238`: the `main.*` of a root without
      `dir` counts as JavaScript.
    - `docs/protocol/mokly-base-preparation.md:18`: a root without `dir`
      needs an extraction before discovery.
    - `docs/protocol/mokly-eager-base-preparation.md:23` and `:67`: a base
      configuration with a root without `dir` builds an extraction. Its load
      of `main.*` and its discovery wait.
    - `crates/mokly-cli/README.md:243`, `:269`, and `:478` name only a root
      without `dir`. They describe the base source phase, the load between
      the pin and the catalogue validation, and `configured_sidecar`.
  - `docs/protocol/mokly-sidecar.md`, `docs/protocol/mokly-configuration.md`,
    and `docs/protocol/mokly-base-preparation.md` have 250 lines. The
    repository gate caps protocol pages at 250 lines.
    `docs/protocol/mokly-storybook.md`, the home of the rules under B, has
    244 lines, so B can add six lines there.
  - Three follow-up items name the section "Roots From `main.*`" of
    `docs/protocol/mokly-root-discovery.md`. A move of its rules must update
    them:
    - `plans/follow-ups/storybook-main-read-coverage.md`, in its Location.
    - `plans/follow-ups/storybook-stories-function-not-read.md`, in its
      Location and its Done when. That page also has a status line that
      links that item.
    - `plans/follow-ups/unused-main-candidate-fails-reads.md`, in its
      Location, its Background, and its option D.
  - Three fixes of the branch
    `calummoore/storybook-track-g-storybook-links-gkdf` wait for this answer,
    because option C moves the same read. The first review of the branch
    found the first two:
    - The dependency directories of a link-only read must stay out of the
      base selection of Changes. Today
      `crates/mokly-render/src/storybook_roots.rs:67` registers each
      directory of a `main.*` read as an unmapped dependency. The base
      selection checks them at `crates/mokly-compare/src/dependencies.rs:121`.
    - So a head-only `packages/docs/node_modules` that `main.*` uses makes a
      usable base installation fail that check. Changes then falls back to
      the working installation.
    - The planned fix stores the dependency directories of each `main.*`
      read on its `MainFile` in `crates/mokly-catalogue/src/storybook_roots.rs`.
      `Runtime::expand_storybook_roots` then registers only those of the
      folders that select roots, with the existing `discovery_only` filter.
      The bundle keeps its own registration for the framework lookup.
    - One shape of the bundle request. Today `StorybookFolders` at
      `crates/mokly-sidecar/src/storybook.rs:16` is an untagged enum: a flat
      folder map, or an object with the same map and the loaded main files.
      Rust and `packages/mokly/src/sidecar/storybook-folders.ts:31` branch on
      the shape.
    - The planned fix keeps the folder map as one field. It adds an optional
      map of loaded main files beside it, in a `#[serde(flatten)]` struct. It
      removes the shape detection and regenerates the types. The 37 `Bundle`
      test literals, which set `storybook_folders: Default::default()`, stay
      as they are.
  - The second review of the branch found the third fix on 2026-11-29. The
    digest of the loaded main files moves the whole-bundle key:
    - `describe` at `crates/mokly-render/src/bundle.rs:114` adds
      `storybook_main_key`, the digest of the loaded main files of the bundle
      request, to the evaluation digest `params.evaluation`.
    - The request carries the loaded main file of each folder that a root
      read before discovery. A root with `dir` reads it only when it gives
      `url`. So adding or removing `url` adds or removes that file.
    - The sidecar hashes `params.evaluation` into the generation id, at
      `packages/mokly/src/sidecar/compiled.ts:35`. The whole-bundle key hashes
      the generation id, at `crates/mokly-render/src/graph.rs:179`. Each
      module without a render input key of its own uses the whole-bundle key.
    - So adding or removing `url` changes the generation id and the
      whole-bundle key, also when `@storybook/react` resolves directly.
    - A third design call of track G, of 2026-11-28, says that `url` is not a
      render input. A change of `url` changes no document, view, or
      comparison. `docs/protocol/mokly-storybook-links.md:40` states it.
    - On 2026-11-29 the branch made the compile load `main.*` itself, without
      a read of `stories`. The loaded main files of the request then serve
      only the story ids, at `packages/mokly/src/sidecar/story-reader.ts:74`.
      The branch left the digest as it is.
    - So `docs/protocol/mokly-storybook.md:85` holds again: only a compile
      reads `main.*` for the framework lookup.
    - The planned fix sends the loaded `stories` entries with `describe`, not
      with the bundle request, so that the evaluation digest leaves them out.
      It is Large.
    - Today only the story ids read the loaded main files in the sidecar. So
      after that fix, the request can keep the folder map alone, which
      changes the planned fix of one request shape too.
    - Under option C here, the read moves after discovery, and the request
      carries no data of a link-only read.
  - The grade is High, because this answer blocks three fixes of the branch.
- **Problem:** The code reads `main.*` before discovery for a root with
  `dir` and `url`, and a failed read there gives no error. The user's answer
  of 2026-11-20 and the protocol pages say that such a root keeps
  configuration and discovery free of Node.
- **Screenshot:** None, because nobody took a picture of the sentence of the
  rendered Root Discovery page that promises discovery free of Node.
- **Impact if no action:** Readers get conflicting rules about when
  configuration code runs, what its failure gives, and which edits reload
  links. The three fixes of the branch stay blocked.
- **Root question:** Which side is right for a link-only read of `main.*`,
  the code or the protocol, and which page then owns its rules?
- **Options:**
  - **A.** Keep the code, and qualify each affected rule where it appears.
    Effort: Medium.
    - A root with `dir` and `url` also reads `main.*` before discovery, and
      a failed read gives ids from the meta alone.
    - Link the method table of the sidecar page to the generated types of
      `readStorybook`.
    - Cost: the same exception repeats on about ten pages, three of them at
      or near the cap. It also narrows the answer of 2026-11-20.
  - **B.** Keep the code, and give the rules one home. Effort: Medium.
    - The section "Storybook Folders" of `docs/protocol/mokly-storybook.md`
      states each read of `main.*`: when it runs, what a failure gives, and
      which edits load it again.
    - The discovery, watch, watch runtime, sidecar, sidecar pool,
      configuration, and base preparation pages link that section. The link
      takes the place of their rule for a root without `dir`.
      `crates/mokly-cli/README.md` links it too.
    - The sidecar page uses the generated types of `readStorybook` for the
      wire fields.
    - Update the three follow-up items that name the moved section.
    - Cost: it narrows the answer of 2026-11-20, and three pages are at or
      near the cap.
  - **C.** Keep the protocol. Read the titles after discovery, only on the
    working side, for example when Mokly publishes the index. Effort:
    Large.
    - A root with `dir` then keeps configuration and discovery free of Node.
    - Cost: a new preparation stage, and shared reads where a folder also
      selects roots or gives the framework.
    - C also needs a rule for a late read that fails. No user decision
      covers that rule yet.
  - **D.** Apply B, and skip the link-only read on the base side. The base
    side then discovers in its source phase and needs no sidecar for the
    titles. Cost: the cost of B, and the two sides read `main.*` under
    different rules. Effort: Medium.
- **Left out:**
  - Read no `main.*` for a root with `dir`, so that ids come from the meta
    alone. Each file that relies on an auto title then loses its link, and
    Storybook gives an auto title to every file without a meta `title`.
  - Fail the configuration when a link-only read fails, as `mainError`
    does. A missing or broken `main.*` would then stop a build that can
    render its stories, only for the links.
- **Wider fix:** None. The `documentation` skill already gives each
  requirement one owner, and B applies it.
- **Previous examples:** Commit `9a9da708a` of 2026-11-25 aligned the
  discovery and Storybook pages when roots first began to use `main.*`.
- **Related:**
  - `plans/follow-ups/storybook-main-read-coverage.md`: the same rules of
    the inputs of `main.*`. B moves the rule that its Location names. Its
    option B names roots without `dir`, which B here widens to each root
    that reads `main.*`.
  - `plans/follow-ups/storybook-stories-function-not-read.md`: the same
    section. B moves the rules that its Location and its Done when name.
  - `plans/follow-ups/storybook-main-selected-path.md`: the same section of
    `docs/protocol/mokly-storybook.md`. It cites line 56 of the section
    "Storybook Folders", which B rewrites.
  - `plans/follow-ups/storybook-main-exit-loses-inputs.md`: the same
    optional read. Its fix serves the read wherever this answer puts it.
  - `plans/follow-ups/unused-main-candidate-fails-reads.md`: the same rules.
    Its option D narrows the input rule of the section "Roots From `main.*`"
    and the `inputs` rule of `readStorybook` in
    `docs/protocol/mokly-sidecar.md`. B here moves the first rule, so that
    item then edits it in its new place.
  - `plans/follow-ups/fallback-keys-checkout-folder.md`: the same
    whole-bundle key. Its option A builds that key from content inputs, not
    from the generation id. That key must then also leave out the loaded
    `stories` entries of a link-only read, or `url` moves it again.
- **Recommendation:** B. It states the behaviour in force in one place. It
  keeps the reason of the answer of 2026-11-20, because a root opts in by
  `url`. D also removes the base read, whose titles Changes never publishes.
- **Action:** ask the user, because B changes the user's answer of
  2026-11-20, the `mainError` rule, and the watch rule without a user
  decision.
- **Answer:** On 2026-11-30 the user chose B. Track G applies it, with the three
  fixes that waited for this answer, and then deletes this file.
