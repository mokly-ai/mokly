# Virtual module errors name no file to open

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-25, from round 2 of the implementation review of the
  branch `calummoore/storybook-track-d-finish-nkpi`: a new problem that the
  finding check of finding 140 found. Updated on 2026-11-29 from the branch
  `calummoore/storybook-track-h-storybook-setup-on-mc34`, track H of the
  Storybook support plan, with the evaluation case that the options check of
  [track H decision 1](../storybook-support.md#track-h-decision-1-nextfont-in-nextjs-code-under-vite)
  found outside the scope of that decision. The update widened the root
  question from the name of the module to the file to change, because the
  evaluation case already has a fixed label. It also raised the likelihood
  from Rare to Common, and it changed the recommendation from A to B.
- **Location:**
  - `packages/mokly/src/sidecar/vite-urls.ts:53`, where `viteName` gives
    "entry module" for an id without a file.
  - `packages/mokly/src/sidecar/vite-errors.ts:144-151`, `viteDetail`, whose
    default label is "entry module", at line 147.
  - `packages/mokly/src/sidecar/vite-errors.ts:17-32`, `viteFailure`, the
    message of a transform or resolution failure.
  - `packages/mokly/src/sidecar/vite-errors.ts:34-48`,
    `viteEvaluationFailure`, which gives the label "virtual module" at line 41.
  - `packages/mokly/src/sidecar/vite-evaluate.ts:118-127`, `atModule`, which
    names the first module that sees an evaluation error, with "virtual
    module" for an id without a file at line 124.
  - `packages/mokly/src/sidecar/vite-evaluate.ts:229-234`, the missing-fetch
    error of a replay, which gives "entry module" for an importer without a
    file at line 233.
  - `packages/mokly/src/sidecar/vite-fetch.ts:129`, where a fetch failure
    passes the importer as its fallback id.
  - `tests/sidecar_vite.test.ts:124`, `:160`, `:173`, and `:198`, the tests
    of these names.
  - `docs/protocol/mokly-vite-adapter.md:155-158`, in the section "Module
    Graph", where option B adds that a failure in a virtual module names its
    importer.
- **Reason:** The fix reaches `vite-errors.ts`, `vite-urls.ts`, and
  `vite-fetch.ts`, which the diff of track H does not change, and the build
  error itself stays intact.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Vite adapter:** The optional compile path that compiles JavaScript
    through the project's own Vite setup.
  - **Virtual module:** A module that a plugin serves without a file, such
    as `virtual:icons`.
  - **Virtual entry:** Mokly's own virtual module, which exports every entry
    module, stories file, the renderer, and the Storybook preview.
  - **Module runner:** Vite's runner, which evaluates the compiled modules
    in Node when `describe` runs.
  - **Compiled recipe:** the record of a Vite compile that another sidecar
    process replays, with no read of a current source file and no transform.
- **Background:**
  - `docs/protocol/mokly-vite-adapter.md:155-158` says that the diagnostic
    of a transform or resolution failure names the logical module, the
    plugin, and the plugin's message. No Vite diagnostic shows an absolute
    path or a virtual module. `docs/protocol/mokly-sidecar.md:136-137` says
    that an evaluation failure returns `bundle-failed` with its source and
    diagnostic.
  - `viteName` names each id without a file "entry module", at
    `packages/mokly/src/sidecar/vite-urls.ts:53`.
  - `viteDetail` puts the same words in place of each virtual id in a
    message, such as an id that starts with `\0`, `virtual:`, `mokly:`, or
    `/@id/`, at `packages/mokly/src/sidecar/vite-errors.ts:144-151`.
  - A fetch failure, a transform or a resolution failure, names the id of
    the thrown value when it has one, and else the importer
    (`vite-fetch.ts:129`, `vite-errors.ts:17-32`). Vite 8.3.8 gives each
    plugin error the plugin name and the id of the module that the plugin
    worked on (`node_modules/vite/dist/node/chunks/node.js:8867-8868`). So a
    failure in a virtual module reads "entry module".
  - An evaluation failure has its own message, which reads no `id` or
    `plugin` field of the thrown value. `atModule` names the first module
    that sees the error: its logical name for a file, and "virtual module"
    for an id without a file. `viteEvaluationFailure` puts "virtual module"
    in place of each virtual id in the text. Commit `c35afa6fe` made these
    labels on 2026-11-25.
  - The missing-fetch error of a replay names the importer of the missing
    fetch, or "entry module" when that importer has no file. It does not
    call `viteName`.
  - The module runner passes an evaluation error from a module to each
    module that imports it, so `atModule` also sees the importer of a
    virtual module. Each recorded fetch of a compiled recipe also names its
    importer (`packages/mokly/src/generated/sidecar/ViteModuleFetch.ts`).
  - Under `@storybook/nextjs-vite` 10.6.2, each `next/font/google` or
    `next/font/local` call in a project module becomes an import of a
    virtual font module, `\0virtual:next-font:{query}`, from the plugin
    `vite-plugin-storybook-nextjs-font`
    (`node_modules/vite-plugin-storybook-nextjs/dist/index.js:259` and
    `:321`). The code of that module calls `document.getElementById` (line
    239), and Node has no `document`.
  - A trace of 2026-11-29 with a story that imports a Google font gave
    `Story render failed bundle-failed virtual module: document is not defined`.
    On 2026-11-30 the user answered track H decision 1 of the Storybook
    support plan with option E, a server form of the font module. It removes
    this failure when it is built.
- **Problem:** A failure in the virtual module of a plugin names no file that
  the author can open. A transform or resolution failure, or a message that
  names a virtual id, says "entry module", so the author looks at Mokly's
  virtual entry, which did not fail. An evaluation failure says only
  "virtual module", with no importer and no plugin, so the `next/font`
  failure does not lead the author to the import of the font.
- **Impact if no action:** The author can look for the error in the wrong
  place, or find no place at all. While `next/font` fails under the
  adapter, each Next.js project that uses it meets the second case.
- **Root question:** How does a Vite diagnostic of a virtual module, other
  than Mokly's virtual entry, lead the author to the file to change, with no
  virtual id in the text?
- **Options:**
  - **A.** Name a virtual module that is not Mokly's virtual entry with a
    fixed label, such as "a virtual module", and add the plugin name when
    the error gives one. Keep "entry module" only for Mokly's virtual entry.
    Test a failing `virtual:` module of a setup plugin. The evaluation
    message already gives such a label, and the `next/font` failure shows
    that the label alone names no file to open. Effort: Small.
  - **B.** Name the importer of the virtual module, which the author can
    open, beside the fixed label of A. Both error paths have the importer at
    hand: a fetch failure gets it as its fallback id, and `atModule` sees
    the importer after the virtual module. Test the transform case with a
    setup plugin, and the evaluation case with a virtual module that throws.
    Cost: each path must carry the importer into its message, and an
    importer that is itself a virtual module needs the next file on the
    chain. Effort: Small, changed from Medium by the update of 2026-11-29.
  - **C.** Show the plugin's own virtual id without its `\0` prefix, such as
    `virtual:icons`. Cost: it changes the rule that no Vite diagnostic shows
    a virtual module, so the user decides. For `next/font`, the id is
    `virtual:next-font:` and a base64 query, which names no file. Effort:
    Small.
- **Left out:** The plugin name in an evaluation failure: the thrown value
  has no `plugin` field, and the recorded fetches of a compiled recipe keep
  no plugin.
- **Wider fix:** B, changed from A by the update of 2026-11-29. One rule for
  each id without a file gives the fixed label in `viteName`, in
  `viteDetail`, and in the missing-fetch error of a replay. It adds the
  importer where the error path knows it. So each message names a file that
  the author can open.
- **Previous examples:** The branch that found this item removed the
  first-entry fallback of Vite evaluation errors on 2026-11-25, in commit
  `c35afa6fe`. `plans/follow-ups/vite-setup-error-location.md` records the
  same class for setup errors.
- **Related:**
  - `plans/follow-ups/vite-replay-computed-imports.md`: the same message.
    Its option B makes the missing-fetch error of a replay name the authored
    caller, and that error gives "entry module" for an importer without a
    file. One change of that message can serve both items.
  - `plans/follow-ups/sidecar-diagnostic-text-conversion.md`: the same code.
    Its fix shares the text conversion of `viteDetail` and `viteName`, so
    the label rule of this item must stay in that shared code.
  - `plans/follow-ups/vite-setup-error-location.md`: the same class for
    setup errors, and the same file `vite-errors.ts`. The two fixes do not
    conflict.
  - `plans/follow-ups/evaluate-failure-names-every-file.md`: the same class
    on the esbuild path, where a failed evaluation names every input file.
    The Vite path already names the first module, so the fixes share no
    code.
  - Track H decision 1, answered with option E on 2026-11-30: its server
    form of the font module removes the `next/font` evaluation failure. So
    this item does not decide how that failure reads, and other virtual
    modules still need it.
  - `plans/follow-ups/vite-failed-dynamic-imports.md`: the same messages.
    Its option B records the fetch-failure message of
    `packages/mokly/src/sidecar/vite-fetch.ts:129` in the compiled recipe,
    and it throws that message when evaluation needs the module. So the
    recorded text follows the answer of this item.
  - `plans/follow-ups/nextjs-vite-config-root.md`: the same plugin package,
    `vite-plugin-storybook-nextjs`. That item changes the directory from
    which the plugin reads its Next.js project, also for local fonts. Its
    font paths show only after the `next/font` failure that this item names
    goes, under the answer to track H decision 1.
  - `plans/follow-ups/vite-recipe-shared-module-copies.md`: a weak link, the
    same replay code in `packages/mokly/src/sidecar/vite-evaluate.ts`. That
    item changes the replay map beside the missing-fetch message that this
    item changes. Neither fix changes the other.
- **Recommendation:** B, changed from A by the update of 2026-11-29. Both
  error paths already know the importer, so B leads the author to the file
  to change at Small effort. It keeps the rule against virtual ids in
  diagnostics.
- **Action:** fix after merge, apply B, because the fix reaches shared Vite
  error files that the diff of track H does not change, and the build error
  itself stays intact.
