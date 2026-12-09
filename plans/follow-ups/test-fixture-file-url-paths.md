# Fixtures pass URL pathnames as file paths

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`,
  Milestone 38 review round 2 of `plans/storybook-support.md`: finding 504,
  its option C, which the final call split off, with the 13 other sites that
  its check found.
- **Location:**
  - Ten generated modules that give a `URL.pathname` to Storybook or Vite:
    `tests/sidecar_vite_storybook_load.test.ts:68`, `:141`, and `:234`,
    `tests/sidecar_vite_folder_graph_registry.test.ts:135`, `:221`, and
    `:222`, `tests/sidecar_vite_storybook_inputs.test.ts:22`,
    `tests/sidecar_vite_storybook.test.ts:155`,
    `tests/fixtures/storybook_renderer_styles.ts:38`, and
    `tests/fixtures/storybook_folder_graphs.ts:27`.
  - Three test processes that give a `URL.pathname` as the sidecar's
    `sourceRoot`: `tests/sidecar_storybook.test.ts:25-26`,
    `tests/helpers/storybook_setup.ts:18-19`, and
    `tests/sidecar_methods.test.ts:243-246`.
  - The fixed sites that use `fileURLToPath`:
    `tests/sidecar_vite_storybook_changes.test.ts:91-94` and
    `tests/fixtures/storybook_vite_fonts.ts:19-22`.
- **Reason:** The thirteen sites came before the fix round that review round
  2 checked, and its final call split the helper off, because the helper
  reaches test files that the fix round did not change.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Generated module:** a module, such as a Storybook `main.ts` or a Vite
    config, that a test writes as text into a temporary fixture project.
    Storybook, Vite, or the sidecar then loads it.
  - **File URL:** a `file:` URL, such as the `import.meta.url` of a module.
    It percent-encodes a space as `%20` and gives a Windows drive as
    `/C:/...` in its path part.
- **Background:**
  - Many Storybook and Vite tests write generated modules. Such a module
    builds the path of a file next to itself with
    `new URL('./name', import.meta.url).pathname`. It gives the result to
    Storybook or Vite as an addon, a preset, an alias target, or the
    `nextConfigPath` of the Next.js framework.
  - Storybook imports `main.ts` through a file URL, at
    `node_modules/storybook/dist/_node-chunks/chunk-6KVIAW36.js:739-740`. So
    `import.meta.url` is percent-encoded.
  - The Next.js preset gives its plugins the folder of `nextConfigPath`, at
    `node_modules/@storybook/nextjs-vite/dist/preset.js:2011`. Mokly loads the
    Next.js dotenv files from that folder, at
    `packages/mokly/src/sidecar/storybook-load.ts:129`.
  - `fileURLToPath` from `node:url` turns a file URL into a native path.
    `tests/fixtures/storybook_vite_fonts.ts:19-22` uses it.
  - On 2026-12-01 the branch fixed the Next.js `main.ts` of the dotenv test in
    `tests/sidecar_vite_storybook_changes.test.ts` with `fileURLToPath`, in
    commit `8dff91926`. That test compares the `.env.production` value of the
    head and the base side of Changes.
  - Each side of Changes imports its own copy of `main.ts`, because each
    setup of the base side comes from the base commit, under
    `docs/protocol/mokly-vite-adapter-inputs.md:123-125`
    ([The Base Side](../../docs/protocol/mokly-vite-adapter-inputs.md#the-base-side):
    "Each setup comes from the base configuration's ..."). The base checkout
    lives under the cache folder of the operating system, under
    `docs/protocol/mokly-base-cache.md:11`.
  - On macOS and Windows, CI runs only the Rust tests, under
    `docs/protocol/ci-verification.md:45`. So CI runs these Node tests on
    Linux only. The developer policy allows intentional Windows skips, under
    `docs/protocol/developer-test-commands.md:137-138`.
- **Problem:**
  - Thirteen sites still give a `URL.pathname` as a file path: the ten
    generated modules and the three `sourceRoot` values of the **Location**.
  - A read-only probe of 2026-12-01 gave `/tmp/a%20b/...` for a folder with
    a space, `/tmp/jos%C3%A9/...` for a non-ASCII letter, and `/C:/...` for a
    Windows file URL. `path.win32.resolve` turns the last one into
    `C:\C:\...`.
  - A space, a non-ASCII letter, `%`, `#`, or `?` in the temporary fixture
    root, or in the cache folder that holds a base checkout, starts the
    failure of a generated module. The three `sourceRoot` sites resolve
    against the URL of the test file itself, so such a character in the path
    of the checkout starts their failure. Nobody ran the tests under such a
    folder or on Windows.
  - This command lists the generated-module sites:
    `git grep -n "import.meta.url).pathname" -- tests`. The three
    `sourceRoot` sites put `.pathname` on its own line.
- **Impact if no action:** These tests can fail before they test their
  feature, on Windows or under a folder whose path holds such a character.
  Each new fixture that copies the pattern adds a site.
- **Root question:** How does each test fixture give Storybook, Vite, and the
  sidecar a native path to its own files, on every supported host and folder
  name, on both sides of a comparison?
- **Options:**
  - **A.** Convert each of the 13 sites with `fileURLToPath`, as the fixed
    dotenv test does. Cost: 13 edits in 9 files, and a new fixture can copy
    the old pattern again. Effort: Small.
  - **B.** Share one Next.js `main.*` fixture builder between the dotenv
    tests and the font test, with one path conversion. Cost: it covers only
    the Next.js site at `tests/sidecar_vite_storybook_load.test.ts:234` of
    the 13 sites. Effort: Medium.
  - **C.** Add one fixture helper that writes the expression for a file next
    to a generated module through `fileURLToPath`, with its `node:url`
    import, such as a `besideModule(name)` function in a new
    `tests/helpers/fixture_file_urls.ts`. Use it at the ten generated-module
    sites and at the two fixed ones, the dotenv test and the font fixture.
    Convert the three `sourceRoot` values with `fileURLToPath`. Keep an
    absolute `nextConfigPath` that `main.ts` builds from its own location.
    Cost: 11 test files and the new helper, and reruns of the slow Storybook
    and Vite test files. No product code changes. Effort: Medium.
- **Left out:**
  - A fixed path layout or a Windows skip: it hides the defect.
  - A path that the test process writes into `main.ts` after it creates the
    root: the base side would then read the head's file, because the base
    reads a path outside its checkout as it is, at
    `packages/mokly/src/sidecar/vite-base-env.ts:31-32`.
  - No `nextConfigPath`, or a relative one: the test then depends on the
    default Next.js folder, which option B of
    [nextjs-vite-config-root.md](./nextjs-vite-config-root.md) changes.
  - A text lint for the pattern, or a fixture root whose name holds a space
    and a non-ASCII letter: both are detection fixes that need the user's
    approval, and C is a structural fix.
- **Wider fix:** C. One helper gives every generated module the same
  conversion, so a new fixture that uses it cannot repeat the defect.
- **Previous examples:** The Next.js `main.ts` of the dotenv test in
  `tests/sidecar_vite_storybook_changes.test.ts`, which commit `8dff91926`
  fixed on 2026-12-01. The Next.js env fixture at
  `tests/sidecar_vite_storybook_load.test.ts:234` still has the pattern.
- **Related:**
  - [nextjs-dotenv-other-node-env.md](./nextjs-dotenv-other-node-env.md):
    its option D adds a second Next.js Changes case beside the fixed dotenv
    test. That case copies the fixed fixture with `fileURLToPath`, or the
    helper of C when C lands first.
  - [nextjs-vite-config-root.md](./nextjs-vite-config-root.md): options that
    interact. Its open option B changes the default Next.js folder, so each
    option here keeps an absolute `nextConfigPath`.
  - [vite-output-two-checkouts.md](./vite-output-two-checkouts.md): a weak
    link, the same font fixture. Its option D builds one fixture in two
    folders. A folder name with a space there would also find this class.
- **Recommendation:** C. One helper fixes all 13 sites and keeps each new
  generated module right.
- **Action:** fix after merge, apply C, because the helper reaches test files
  that the fix round of the branch did not change, and that round fixed its
  own site with a direct conversion.
