# Plan record key leaves out three bundle settings

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-25, from the Milestone 19 documentation pass of the
  branch `calummoore/storybook-track-e-storybook-folders-87sk`.
- **Location:** `crates/mokly-render/src/edit_plans.rs:25-43`,
  `ResolutionSettings` and its `From<&Bundle>` conversion, the key of a kept
  plan record. `docs/protocol/mokly-sidecar-plans.md:82-92`, the rule for that
  key and its decision. `crates/mokly-sidecar/src/bundle_params.rs:19`, `:23`,
  and `:43`, the `vite`, `vite_inputs`, and `instance_name_props` fields of the
  bundle settings. The line numbers of this item are those of the branch
  `calummoore/build-esbuild-memory-after-config-parts-nfgj` on 2026-12-09,
  after the configuration parts work merged as #789.
- **Reason:** The mismatch is older than the branches that found it, and the
  recommended fix changes the key rule in force on the protocol page, which
  waits for the user.

- **Source:** Implementation.
- **Category:** Docs or spec.
- **Terms:**
  - **Plan record:** the resolution plan and the reuse evidence of one compile
    that the core of a Serve head keeps, so that a later edit compile can reuse
    the plan, at `crates/mokly-render/src/edit_plans.rs:11-15`.
  - **Resolution settings:** the key of a plan record.
  - **Bundle settings:** the persisted compilation settings of a `bundle`
    request, the `Bundle` type in `crates/mokly-sidecar/src/bundle_params.rs`.
    The request-only values `capture`, `plan`, `preparation`, and
    `endService` are not bundle settings.
  - **Capture mode:** the `BundleCapture` value of a `bundle` request, at
    `crates/mokly-sidecar/src/methods.rs:85-91`. Serve compiles with `Full`
    until it publishes its head, and with `ServeEdit` after that.
  - **`vite` bundle setting:** the boolean `vite` field of the bundle
    settings. It is `true` when the top-level `compiler` field of the
    configuration selects the Vite adapter, with `"compiler": "vite"` or
    `{ "name": "vite", ... }`. The user chose the `compiler` field on
    2026-12-06, in place of the configuration field `vite`. The bundle
    setting keeps its name `vite`.
  - **Part:** one product of a catalogue in a configuration. It has its own
    base folder, from which every path of the part resolves, and its own
    roots, renderer, PostCSS module, stylesheet rules, and Storybook folder.
- **Background:**
  - The protocol page says that the resolution settings are the bundle
    settings without the entry files, the stories files, the parts with their
    renderers, Storybook folders, and base folders, the part of each file, and
    the evaluation digest. So the key holds every other bundle setting:
    `moduleResolution`, `sourceRoot`, `configurationDirectory`,
    `repositoryRoots`, `vite`, `viteInputs`, and `instanceNameProps`.
  - The decision on that page says that the settings that the key leaves out
    cannot change the target of a planned import. It rejects a key of every
    bundle setting except the evaluation digest, because an added catalogue
    entry then finds no record while every recorded input stays unchanged
    (`docs/protocol/mokly-sidecar-plans.md:88-92`).
  - The code keys a record only by `moduleResolution`, `sourceRoot`,
    `configurationDirectory`, and `repositoryRoots`.
  - Serve stores a record only from a compile in `Full` capture, at
    `crates/mokly-render/src/bundle_attempt.rs:48-57`. So it stores records
    only before it publishes its head
    (`crates/mokly-cli/src/serve_services.rs:227-231`,
    `crates/mokly-cli/src/entry_serve.rs:239`, the call
    `services.head_published()`). Each later edit compile looks
    up the record of its resolution settings, at `bundle_attempt.rs:66-81`.
    The serialized settings of each record count against the 8 MiB bound of
    the kept records, at `edit_plans.rs:74`.
  - A Vite request goes to `ViteCompiler.bundle` without the plan, at
    `packages/mokly/src/sidecar/session.ts:128-129`, the call
    `this.vite.bundle(params, this.compile, capture)`. Only the esbuild path
    gets the plan, at `:141`, the `plan` argument of `bundle`. A Vite result
    carries no plan, at
    `packages/mokly/src/sidecar/vite-compiler.ts:119`, so Serve stores no
    record from a Vite compile.
  - `viteInputs` is absent without the Vite adapter, at
    `crates/mokly-render/src/bundle_inputs.rs:22-25`. Its fields are
    `rebuildFiles`, `config`, and `baseEnv`, at
    `crates/mokly-sidecar/src/bundle_params.rs:80-94`. `rebuildFiles` lists
    the repository files that a `rebuild` watch rule of the configuration
    matches, without the configuration file, its authored inputs, and the
    catalogue sources of the last Vite generation, at
    `crates/mokly-graph/src/watch_rules.rs:43-60` and `:146-157`. So it
    changes when such a file is added or removed. `config` holds the optional
    file that `compiler.config` names. `baseEnv` selects the dotenv sources of
    a setup against a base extraction. The Vite setup key keeps `config` and
    `baseEnv` and leaves out `rebuildFiles`, at
    `packages/mokly/src/sidecar/vite-context.ts:132-140`.
  - `instanceNameProps` reaches only `resolveInstanceId`, at
    `packages/mokly/src/sidecar/story-use-instance.ts:70`, so it cannot change
    an import target.
  - On 2026-12-08 the configuration parts work deleted the `renderer` and
    `storybookFolders` bundle settings, and the `entryFolders` and
    `storybookFolders` fields of `viteInputs`. In their place, the `bundle`
    request lists the parts in `parts`, each a `BundlePart` with its renderer,
    its Storybook folder, and its base folder `dir`, and maps each entry
    module and stories file to its part in `fileParts`, at
    `crates/mokly-sidecar/src/bundle_params.rs:30-39` and `:54-78`.
    The `vite` bundle setting stays one setting for the whole catalogue,
    because the `compiler` field is catalogue-wide. The page already counts
    the parts and the part of each file among the settings that the key leaves
    out.
- **Problem:** The page and the code name different keys. The code leaves out
  `vite`, `viteInputs`, and `instanceNameProps`, which the page counts. No test
  covers a plan record across a change of `vite` or of `viteInputs`.
- **Impact if no action:** When a Serve session turns the Vite adapter on, the
  core can find a record of the esbuild path for a Vite edit request. The core
  then checks the plan and sends it, and the Vite compile ignores it. So the
  cost today is a wasted plan check and the plan bytes of the request. A later
  change can also trust the page and assume a key that the code does not have.
- **Root question:** Which bundle settings can change the target of a planned
  import, and so belong in the key of a plan record?
- **Options:**
  - **A.** Change the page to name the four settings that the code keys by.
    The code answers the check for `vite` and `viteInputs`: a Vite compile
    neither gives nor uses a plan. Cost: it changes the key rule in force on
    the page. Effort: Small.
  - **B.** Add `vite` and the fields of `viteInputs` that select a setup,
    `config` and `baseEnv`, to the code key, as the Vite setup key keeps them.
    Name them on the page, and add `instanceNameProps` to the settings that
    the page leaves out. Cost: it changes the key rule in force, also for
    `instanceNameProps`, and it changes no output today, because a Vite compile
    ignores a plan. The added key bytes count against the 8 MiB bound of the
    kept records. The whole `viteInputs` must not enter the key, because its
    `rebuildFiles` changes with each added or removed file that a `rebuild`
    watch rule matches, and that list cannot change an import target, so the
    Vite setup key leaves it out too. Effort: Small.
  - **C.** Key the record by every bundle setting except the ones that the page
    lists, as the page says, so also by `instanceNameProps` and the whole
    `viteInputs`. Cost: after an edit of `instanceNameProps`, every later edit
    of that Serve session finds no record, because Serve stores records only
    before it publishes its head. Under the Vite adapter, an added or removed
    file that a `rebuild` watch rule matches also changes the key through
    `rebuildFiles`, but a Vite compile ignores a plan anyway. Effort: Small.
  - **D.** Apply A, and build the key in `From<&Bundle>` with an exhaustive
    destructuring of `Bundle`, which names each field as a key field or a
    left-out field. A new bundle setting then fails to compile until someone
    places it, as `setupFields` places each bundle setting for the Vite setup
    key with `satisfies Record<keyof BundleParams, boolean>`, at
    `packages/mokly/src/sidecar/vite-context.ts:118-131`. Cost: as A. Effort:
    Small.
- **Left out:** A key of every bundle setting except the evaluation digest,
  because the decision in force rejected it: an added catalogue entry then
  finds no record while every recorded input stays unchanged.
- **Wider fix:** D, because the compiler then makes each new bundle setting
  choose its side of the key, so the page and the key cannot drift apart
  without notice again.
- **Previous examples:** The key rule came with #450, commit `45a5f33e3`. Then
  the four key fields were every bundle setting that the page did not leave
  out. #664, commit `e7631becf`, added `vite`, `viteInputs`, and
  `instanceNameProps` to the bundle settings, but not to the key or to the
  left-out list. On 2026-12-08 the configuration parts work added `parts` and
  `fileParts`, which the page leaves out and the code key does not hold, so
  they changed neither side. `packages/mokly/src/sidecar/vite-context.ts:118-131`
  already classifies each bundle setting for the Vite setup key.
- **Related:**
  - `plans/follow-ups/plan-names-first-at-every-bound.md`: the same code.
    `Records::insert` counts the resolution settings with each record against
    the 8 MiB bound, at `crates/mokly-render/src/edit_plans.rs:74` to line 76,
    so a larger key leaves less room for plans. That item also records that
    a Vite result carries no plan.
  - `plans/follow-ups/serve-plan-record-start-cost.md`: the same code.
    `Records::insert` serializes the resolution settings with the plan and the
    evidence, at `crates/mokly-render/src/edit_plans.rs:60`, so a larger key
    adds to that start cost.
  - `plans/follow-ups/vite-recipe-shared-module-copies.md`: a weak link, the
    same fact. That item also records that a Vite result carries no plan,
    at `packages/mokly/src/sidecar/vite-compiler.ts:119`. If a later change
    gives Vite results a plan, the three Vite settings here can then change
    a planned import target, and the answer here must be checked again.
    Neither item waits for the other.
  - `plans/follow-ups/serve-plan-per-import-evidence.md`: a weak link, the
    same code, `crates/mokly-render/src/edit_plans.rs`. Its option B
    replaces the candidate filter of a plan record with per-import evidence.
    A record of that form still needs the key settings that this item
    chooses. Neither item waits for the other.
  - `plans/follow-ups/config-keys-hash-written-values.md`: the same field and
    the same pattern. It names the `vite` field at
    `crates/mokly-sidecar/src/bundle_params.rs:19`, and its option D builds
    one configuration identity with an exhaustive destructuring, the pattern
    of D here. Neither item waits for the other.
- **Recommendation:** D. The code shows that none of the three settings can
  change a planned import target today, and the destructuring keeps the page
  and the key aligned when a later change adds a bundle setting, as the
  configuration parts work added `parts` and `fileParts`.
- **Action:** decide after merge, because A, B, and D change the key rule in
  force on `docs/protocol/mokly-sidecar-plans.md:82-87`, and no user decision
  covers that change.
