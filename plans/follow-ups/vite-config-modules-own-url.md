# Config modules run from one data URL

- **Severity:** High. **Likelihood:** Rare. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-25, from round 1 of the implementation review of the
  branch `calummoore/storybook-track-d-finish-nkpi`, finding 35, option D.
  The branch applied option B of that finding, a direct fix for
  `import.meta.resolve`. This item is its wider fix. Updated on 2026-12-01
  from the branch `calummoore/mokly-storybook-integration`, Milestone 38
  review round 1 of `plans/storybook-support.md`, finding 202, as an example
  of the class.
- **Location:** `packages/mokly/src/sidecar/vite-config-source.ts:33-39`,
  the `import.meta` values of each config module,
  `packages/mokly/src/sidecar/vite-config-bundle.ts:131-135`, the rule of
  the config bundle for each resolved file, and `:176-181`, the run from a
  `data:` URL,
  `packages/mokly/src/sidecar/vite-config-context.ts:10-47`, the source
  context, `packages/mokly/src/sidecar/vite-config-resolution.ts:40-42`, the
  `viteConfigSpecifier` function, and `:73-83`, the resolve hook,
  `tests/sidecar_vite_config_loading.test.ts:26`, and
  `tests/sidecar_vite_config_loading.test.ts:123`, the test "Vite {side}
  bundles installed JSON imports for Changes".
- **Reason:** D replaces the config loader of the adapter, a Large change
  beyond the direct fix of the branch that found it.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Vite adapter:** The optional compile path that compiles JavaScript
    through the project's own Vite setup.
  - **`import.meta.resolve`:** A Node ES module method that resolves a module
    specifier relative to the module that calls it.
  - **Config bundle:** The esbuild bundle that Mokly builds from the Vite
    config file and its local imports. Mokly loads it from a `data:` URL.
  - **Module hooks:** Node's module customization hooks. A resolve hook and a
    load hook change how Node finds and reads a module.
  - **Selected installation:** The dependency installation that the
    resolution settings of a side select.
- **Background:**
  - Mokly loads every config file that Vite's default config loader accepts,
    in ES module or CommonJS form. See the section "The App Setup" of
    `docs/protocol/mokly-vite-adapter-setups.md`.
  - Vite 8.3.8's default config loader keeps `import.meta.resolve` in ES
    module configs, with the source file URL as the parent of the resolver.
    It throws for `import.meta.resolve` in a CommonJS config, at
    `node_modules/vite/dist/node/chunks/node.js:38103`. Its substitute takes
    an optional second argument, at `node.js:38102`, and uses a parent
    namespace, at `node.js:408`.
  - Mokly's use of Vite writes no file. An orchestrator design call of
    2026-11-18 and `docs/protocol/mokly-vite-adapter.md:78-79` state it.
  - On the base side, the location of a config module is in the base
    extraction, which has no `node_modules`, as
    `tests/vite_changes.test.ts:41-44` shows. So that location alone cannot
    resolve a package. Packages come from the side's selected installation.
  - One Node resolve hook gives the package lookups of config modules the
    side's lookup, at
    `packages/mokly/src/sidecar/vite-config-resolution.ts:73-83`. The setup
    load, `resolveConfig` included, runs inside
    `recordViteConfigResolution`, at
    `packages/mokly/src/sidecar/vite-setup.ts:60-61`. Later hooks run inside
    `withViteConfigResolution`, such as the watch events at
    `packages/mokly/src/sidecar/vite-context.ts:174-176`.
  - Vite's exported `loadConfigFromFile` writes into `node_modules/.vite-temp`,
    at `node.js:38171`. It resolves externals with Vite's own resolver from
    the config's directory, at `node.js:38066`. Vite does not export
    `bundleConfigFile`. Commit `fa9b18de2` replaced a loader on Vite's module
    runner, because it closed before late imports and could not load
    CommonJS.
  - On 2026-11-25 the branch that found this item applied option B below.
    Each config module gets one source context for its file properties and
    resolution methods. The context keeps the side's lookup.
  - Since the same date, a setup reload for a changed input runs in a fresh
    sidecar process. A reload for a stylesheet dependency stays in place.
- **Problem:**
  - Mokly gives each config module its original `import.meta.url` and file
    names, and then loads the bundle from a `data:` URL. Node binds the
    module's own `import.meta` values to that `data:` URL. A `data:` URL has
    no directory.
  - Before the direct fix, `import.meta.resolve` therefore lost the original
    file, and a relative resolution failed.
  - The direct fix lists each module value by hand. A value that it does not
    list repeats this defect.
  - The review of 2026-11-25 also found that the config wrapper resolved a
    computed `import()` with CommonJS `require.resolve`. Commit `dfbc46c4c`
    of the same day replaced that step. The wrapper now passes the specifier
    and the file URL of the config module to the resolve hook, with the
    original import conditions, at `vite-config-context.ts:41-45`. This is
    one more value that the wrapper lists by hand. D removes the wrapper,
    because Node then resolves `import()` itself.
  - Each bundler rule is one more place where Mokly's loader can differ from
    Vite's default loader. The JSON case under **Previous examples** is such
    a case.
- **Impact if no action:** A config that Vite accepts can fail in Mokly
  before the first catalogue entry compiles.
- **Root question:** How does each config module get every `import.meta`
  value and resolution from its own file, with packages from the side's
  selected installation?
- **Options:**
  - **A.** Put a resolver bound to the file in place of
    `import.meta.resolve`. Test a relative resolution in an ES module config.
    Effort: Small.
  - **B.** Give each config module one source context for its file
    properties and resolution methods. Use the selected installation and the
    ES module resolution conditions for the method. Test a local helper and a
    package target. The branch applied B on 2026-11-25. Effort: Medium.
  - **C.** Use Vite's own config compilation through an in-memory loader, if
    its API can keep the selected installation and write no file. In Vite
    8.3.8 it cannot: the exported loader writes a temporary file and
    resolves externals with Vite's own resolver. So C breaks the no-write
    design call and the selected installation. Effort: Large.
  - **D.** Run each local config module at its own file URL through Node's
    module hooks:
    - Use the module hooks in place of the esbuild bundle and its `data:`
      URL.
    - A load hook transforms each module in memory. A resolve hook gives bare
      imports the side's lookup.
    - Node then binds `import.meta.resolve` and the other `import.meta`
      values to the module's own file.
    - Each setup load needs new module records. In a fresh process, the URLs
      need no query. A setup reload that stays in place, for a stylesheet
      dependency, needs a query of the setup in `import.meta.url` and in the
      resolved URLs.
    - Risk: the local rules of the bundler, such as extensions, index files,
      and JSON imports, move into the hooks. Error locations need a new map.
    - Effort: Large.
- **Left out:**
  - `require.resolve` for ES module lookups. Packages can select different
    files for `require` and `import`, so it fails the goal.
  - A change of the bundle URL alone is not a real choice. A load hook or a
    temporary file can give the bundle the config's own URL. A bundled helper
    in another directory then resolves from the config's directory. A
    temporary file also breaks the no-write design call.
  - Resolution at bundle time is not a real choice. A computed argument still
    needs a runtime resolver, so a bundle-time step only adds a second path.
  - A narrower protocol promise is not a real choice. It costs as much as A,
    and configs that Vite accepts still fail.
- **Wider fix:** D. B still lists each module value by hand, so a value that
  it does not list repeats this defect. D lets Node bind every `import.meta`
  value to the module's own file.
- **Previous examples:**
  - Commit `fa9b18de2` restored per-file config metadata and local CommonJS
    imports.
  - On 2026-12-01, a review of the branch
    `calummoore/mokly-storybook-integration` found that the config bundle
    passed each installed JSON file to Node as an external `file:` URL. An
    in-memory probe of `import pkg from "react/package.json"` failed with
    `ERR_IMPORT_ATTRIBUTE_MISSING`, which says that the module needs an import
    attribute of `type: json`. Vite 8.3.8 bundles a resolved `.json` file, at
    `node_modules/vite/dist/node/chunks/node.js:38081`.
  - Commit `fe7af4236` of the same day keeps each resolved JSON file in the
    config bundle and records its bytes as a setup input, at
    `vite-config-bundle.ts:132-134`. Its test at
    `tests/sidecar_vite_config_loading.test.ts:123` covers default and named
    imports of an installed manifest and of another installed JSON file, on
    both sides of Changes. D must keep
    that test passing, because JSON imports are among the bundler rules that
    move into the hooks.
- **Related:**
  - `plans/follow-ups/vite-setup-error-location.md`: D replaces the config
    bundle that builds the error locator, so D must return a per-file
    locator.
  - `plans/follow-ups/vite-setup-read-time-evidence.md`: the load hook of D
    can take the read-time digest of each config module.
  - `plans/follow-ups/vite-base-workspace-export.md`: same code. Its fix goes
    inside `ViteLookup`, which the config bundle and the resolve hook of D
    both call. After D, each import of the Vite config resolves through Node
    and `ViteLookup.sync`, so the Node form of that fix covers it.
  - `plans/follow-ups/workspace-import-resolution-record.md`: same code. The
    Vite part of that record must reach the resolve hook of D.
  - `plans/follow-ups/vite-config-request-kind.md`: same code. Its options A
    and B give the config bundle and its run-time loads their own module
    paths. After D here, the resolve hook of D must use those module paths.
  - `plans/follow-ups/vite-config-entry-confinement.md`: same code. Its
    option D checks the location of each config entry inside
    `bundleViteConfig`, before esbuild reads the file. D here must keep that
    check in its resolve or load hook.
  - `plans/follow-ups/storybook-preset-outside-roots.md`: the same code. Its
    option C changes `recordLocalModule`, at
    `packages/mokly/src/sidecar/vite-config-resolution.ts:129`, which the
    resolve hook calls at `:78`. That record holds each repository file that
    Node resolves while the config loads. The resolve hook of D here must keep
    that record.
  - `plans/follow-ups/base-extraction-committed-links.md` and
    `plans/follow-ups/vite-outside-env-directory.md`: weak links. Both rely on
    the `__dirname` define of each config module, at
    `packages/mokly/src/sidecar/vite-config-source.ts:34`. D replaces that
    define, because Node then binds the values of the module's own file.
- **Recommendation:** D. Node then binds every `import.meta` value and every
  import of a config module to its own file, so no value needs a hand copy.
- **Action:** fix after merge, apply D, because D replaces the config loader
  of the adapter, which is a Large change.
