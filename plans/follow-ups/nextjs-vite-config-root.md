# The Next.js plugin reads the source root's files

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-29, from the branch
  `calummoore/storybook-track-h-storybook-setup-on-mc34`, track H of the
  Storybook support plan: the options check of track H decision 1, on
  `next/font` in Next.js code under Vite, listed it outside the scope of that
  decision. Updated the same day for
  finding 205 of round 1 of the implementation review of that branch, whose
  fix names the directory that option B uses. Updated again the same day for
  round 2 of that review: finding 304 links this item from the status line
  of the Storybook setup page, and the check of that finding found the case
  of a relative `nextConfigPath` outside the scope of round 2. A fresh check
  of the item the same day added the lines of commit `1532fd291`. Updated on
  2026-11-30 for commit `aa2307144`, which built the `next/font` server form
  and builds each `next/font/local` path from `dir`.
- **Location:** Each line of Mokly code in this item is a line at commit
  `1532fd291`, unless the item names another commit. Each line of a doc or a
  guide is a line at commit `aa2307144`.
  - `node_modules/@storybook/nextjs-vite/dist/preset.js:2011-2013`, version
    10.6.2, where the preset gives the plugins their `dir`: the directory of
    `nextConfigPath`, which stays relative for a relative path.
  - `node_modules/vite-plugin-storybook-nextjs/dist/index.js`, version
    10.6.2: line 812 defaults `dir` to `process.cwd()`, line 813 resolves a
    relative `dir` from `process.cwd()`, and line 269 reads `process.cwd()`
    for local fonts.
  - `packages/mokly/src/sidecar/storybook-load.ts:104-111`, Mokly's wrapper
    of the preset's `viteFinal`. It passes `options` on to the preset, and it
    gives `withNextPostcss` only `config` and a callback.
  - `packages/mokly/src/sidecar/storybook-load.ts:120-128`, Mokly's wrapper
    of the plugin factory. Line 125 gives `refreshNextEnv` the `dir` option
    of the plugins as it is, also a relative one.
  - `packages/mokly/src/sidecar/storybook-load.ts:129-130` at commit
    `aa2307144`, where the same wrapper gives the `dir` option to
    `refreshNextEnv` and to `withNextFonts`.
  - `packages/mokly/src/sidecar/storybook-vite-next-fonts.ts:50-68` at commit
    `aa2307144`, `localFontRequest`, which rewrites the path of each
    `next/font/local` request from `dir` to `process.cwd()`.
  - `packages/mokly/src/sidecar/storybook-vite-adapters.ts`. Its shared
    setup of a preset load, `StorybookPresetSetup` at lines 14-17, holds
    only `env` and `repairPostcss`. `withNextPostcss`, at lines 38-56, hides
    `root` from the preset's `viteFinal`. `refreshNextEnv`, at lines 58-80,
    loads the Next.js dotenv files from its directory at lines 74 and 79,
    or from `process.cwd()` without one, at line 61.
  - `loadStorybookVite` at `packages/mokly/src/sidecar/storybook-vite.ts:53`,
    the Storybook load. Line 60 names the folder's Storybook working
    directory, and lines 62-66 build the shared setup. Option B uses both.
  - `packages/mokly/src/sidecar/storybook-vite-presets.ts:116` at commit
    `3d4b495db`, `frameworkPreset`, which wraps the preset's `viteFinal`.
    Commit `bc8205768` moved this code to `withNextPostcss`. Option B changes
    the code that now holds it.
  - `packages/mokly/src/sidecar/README.md:877-880` at commit `3d4b495db`,
    which describes `frameworkPreset`, and lines 939-953 of the same README
    at commit `1532fd291`, its entry for `storybook-vite-adapters.ts`, which
    describes `withNextPostcss` and `refreshNextEnv`.
  - `tests/fixtures/storybook_vite.ts:23`, the Storybook folder
    `packages/ui/.storybook` of the `nextjs-vite` render test at
    `tests/sidecar_vite_storybook.test.ts:156-167`.
  - `docs/guides/authoring/storybook.md:90`, section "Use the Storybook Vite
    setup", where option A states the rule.
  - `docs/protocol/mokly-vite-adapter-storybook.md:3`, the status line that
    names both cases of this item for the Next.js dotenv paragraph at lines
    78-81.
- **Reason:** It is a defect of the Next.js support under the adapter, not of
  the `next/font` decision that the check reviewed, and its test needs a
  package folder with an env file and no `nextConfigPath` or a relative one.

- **Source:** Review: the options check of the decision on `next/font` in
  Next.js code under Vite, on 2026-11-29.
- **Category:** Product bug.
- **Terms:**
  - **Vite adapter:** the optional compile path that compiles a catalogue's
    JavaScript through the project's own Vite setup, before Mokly renders it
    to HTML in Node.
  - **Source root:** the directory of one comparison side that the sidecar
    compiles: the working repository for the head, and the extracted base
    commit for the base.
  - **Storybook folder:** the folder of one Storybook setup, such as
    `.storybook`, with its `main.*` and `preview.*` files.
  - **`vite-plugin-storybook-nextjs`:** the Vite plugins of the Storybook
    framework `@storybook/nextjs-vite`, which compile Next.js code and bring
    features such as `next/font`.
  - **`nextConfigPath`:** a framework option of `@storybook/nextjs-vite` in
    `main.*`, whose type says "The path to the Next.js configuration file".
- **Background:**
  - Under the Vite adapter, Mokly loads Storybook's merged setup for each
    Storybook folder. Unless the setup sets a root, its Vite root is the
    parent of the folder (`docs/protocol/mokly-vite-adapter-setups.md:56-58`
    ([Command, Mode, And Root](../../docs/protocol/mokly-vite-adapter-setups.md#command-mode-and-root):
    "Unless the setup sets a root, the ...")). The
    Storybook setup page says that this is as in the folder's own Storybook
    (`docs/protocol/mokly-vite-adapter-storybook.md:21-22`).
  - Storybook does the same. Its Vite builder sets `root` to the parent of
    the config folder (`node_modules/@storybook/builder-vite/dist/index.js:1606`
    and `:1616`). `storybook dev` and `storybook build` take `./.storybook` of
    the directory where they start as the default config folder
    (`node_modules/storybook/dist/bin/core.js:4871` and `:4814`). So by
    default, a folder's own Storybook starts in the folder's parent.
  - The preset of `@storybook/nextjs-vite` 10.6.2 creates the plugins with
    `dir` set to the directory of `nextConfigPath`. When `main.*` gives no
    such option, `dir` is `undefined` (`preset.js:2011-2013`).
  - The plugins then use `process.cwd()` (`dist/index.js:812`). From that
    directory they load `next.config.*` (line 814), Next's env files through
    `@next/env` (lines 59 and 70), and the jsconfig or tsconfig and the
    `pages` and `app` folders (line 580).
  - Each sidecar process keeps the canonical source root as its working
    directory for its whole life (`docs/protocol/mokly-sidecar-modules.md:9-11`,
    `crates/mokly-sidecar/src/process_factory.rs:110`). So in Mokly,
    `process.cwd()` is the source root.
  - A relative `nextConfigPath`, such as `"./next.config.mjs"`, gives the
    plugins a relative `dir`, such as `"."` (`preset.js:2011`). The plugins
    resolve it with `resolve` of `pathe` (`dist/index.js:813`), so from
    `process.cwd()` too. In the folder's own Storybook, which starts in the
    folder's parent by default, the same path resolves from the folder's
    parent.
  - Mokly's wrapper of the plugin factory gives `refreshNextEnv` the same
    `dir` (`packages/mokly/src/sidecar/storybook-load.ts:125`).
    `refreshNextEnv` passes it to `loadEnvConfig` of `@next/env`
    (`packages/mokly/src/sidecar/storybook-vite-adapters.ts:74` and `:79`).
    `loadEnvConfig` joins the directory with each env file name, so a
    relative directory also resolves from `process.cwd()`. So Mokly's load of
    the Next.js dotenv files follows the directory of the plugins.
  - The Storybook setup page says that, under `@storybook/nextjs-vite`,
    Next.js loads dotenv files for the setup of each folder
    (`docs/protocol/mokly-vite-adapter-storybook.md:79-82`
    ([Storybook Env Values](../../docs/protocol/mokly-vite-adapter-storybook.md#storybook-env-values):
    "Under `@storybook/nextjs-vite`, Next.js loads dotenv files for ...")). Its
    decision
    rejects one set of values from the source root for every folder (lines
    83-87). Since 2026-11-29, its status line names the two cases of this
    item as not available yet.
  - The font plugin of the same package reads `process.cwd()` itself (line
    269). Mokly's setup uses Vite's mode `development`
    (`docs/protocol/mokly-vite-adapter-setups.md:53-54`
    ([Command, Mode, And Root](../../docs/protocol/mokly-vite-adapter-setups.md#command-mode-and-root):
    "Mokly loads each setup with Vite's command ...")). In that mode, the font
    plugin joins `process.cwd()` with the importer's path (lines 273 and 282
    to 286). It writes the result into the font CSS as `url(/@fs/{path})`,
    and it reads no font file (lines 164 and 170).
  - The SWC options give the importer's path relative to `dir` (line 509). A
    read-only probe of Next's SWC font transform on 2026-11-29 showed it in
    the import query, as `"path":"app/fonts.js"`. Mokly's font adapter,
    `localFontRequest` in
    `packages/mokly/src/sidecar/storybook-vite-next-fonts.ts`, rewrites that
    path from `dir` to `process.cwd()` before the font plugin reads it. So
    each `next/font/local` path is right for each `dir`. The font test
    `tests/sidecar_vite_storybook_fonts.test.ts` gives the plugins the `dir`
    `packages/ui` through an absolute `nextConfigPath`, and its local font
    files reach the output.
  - Before commit `aa2307144`, no render reached these paths. The virtual
    font module that the plugin serves for `next/font` calls
    `document.getElementById` (`dist/index.js:239`), and Node has no
    `document`. So a story that imported a Google font failed with
    `document is not defined`. On 2026-11-30 the user chose how `next/font`
    works under the adapter: a server form of the font module gives the font
    CSS to style collection, and it imports each `next/font/local` file as a
    Mokly asset. Commit `aa2307144` built that choice in Vite's server
    environment. So the font CSS reaches each document through style
    collection, and each `next/font/local` file is a delivered asset.
  - At commit `3d4b495db`, `frameworkPreset` hides `root` and the PostCSS
    search path from the preset's `viteFinal`, and it adds them back after
    (lines 132 and 143 of `storybook-vite-presets.ts`). So the preset repairs
    no PostCSS file on disk. `withNextPostcss` keeps this behaviour after the
    move.
  - Storybook resolves a relative `viteConfigPath` builder option against
    `process.cwd()`, the directory where Storybook starts. Its type says so
    at `node_modules/@storybook/builder-vite/dist/index.d.ts:14`, and Vite
    resolves the path at `node_modules/vite/dist/node/chunks/node.js:37967`.
    On 2026-11-29 the
    review of the branch `calummoore/storybook-track-h-storybook-setup-on-mc34`
    found that Mokly resolved it against the source root. The fix of that
    branch resolves it against the folder's parent.
  - That fix names the folder's parent once, in the Storybook load
    `loadStorybookVite`, as the folder's Storybook working directory: the
    directory that stands in for Storybook's `process.cwd()` in Mokly.
- **Problem:** For a Storybook folder whose parent is not the source root,
  such as `apps/web/.storybook`, the plugins read the Next.js config, the env
  files, and the jsconfig of the source root, not of `apps/web`, when
  `main.*` gives no `nextConfigPath`. A relative `nextConfigPath` in such a
  folder also resolves from the source root, not from `apps/web`. The
  `nextjs-vite` fixture has its folder at `packages/ui/.storybook`, but it
  has no Next.js config or env file, so no test shows the difference.
- **Impact if no action:** The stories of a Next.js package in a monorepo
  compile without their own `next.config.*` settings, `NEXT_PUBLIC_*`
  values, and jsconfig options. So they can render differently from their
  own Storybook.
- **Root question:** From which directory does the Next.js plugin of a
  Storybook folder read its Next.js project in Mokly?
- **Options:**
  - **A.** Keep the plugins' default. The Storybook guide states that a
    Next.js Storybook folder whose parent is not the source root sets
    `framework.options.nextConfigPath` in `main.*` to the absolute path of
    its Next.js config, such as a path built from `import.meta.dirname`. A
    relative path resolves from the source root, so the guide asks for an
    absolute one. Cost: each such project adds an option that its own
    Storybook does not need, and a relative path that works in its own
    Storybook still reads the files of another directory. The
    `next/font/local` paths stay right, because Mokly's font adapter builds
    them from `dir`. Effort: Small.
  - **B.** Mokly gives the plugins the project directory of the folder's own
    Storybook:
    - When `main.*` gives no `nextConfigPath`, `dir` is the folder's
      Storybook working directory, the folder's parent. A relative
      `nextConfigPath` resolves from the same directory.
    - The directory is the value that `loadStorybookVite` names at line 60
      for a relative `viteConfigPath`, so every relative Storybook input that
      Mokly sets uses one directory. The shared setup that
      `loadStorybookVite` builds at lines 62-66 also carries it to the
      adapters.
    - The wrapper of the preset's `viteFinal` at `storybook-load.ts:104-111`
      passes the preset a copy of `options` whose
      `presets.apply("frameworkOptions")` gives an absolute `nextConfigPath`
      in that directory, in both cases. The preset reads only the directory
      of that path, at `preset.js:2011`.
    - The plugin wrapper at `storybook-load.ts:125` then gives
      `refreshNextEnv` the same absolute directory.
    - A test beside the `nextjs-vite` render test adds a Next.js config and
      an env file in a package folder, with no `nextConfigPath` and with a
      relative one. The font fixture at
      `tests/fixtures/storybook_vite_fonts.ts:20-26` of commit `aa2307144`
      already writes
      `packages/ui/next.config.mjs` with an absolute `nextConfigPath`, so the
      test can start from it.
    - The README text of that code changes. In
      `packages/mokly/src/sidecar/README.md`, these are the plugin factory
      line of the entry of `storybook-load.ts`, the entry of
      `storybook-vite-adapters.ts`, and the entry of
      `storybook-vite-next-fonts.ts`, which gets the `dir` of the factory.
    - Cost: it relies on that private detail of the preset. The plugin
      wrapper also gives the new `dir` to `withNextFonts`, so the
      `next/font/local` paths stay right.
    - Effort: Small.
  - **C.** Mokly contributes a change to `@storybook/nextjs-vite` and
    `vite-plugin-storybook-nextjs`. Without `nextConfigPath`, the plugins take
    their directory from the `root` that their own `config` hooks get, which
    Storybook sets to the folder's parent. They resolve a relative
    `nextConfigPath` from that root too. They use it for each file that
    they read, also for local fonts. The preset's `viteFinal` cannot read
    that root, because Mokly hides it there. Mokly then needs no private
    detail. It waits for a Storybook release with that change, and for
    Mokly's tests to cover that release. Today the tests run only Storybook
    10.6.2, as `plans/follow-ups/vite-version-range-ci.md` records. A or B
    applies until then. Effort: Large.
- **Left out:**
  - Load the setup of each folder, or run each of its plugin hooks, with the
    folder's parent as the working directory, also through a replaced
    `process.cwd`: each sidecar process keeps one working directory for its
    whole life, also in delayed callbacks, and several Storybook folders
    share one process.
  - Change nothing: the stories of a folder whose parent is not the source
    root then compile with the Next.js files of the source root, which fails
    the goal.
  - Reject a relative `nextConfigPath`, or warn about it: this adds a new
    build error or new terminal text that no requirement states, and B
    removes the case at about the same cost.
- **Wider fix:** C. It gives the plugins one project directory for each file
  that they read, also for local fonts. B corrects only `dir`, and only in
  Mokly. The branch that applies B keeps C in a new item, because C needs a
  release of another project.
- **Previous examples:**
  - A design call of 2026-11-28 on the branch
    `calummoore/storybook-track-h-storybook-setup-on-mc34` is the same class.
    It set the Vite root of a setup with a Storybook folder to the parent of
    that folder. That rule also holds for `app()`, the setup that
    loads the Vite config of that parent. Before it, the root was the
    configuration directory. The rule is at
    `docs/protocol/mokly-vite-adapter-setups.md:56-58`
    ([Command, Mode, And Root](../../docs/protocol/mokly-vite-adapter-setups.md#command-mode-and-root):
    "Unless the setup sets a root, the ...").
  - The review of the branch
    `calummoore/storybook-track-h-storybook-setup-on-mc34` found the same
    class for a relative `viteConfigPath` on 2026-11-29. Mokly resolved it
    from the source root. Commit `bc8205768` resolves it from the folder's
    parent.
- **Related:**
  - `plans/follow-ups/nextjs-vite-global-window.md`: the same plugin package.
    Its option C and option C of this item can be one contribution to
    `vite-plugin-storybook-nextjs`.
  - `plans/follow-ups/vite-version-range-ci.md`: work that waits for the
    answer. Option C here needs Mokly's tests to cover a new Storybook
    release, and that item decides how the tests cover a Storybook release.
  - `plans/follow-ups/vite-virtual-module-entry-name.md`: the same plugin
    package. That item decides how a failure in a virtual module reads. Its
    `next/font` case, the failure of the virtual font module of the plugin,
    is gone since commit `aa2307144` for the module shape of the plugin
    release 10.6.2. A plugin release whose font module has another shape
    keeps the browser form, and the failure comes back. The two fixes share
    no code.
  - `plans/follow-ups/vite-config-entry-confinement.md`: a weak link. Its
    check of a config entry runs on the file that a relative
    `viteConfigPath` names after the same resolution against the folder's
    parent. The two fixes share no code.
  - `plans/follow-ups/vite-output-two-checkouts.md`: the same code, the font
    test and `localFontRequest`. Its option D builds a Vite Storybook fixture
    with a local font in two folders and compares every generated file. So
    it shows whether a change here of the directory of the local font paths
    makes the font names or files depend on the checkout folder.
  - [nextjs-dotenv-other-node-env.md](./nextjs-dotenv-other-node-env.md): the
    same `refreshNextEnv` function. That item decides which dotenv names the
    read hook accepts under each `NODE_ENV`.
  - [test-fixture-file-url-paths.md](./test-fixture-file-url-paths.md):
    options that interact. That item gives each test fixture a native path to
    its own files, and its option C adds one fixture helper for it. The test
    of B here starts from the font fixture, which builds its absolute
    `nextConfigPath` with `fileURLToPath`. Build each file path of the new
    fixture in the same way, or with that helper when it lands first. Each
    option there keeps an absolute `nextConfigPath`, so B here does not change
    those tests.
  - [sidecar-readme-split.md](./sidecar-readme-split.md): a weak link, the same
    file. Its options B and C move or rewrite the text of
    `packages/mokly/src/sidecar/README.md` that the **Location** here names, so
    a line pointer here can move. Neither item waits for the other.
  - [storybook-guide-passes-300-lines.md](./storybook-guide-passes-300-lines.md): the same file. Its split moves the section "Use the Storybook Vite setup" that this item cites to a new guide. The branch that lands second updates the path and the line. Neither item waits for the other.
- **Recommendation:** B. At Small effort, the plugins read the project of the
  folder's parent in both cases, which the protocol already names as the
  root of the setup, and no project changes its `main.*`. C best protects
  the codebase, but it waits for a release of another project, so a Mokly
  branch cannot apply it alone.
- **Action:** fix after merge, apply B, because the check found it outside
  the `next/font` decision that it reviewed, and B follows the rule in force
  that the folder's parent is the root of Storybook's setup.
- **Done when:** The code and `docs/protocol/mokly-vite-adapter-storybook.md`
  agree on the directory from which a Next.js Storybook folder whose parent
  is not the source root reads its Next.js config and its dotenv files, with
  no `nextConfigPath` and with a relative one. A test shows both cases. The
  status line of that page then has no sentence on `@storybook/nextjs-vite`.
