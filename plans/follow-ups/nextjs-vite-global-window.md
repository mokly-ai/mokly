# Next.js `typeof window` guards take the browser path

- **Severity:** High. **Likelihood:** Common. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-29, from the branch
  `calummoore/storybook-track-h-storybook-setup-on-mc34`, track H of the
  Storybook support plan: the options check of track H decision 1, on
  `next/font` in Next.js code under Vite, listed it outside the scope of that
  decision.
- **Location:**
  - `node_modules/vite-plugin-storybook-nextjs/dist/index.js`, version
    10.6.2: line 582 sets `isServerEnvironment`, line 492 passes
    `globalWindow`, line 447 turns it into `typeofs.window`, and line 78
    gives Next's `getDefineEnv` the setting `isClient: true`.
  - `packages/mokly/src/sidecar/storybook-vite-next-io.ts:54-72`,
    `swcAdapter`, where option A changes the SWC options.
  - `packages/mokly/src/sidecar/storybook-vite-plugins.ts:19-54`,
    `storybookEnvPlugin`, which
    `packages/mokly/src/sidecar/storybook-vite.ts:143` applies to each plugin
    of Storybook's setup. Option A adds a wrapper of the same kind there.
  - `tests/sidecar_vite_storybook.test.ts:172-183`, the render test of the
    `nextjs-vite` framework, beside which option A adds its test.
  - `packages/mokly/src/sidecar/README.md:1090-1096`, the entry of
    `storybook-vite-next-io.ts`, which describes the SWC adapter, and
    `:1088-1094`, the entry of `storybook-vite-plugins.ts`, which describes
    `storybookEnvPlugin`.
  - `docs/protocol/mokly-vite-adapter-storybook.md`, section "Storybook's
    Merged Setup", where option A adds its rule.
  - `docs/guides/authoring/storybook.md`, section "Use the Storybook Vite
    setup", where option B states the limit.
- **Reason:** Option A changes how Storybook's merged setup compiles the
  project's own modules, so it waits for a user decision.

- **Source:** Review: the options check of the decision on `next/font` in
  Next.js code under Vite, on 2026-11-29.
- **Category:** Product bug.
- **Terms:**
  - **Vite adapter:** the optional compile path that compiles a catalogue's
    JavaScript through the project's own Vite setup, before Mokly renders it
    to HTML in Node.
  - **Storybook's merged setup:** the Vite setup that Storybook's preset
    loader builds for one Storybook folder, with the plugins of its
    framework.
  - **`vite-plugin-storybook-nextjs`:** the Vite plugins of the Storybook
    framework `@storybook/nextjs-vite`, which compile Next.js code with
    Next's SWC compiler and bring features such as `next/font`.
  - **SWC adapter:** the module that `swcAdapter` builds in place of the SWC
    module that this plugin imports from `next/dist/build/swc/index.js`.
  - **Optional file:** the file that the `compiler.config` field of the
    configuration names, as in
    `{ "compiler": { "name": "vite", "config": "mokly.vite.config.ts" } }`,
    whose default export can change Storybook's setup for Mokly. The user
    chose the `compiler` field on 2026-12-06. It replaced the `vite` field
    and its `vite.config` option.
- **Background:**
  - On 2026-11-06 the user chose to keep the server render of stories.
    Mokly renders each story and screen to static HTML in Node, with no DOM
    emulator. The user rejected a DOM emulator and a browser capture of
    stories.
  - On 2026-11-06 the user also chose that a catalogue with a Storybook
    folder loads Storybook's merged setup for every JavaScript entry. So
    stories compile as in their own Storybook. On 2026-12-03 the user chose
    parts, option E, "parts as the unit of setup", which replaced that rule.
    A part is one product of the catalogue. Each Storybook folder of the
    parts gets Storybook's merged setup, and the entries of a part without a
    Storybook folder use the app setup of the part's base folder. The section
    "Storybook's Merged Setup" of `docs/protocol/mokly-vite-adapter-storybook.md`
    and `docs/protocol/mokly-vite-adapter-folder-graphs.md:81-85` state the
    rule. Mokly builds the app setup of a part since 2026-12-08, so those
    entries no longer run in the graph of the first Storybook folder.
  - Mokly already changes that setup for the Node render. A design call of
    2026-11-06 removes Storybook's browser-only plugins. A design call of
    2026-11-27 removes the define of the whole `import.meta.env` object of
    Storybook's env plugin for Vite's server environment. The sections
    "Storybook's Merged Setup" and "Storybook Env Values" of the same page
    state both changes.
  - On 2026-11-30 the user chose how `next/font` works under the adapter:
    Mokly gives the font module of this plugin a server form, and the font
    CSS reaches each document through style collection. Commit `aa2307144`
    built it. The user did not choose a server form inside this plugin, so
    option C of this item shares no contribution with a font change.
  - The plugin compiles each project module outside `node_modules` with SWC
    (`dist/index.js:598`). It passes `globalWindow: !isServerEnvironment`
    (line 492). `isServerEnvironment` is `false` unless `process.env.VITEST`
    is `"true"` when the plugin loads (line 582, and `isVitestEnv` in
    `dist/_node-chunks/chunk-XHWJRXAB.js:15`).
  - The plugin's own copy of Next's `getBaseSWCOptions` (line 402) then sets
    `jsc.transform.optimizer.globals.typeofs.window` to `"object"` (line
    447). Next's client compiler does the same, in
    `node_modules/next/dist/build/swc/options.js:123`. Next's server compiler
    sets `"undefined"`.
  - The env plugin of the same package, `vite-plugin-storybook-nextjs-env`
    (line 67), calls Next's `getDefineEnv` with `isClient: true` (line 78).
    So Vite defines `process.browser` as `true`
    (`node_modules/next/dist/build/define-env.js:131`).
  - The plugin also keeps other client settings: the browser targets (line
    533), `isServerCompiler: false` (line 545), and
    `process.env.NEXT_RUNTIME` as `''` (`define-env.js:79`).
  - Mokly's own compile code never replaces `typeof window`. So with Mokly's
    default compile, which uses esbuild, and under a `@storybook/react-vite`
    setup, a render reads the value of Node, `"undefined"`.
- **Problem:** Under `@storybook/nextjs-vite`, a `typeof window` guard in the
  project's own code takes its browser path in Mokly's Node render. A
  read-only probe on 2026-11-29 compiled
  `typeof window === "undefined" ? "server" : "browser"` with Next's SWC
  binding and `typeofs.window: "object"`, and got
  `"object" === "undefined" ? "server" : "browser"`. With `"undefined"`, it
  got `"undefined" === "undefined" ? "server" : "browser"`.
- **Impact if no action:** A story or screen whose guard protects
  browser-only code, such as a call of `window.matchMedia`, fails its render
  in Mokly. The same code renders in its own Storybook, in Next's server
  render, and on every other compile path of Mokly.
- **Root question:** How do the browser guards of Next.js code work in
  Mokly's Node render?
- **Options:**
  - **A.** Under the adapter, Mokly gives Next.js modules the server values
    of the two browser checks. The SWC adapter sets `typeofs.window` to
    `"undefined"`, as Next's server compiler does. A wrapper of
    `vite-plugin-storybook-nextjs-env`, applied where `storybookEnvPlugin`
    is applied, defines `process.browser` as `false` for the server
    environment. The other client settings stay. A test renders a
    `nextjs-vite` story with a guard. The sidecar README and the Storybook
    setup page state the rule. Cost: Mokly depends on the private shape of
    the plugin's SWC options. A guard whose browser branch works in Node now
    renders its server branch, unlike in Storybook. Effort: Small.
  - **B.** Keep the browser compile. The Storybook guide states that under
    `@storybook/nextjs-vite`, a `typeof window` check in the project's own
    code is always true in Mokly's render. So browser-only code belongs in
    `useEffect`, which a server render does not run. Cost: code that works in
    its own Storybook and in Next's server render still fails in Mokly.
    Effort: Small.
  - **C.** Mokly contributes a server mode to `vite-plugin-storybook-nextjs`.
    In Vite's server environment, the plugin compiles with
    `globalWindow: false` and Node targets, as it already does under Vitest
    with a Node environment. Its env plugin defines `process.browser` as
    `false` there. Mokly then needs no knowledge of the plugin's options. It
    waits for a Storybook release with that change, and for Mokly's tests to
    cover that release. Today the tests run only Storybook 10.6.2, as
    `plans/follow-ups/vite-version-range-ci.md` records. A or B applies until
    then. Effort: Large.
- **Left out:**
  - Set `VITEST` to `"true"` while the plugin loads, so that it takes its
    Vitest server path: the plugin then also drops its React aliases, at
    line 830, and gives Node versions of its Next.js mocks
    (`chunk-XHWJRXAB.js:16-18` and `:89-92`). So more of the compile differs
    from the folder's own Storybook than with A.
  - A global `window` or a DOM emulator in the render: the user rejected a
    DOM emulator on 2026-11-06. A global `window` also sends libraries such
    as Emotion down their browser path in every render.
  - Remove the plugin's SWC plugin in the optional file: Next's own SWC
    transforms, such as the `next/font` loaders, then do not run.
- **Wider fix:** C. It removes the browser compile where it starts, for every
  user of the plugin, and Mokly then needs no private detail. A is the
  structural fix inside Mokly.
- **Previous examples:** The removal of Storybook's browser-only plugins, in
  `storybookBrowserPlugins` at
  `packages/mokly/src/sidecar/storybook-vite-plugins.ts:5-16`. The removal of
  the whole `import.meta.env` define, in `storybookEnvPlugin` at lines 19 to
  54 of the same file. The font module of the same plugin read `document` in
  Node, until commit `aa2307144` gave it a server form.
- **Related:**
  - `plans/follow-ups/nextjs-vite-config-root.md`: the same plugin package.
    Its option C and option C of this item can be one contribution to
    `vite-plugin-storybook-nextjs`.
  - `plans/follow-ups/vite-version-range-ci.md`: work that waits for the
    answer. Option C here needs Mokly's tests to cover a new Storybook
    release, and that item decides how the tests cover a Storybook release.
  - [sidecar-readme-split.md](./sidecar-readme-split.md): a weak link, the same
    file. Its options B and C move or rewrite the text of
    `packages/mokly/src/sidecar/README.md` that the **Location** here names, so
    a line pointer here can move. Neither item waits for the other.
  - [storybook-guide-passes-300-lines.md](./storybook-guide-passes-300-lines.md):
    the same file, `docs/guides/authoring/storybook.md`. That item splits the
    guide into pages by concept. Its options A and B move the section "Use the
    Storybook Vite setup", which the **Location** here names, to a new page,
    such as `authoring/storybook-setup.md`. Option B here changes the text of
    that section, and that text then goes to the page that takes the section.
    The branch that lands second updates the path. Neither item waits for the
    other.
- **Recommendation:** A. At Small effort, it gives Next.js modules the server
  values of `typeof window` and `process.browser`, which every other compile
  path of Mokly already gives. C best protects the codebase, but it waits
  for a release of another project, so a Mokly branch cannot apply it alone.
- **Action:** ask the user, because A compiles the project's modules
  differently from their own Storybook, against the user's choice of
  2026-11-06 that stories compile as in their own Storybook, and no user
  decision covers that change.
