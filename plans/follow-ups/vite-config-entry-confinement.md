# An out-of-root Vite config runs before rejection

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-29, from round 1 of the implementation review of the
  branch `calummoore/storybook-track-h-storybook-setup-on-mc34`, finding 7.
  Its finding check lowered the severity from High to Low, changed the
  recommendation from B to D, and found the default config case at
  `vite-config.ts:95` outside the scope of that review.
- **Location:** Lines of the working tree of the branch
  `calummoore/mokly-config-parts-jx9q` on 2026-12-08:
  - `packages/mokly/src/sidecar/vite-config-bundle.ts:21`, `bundleViteConfig`,
    and line 98, where its esbuild resolve hook returns early for the entry
    point.
  - `packages/mokly/src/sidecar/vite-config.ts:23`, where `loadViteConfig`
    takes the named file or the default file at lines 30-33, `:40`,
    `loadOptionalViteConfig`, `:51`, `loadConfig`, which both call, `:63`,
    the source root check of the optional file, `:66`, the call of
    `bundleViteConfig`, and `:95`, `configFile`, the lookup of the default
    `vite.config.*`.
  - `packages/mokly/src/sidecar/storybook-vite-postcss.ts:53`, where the
    PostCSS repair calls `bundleViteConfig`, and `:117`, its root check of
    each candidate.
  - `packages/mokly/src/sidecar/storybook-vite.ts:111-121`, where the
    `viteConfigPath` builder option reaches `loadViteConfig`.
  - `packages/mokly/src/sidecar/vite-setup.ts:84`, where `setupSnapshot` runs
    after the setup loads.
  - `packages/mokly/src/sidecar/vite-setup-snapshot.ts:130`, `confinedInputs`,
    and `packages/mokly/src/sidecar/resolution-inputs.ts:115`, `metadataPath`.
  - `packages/mokly/src/sidecar/module-paths.ts:122`, `ModulePaths.name`,
    which throws at lines 131 to 133, and `:155`, `ModulePaths.location`, the
    repository mapping.
  - `packages/mokly/src/sidecar/paths.ts:147`, the error of `confinedFile`.
  - `crates/mokly-catalogue/src/config_inputs.rs:101-113`, the core's check of
    the `compiler.config` field, with its message at line 231 in
    `confined_at`, `{setting}: {value} is outside repoRoot`, and
    `tests/sidecar_vite_storybook_cli.test.ts:90-107`, its escape tests.
- **Reason:** The early run changes no output, and the build still fails with
  the confinement error, so this Rare product bug has the severity Low and
  waits until after the merge.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Vite adapter:** The optional compile path that compiles a catalogue's
    JavaScript through the project's own Vite setup.
  - **Optional file:** The file that the `compiler.config` field of the
    Mokly configuration names, as in
    `{ "compiler": { "name": "vite", "config": "mokly.vite.config.ts" } }`.
    The user chose the `compiler` field on 2026-12-06. It replaced the
    `vite` field and its `vite.config` option. The default export of the
    optional file chooses the Vite setup of each Storybook folder and each
    app setup of the parts. Each call gets the `setupFolder` field, the
    parent of the Storybook folder or the base folder of the app setup,
    since 2026-12-08. The section "The Optional File" of
    `docs/protocol/mokly-vite-adapter-storybook.md` defines it.
  - **Config entry:** A Vite config file that Mokly bundles in memory and then
    runs to load a setup. The default `vite.config.*`, the file of the
    `viteConfigPath` builder option, and the optional file are config
    entries.
  - **`viteConfigPath`:** A Storybook builder option in `main.*` that names
    the Vite config file of a Storybook setup.
  - **PostCSS repair:** The in-memory repair of a PostCSS config whose
    `plugins` field lists plugin names, which Mokly makes for the
    `@storybook/nextjs-vite` framework in
    `packages/mokly/src/sidecar/storybook-vite-postcss.ts`.
- **Background:**
  - The allowed roots are the source root of the side, the selected
    dependency roots, and the repository roots whose files map into the
    source root.
  - The section "Source And Dependency Files" of
    `docs/protocol/mokly-sidecar-modules.md` holds the confinement rules. A
    file outside the source, the repository mapping, and the selected
    dependencies fails closed. The section "Module Graph" of
    `docs/protocol/mokly-vite-adapter.md` applies the same rules under the
    adapter.
  - Each config entry goes through `bundleViteConfig`. It bundles the file
    with esbuild in memory. Then it runs the bundle: an ES module from a
    `data:` URL, or a CommonJS module through `Module._compile`.
  - Two code paths call `bundleViteConfig`. The first is `loadConfig` in
    `vite-config.ts`. `loadViteConfig` calls it for the default config and
    for the file of `viteConfigPath`, and `loadOptionalViteConfig` calls it
    for the optional file. The second is the PostCSS repair.
  - The esbuild resolve hook of `bundleViteConfig` returns early for the
    entry point, at line 98. So esbuild resolves the entry file itself, with
    no location check, and the bundle then runs.
  - The optional file gets two checks before it runs. The core checks the
    `compiler.config` field before the sidecar starts, at
    `crates/mokly-catalogue/src/config_inputs.rs:101-113`. Its message is
    `compiler.config: {value} is outside repoRoot`.
  - The tests at `tests/sidecar_vite_storybook_cli.test.ts:90-107` cover that
    core check, with a lexical escape and a symbolic link escape.
  - In the sidecar, `confinedFile(lookup.paths.sourceRoot, file)` at
    `vite-config.ts:63` checks the optional file again. It throws
    `source is outside sourceRoot: {file}`, at `paths.ts:147`.
  - The default `vite.config.*`, which `configFile` finds at
    `vite-config.ts:95`, goes to the bundler with no check. So does the file
    of `viteConfigPath`, which `loadViteConfig` makes absolute at
    `vite-config.ts:33`.
  - The PostCSS repair skips each candidate outside the source root and the
    selected dependency roots, at `storybook-vite-postcss.ts:117`, before it
    bundles one. So a check in the bundler adds no rejection there.
  - After the whole setup loads, `setupSnapshot` maps each recorded config
    file through `metadataPath` and `ModulePaths.location`. Then
    `ModulePaths.name` throws
    `module {basename} is outside sourceRoot and selected dependency roots`
    for a file outside the allowed roots. For the default config and the file
    of `viteConfigPath`, this is the first location check.
  - `docs/protocol/mokly-sidecar-security.md` says that the sidecar runs
    consumer code with the consumer build's trust. The folder's own
    Storybook runs the same config file.
  - The branch that found this item resolves a relative `viteConfigPath`
    against the parent of the Storybook folder. The check of this item runs
    on that resolved path.
- **Problem:** A `viteConfigPath` that names an absolute path outside the
  allowed roots is bundled, and its top-level code runs before the setup
  snapshot rejects it. A default `vite.config.*` that is a symbolic link to a
  file outside the allowed roots runs in the same way. Then the build fails
  with the confinement error.
- **Impact if no action:** A rejected setup can run code from outside the
  checkout before it fails, and any effects of that code have already
  happened. The output stays right, because the build fails.
- **Root question:** How does Mokly confirm that it can load a setup file
  before the file runs?
- **Options:**
  - **A.** Resolve and validate the file of `viteConfigPath` before the call
    of the bundler. Add a test whose out-of-root file would throw if it ran.
    This covers only the new entry path. Effort: Small.
  - **B.** Pass every config entry through the same path validation before
    each caller reads or runs it. Keep the allowed roots and the repository
    mapping for each entry. This also covers future config entry points, but
    each new caller must add the check. Effort: Medium.
  - **C.** Use the sidecar's module resolver for config entry files and their
    imports, through one loader. This changes config loading more broadly.
    Effort: Large.
  - **D.** Check the entry inside `bundleViteConfig`, before esbuild reads
    the file, with the location rule of the setup snapshot, `metadataPath`.
    Bundle the mapped file. Then every caller goes through the check: the
    default config, `viteConfigPath`, the optional file, the PostCSS repair,
    and each future caller. On the base side, a path into the head checkout
    then reads the base file. The optional file keeps its stricter source
    root check. Add the regression test of A, and a case for a default
    `vite.config.*` that links outside the allowed roots. Effort: Small.
- **Left out:**
  - Keep the setup snapshot as the first check. It fails the goal, because
    the file runs before the check.
  - Load a config from outside the allowed roots as trusted consumer code,
    with an absolute input name. A setup input needs a logical name, so that
    equal inputs give equal render identities on both sides. The section
    "Inputs And Serve" of `docs/protocol/mokly-vite-adapter-inputs.md`
    states that rule.
  - Check the paths in the core before the sidecar starts, as for the
    optional file. The core can check the default `vite.config.*`, but the
    file of `viteConfigPath` exists only after `main.*` runs in the sidecar.
    So that entry still needs a sidecar check, and D covers every entry with
    one check.
  - Check the presets and the other setup files that Node loads, in the
    Node resolve hook. Those files get no rejection today, so the check adds
    a new rejection, which needs the user. It is not part of this item.
- **Wider fix:** D. Every config entry goes through `bundleViteConfig`, so
  no caller can skip the check.
- **Previous examples:** Design call D32 of the Storybook work, made on
  2026-11-25, applies the same order to PostCSS config candidates. A
  candidate outside the source root and the selected dependency roots is not
  an input, and Vite does not load it. The section "Inputs And Serve" of
  `docs/protocol/mokly-vite-adapter-inputs.md` states that rule. The core's
  check of the optional file at
  `crates/mokly-catalogue/src/config_inputs.rs:101-113` also runs before the
  file runs.
- **Related:**
  - `plans/follow-ups/vite-config-modules-own-url.md`: the same code. Its
    option D replaces the esbuild bundle of `bundleViteConfig` with Node
    module hooks. When that change lands first, the entry check of D moves
    into its resolve or load hook.
  - `plans/follow-ups/vite-config-request-kind.md`: the same code. Its
    options A, B, and E change the module paths and the lookups that
    `bundleViteConfig` uses. The entry check of D uses those module paths,
    so it must follow that change.
  - `plans/follow-ups/base-extraction-committed-links.md`: the same code and
    the same input. It rests on the fact that esbuild resolves the config
    entry itself, which the early return at `vite-config-bundle.ts:98`
    gives. It also covers a default `vite.config.*` that is a committed
    link, which the base extraction drops. D checks only the file that the
    side finds, so the two fixes do not conflict.
  - `plans/follow-ups/nextjs-vite-config-root.md`: a weak link. It describes
    the same resolution of a relative `viteConfigPath` against the parent of
    the Storybook folder, in `loadStorybookVite`. The two fixes share no
    code.
  - `plans/follow-ups/storybook-preset-outside-roots.md`: the same code,
    `metadataPath` and `ModulePaths.name`. That item decides how Mokly treats
    a preset module or a `main.*` import that Node loads from outside the
    allowed roots. Its option A is the check of the presets that "Left out"
    here names as a new rejection, and its option C uses the absolute input
    name that "Left out" here rejects. Whichever fix lands second keeps the
    rule of the first.
  - [base-folder-outside-repository.md](./base-folder-outside-repository.md):
    the same class, a read outside `repoRoot`. When the base folder of a part
    lies outside `repoRoot`, its app setup runs the default `vite.config.*`
    of that folder with no location check. Neither item waits for the other.
- **Recommendation:** D. Every config entry goes through the bundler, so no
  caller can skip the check, and the check reuses the rule and the mapping
  of the setup snapshot.
- **Action:** fix after merge, apply D, because the early run gives no wrong
  output and the build still fails, so this Rare product bug is not High.
