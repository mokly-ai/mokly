# The Next.js plugin reads the source root's files

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-29, from the branch
  `calummoore/storybook-track-h-storybook-setup-on-mc34`, track H of the
  Storybook support plan: the options check of
  [track H decision 1](../storybook-support.md#track-h-decision-1-nextfont-in-nextjs-code-under-vite)
  listed it outside the scope of that decision. Updated the same day for
  finding 205 of round 1 of the implementation review of that branch, whose
  fix names the directory that option B uses.
- **Location:**
  - `node_modules/@storybook/nextjs-vite/dist/preset.js:2011-2013`, version
    10.6.2, where the preset gives the plugins their `dir`.
  - `node_modules/vite-plugin-storybook-nextjs/dist/index.js`, version
    10.6.2: line 812 defaults `dir` to `process.cwd()`, and line 269 reads
    `process.cwd()` for local fonts.
  - `packages/mokly/src/sidecar/storybook-vite-presets.ts:116` at commit
    `3d4b495db`, `frameworkPreset`, which wraps the preset's `viteFinal`. The
    fix of a nested Next.js preset on the branch
    `calummoore/storybook-track-h-storybook-setup-on-mc34` moves this code to
    `withNextPostcss` in
    `packages/mokly/src/sidecar/storybook-vite-adapters.ts`. Option B changes
    the code that then holds it.
  - `packages/mokly/src/sidecar/README.md:877-880` at commit `3d4b495db`,
    which describes `frameworkPreset`. The same README now describes
    `withNextPostcss` in its entry for `storybook-vite-adapters.ts`.
  - `loadStorybookVite` in `packages/mokly/src/sidecar/storybook-vite.ts`,
    the Storybook load, which names the folder's Storybook working directory.
    Option B uses that value.
  - `tests/fixtures/storybook_vite.ts:23`, the Storybook folder
    `packages/ui/.storybook` of the `nextjs-vite` render test at
    `tests/sidecar_vite_storybook.test.ts:156-167`.
  - `docs/guides/authoring/storybook.md`, section "Use the Storybook Vite
    setup", where option A states the rule.
- **Reason:** It is a defect of the Next.js support under the adapter, not of
  the `next/font` decision that the check reviewed, and its test needs a new
  fixture with a Next.js config in a package folder.

- **Source:** Review: the options check of track H decision 1, on 2026-11-29.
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
    parent of the folder (`docs/protocol/mokly-vite-adapter.md:75-77`). The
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
    `crates/mokly-sidecar/src/process_factory.rs:102`). So in Mokly,
    `process.cwd()` is the source root.
  - The font plugin of the same package reads `process.cwd()` itself (line
    269). Mokly's setup uses Vite's mode `development`
    (`docs/protocol/mokly-vite-adapter.md:73-74`). In that mode, the font
    plugin joins `process.cwd()` with the importer's path (lines 273 and 282
    to 286). It writes the result into the font CSS as `url(/@fs/{path})`,
    and it reads no font file (lines 164 and 170).
  - The SWC options give the importer's path relative to `dir` (line 509). A
    read-only probe of Next's SWC font transform on 2026-11-29 showed it in
    the import query, as `"path":"app/fonts.js"`. So today, with `dir` equal
    to `process.cwd()`, each `next/font/local` path is right. Each change of
    `dir` alone makes it wrong.
  - Today no render reaches these paths. The virtual font module that the
    plugin serves for `next/font` calls `document.getElementById`
    (`dist/index.js:239`), and Node has no `document`. A story that imports a
    Google font fails with `document is not defined`. Track H decision 1 of
    the Storybook support plan decides how `next/font` works under the
    adapter.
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
  files, and the jsconfig of the source root, not of `apps/web`. The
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
    `framework.options.nextConfigPath` in `main.*` to its Next.js config.
    Cost: each such project adds an option that its own Storybook does not
    need. The option also makes `dir` differ from `process.cwd()`, so the
    `next/font/local` paths become wrong. Effort: Small.
  - **B.** When `main.*` gives no `nextConfigPath`, Mokly gives the plugins
    the folder's Storybook working directory, the folder's parent, as `dir`.
    It takes the value that `loadStorybookVite` names for a relative
    `viteConfigPath`, so every relative Storybook input that Mokly sets uses
    one directory. The code that hides `root` from the preset's `viteFinal`
    passes that hook framework options whose `nextConfigPath` names a file in
    the folder's parent. The preset reads only the directory of that path. A
    test beside the `nextjs-vite` render test adds a Next.js config and an
    env file in a package folder, and the README text of that code changes.
    Cost: it relies on that private detail of the preset. It also
    makes the `next/font/local` paths wrong, so the branch that makes
    `next/font` work builds those paths from `dir`. Effort: Small.
  - **C.** Mokly contributes a change to `@storybook/nextjs-vite` and
    `vite-plugin-storybook-nextjs`. Without `nextConfigPath`, the plugins take
    their directory from the `root` that their own `config` hooks get, which
    Storybook sets to the folder's parent. They use it for each file that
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
- **Wider fix:** C. It gives the plugins one project directory for each file
  that they read, also for local fonts. B corrects only `dir`, and only in
  Mokly. The branch that applies B keeps C in a new item, because C needs a
  release of another project.
- **Previous examples:** Design call H10 of the Storybook support plan, made
  on 2026-11-28, is the same class. It set the Vite root of a setup with a
  Storybook folder to the parent of that folder. That rule also holds for
  `app()`, the setup that loads the Vite config of that parent. Before it,
  the root was the configuration directory. The rule is at
  `docs/protocol/mokly-vite-adapter.md:75-77`.
- **Related:**
  - `plans/follow-ups/nextjs-vite-global-window.md`: the same plugin package.
    Its option C and option C of this item can be one contribution to
    `vite-plugin-storybook-nextjs`.
  - Track H decision 1 of the Storybook support plan waits for the user
    since 2026-11-29. It decides how `next/font` works under the adapter.
    Its options E and F import each local font file as an asset, and its
    option G contributes a server form of the font module to the same
    plugin. After A or B, each of them must build the local font paths from
    `dir`, not from `process.cwd()`. B does not wait for that answer,
    because `next/font` fails today for every `dir`.
  - `plans/follow-ups/vite-version-range-ci.md`: work that waits for the
    answer. Option C here needs Mokly's tests to cover a new Storybook
    release, and that item decides how the tests cover a Storybook release.
  - `plans/follow-ups/vite-virtual-module-entry-name.md`: the same plugin
    package. That item decides how the `next/font` failure in the virtual
    font module of the plugin reads, and track H decision 1 decides whether
    the failure stays. The local font paths of this item show only after
    that failure goes.
  - `plans/follow-ups/vite-config-entry-confinement.md`: a weak link. Its
    check of a config entry runs on the file that a relative
    `viteConfigPath` names after the same resolution against the folder's
    parent. The two fixes share no code.
- **Recommendation:** B. At Small effort, the plugins read the project of the
  folder's parent, which the protocol already names as the root of the
  setup, and no project changes its `main.*`. C best protects the codebase,
  but it waits for a release of another project, so a Mokly branch cannot
  apply it alone.
- **Action:** fix after merge, apply B, because the check found it outside
  the `next/font` decision that it reviewed, and B follows the rule in force
  that the folder's parent is the root of Storybook's setup.
