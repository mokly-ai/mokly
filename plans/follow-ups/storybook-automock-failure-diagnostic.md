# A failed automock gives the author no message

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-29, from round 1 of the implementation review of the
  branch `calummoore/storybook-track-h-storybook-setup-on-mc34`, finding 206.
  This item is its wider fix B, which the finding check added. That branch
  applied option A of the finding: the docs now state the limit.
- **Location:** Lines at commit `3d4b495db`:
  - `packages/mokly/src/sidecar/storybook-vite-mocks.ts:138-160`, the
    transform of the `storybook:mock-loader` plugin, whose catch at line 156
    returns no code.
  - `node_modules/storybook/dist/mocking-utils/index.js:876-900`, version
    10.6.2, where Storybook's automock transform throws.
  - `node_modules/@storybook/builder-vite/dist/_node-chunks/chunk-BJKSML5X.js:627`,
    version 10.6.2, where Storybook's Vite builder logs the same failure.
  - The section "Mocks" of `docs/protocol/mokly-vite-adapter-storybook-mocks.md`
    and the section "Mocks" of `docs/guides/authoring/storybook.md`.
  - The section "Transport" of `docs/protocol/mokly-sidecar.md`, which
    defines the `diagnostic` event.
- **Reason:** The recommended option adds terminal text at the boundary that
  no requirement covers, so it waits for the user's approval.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Vite adapter:** The optional compile path that compiles a catalogue's
    JavaScript through the project's own Vite setup.
  - **`sb.mock()`:** A call in a Storybook preview file that mocks an
    imported file or package for the stories of that folder.
  - **Automock:** Storybook's generated replacement for the exports of a
    module. In spy mode, a spy wraps each original export and records its
    calls.
  - **Sidecar `diagnostic` event:** A transport event of the render sidecar,
    `{"event":"diagnostic","params":{"message":"…"}}`. The core passes its
    message to the diagnostic output of the command.
  - **`app()` setup:** The setup that the optional file of the
    `compiler.config` field returns through `app()` for a Storybook folder.
    It has no mock plugins, so the `sb.mock()` calls of that folder have no
    effect. The user chose the `compiler` field on 2026-12-06, answer B of
    the decision on a generic field for the compiler. It replaced the `vite` field
    and its `vite.config` option.
- **Background:**
  - A preview's `sb.mock()` call can ask for an automock or a spy of an
    imported file or package. Under the Vite adapter, Mokly applies
    Storybook's own automock transform, `getAutomockCode` of
    `storybook/internal/mocking-utils`, to the resolved file. The transform
    hook of the `storybook:mock-loader` plugin does this, at
    `storybook-vite-mocks.ts:138-160`.
  - Storybook's transform throws for a module that it cannot automock. In
    Storybook 10.6.2 it throws for an `export *` declaration, at
    `mocking-utils/index.js:879-881`. It also throws for an exported
    destructuring with a default value or a member expression, at lines
    897 to 900.
  - The message for `export *` is
    "automocking files with `export *` is not supported in browser mode because it cannot be statically analysed".
  - Mokly catches the error and returns no code, so the original module runs
    with no message, at `storybook-vite-mocks.ts:156-158`.
  - Storybook's own Vite builder also leaves the module unmocked. It logs
    `Error automocking {id}: {error}` with `logger.error`, at
    `chunk-BJKSML5X.js:627`.
  - On 2026-11-29 the branch that found this item stated the limit in the
    section "Mocks" of the Storybook setup protocol, which now lives in
    `docs/protocol/mokly-vite-adapter-storybook-mocks.md`, and of
    `docs/guides/authoring/storybook.md`. A module that Storybook cannot
    automock runs without a mock, no spy records its calls, and a
    `__mocks__` file of the module replaces it.
  - The decision in force, in the same protocol section: Storybook's own
    mock rules apply, and a Mokly copy of `sb.mock()` was rejected.
  - A new build warning under the adapter fails a `--strict` build. Design
    call H12 of the Storybook work, made on 2026-11-29, gives no warning for
    the `sb.mock()` calls of an `app()` setup for that reason. The section
    "Mocks" of `docs/protocol/mokly-vite-adapter-storybook-mocks.md` states
    that rule.
  - A `diagnostic` event is not a build warning, so `--strict` does not
    count it. The section "Inputs And Serve" of
    `docs/protocol/mokly-vite-adapter-inputs.md` uses it for skipped setup
    inputs.
  - The always-on rules say: when input is recoverable, warn and continue. A
    module that Storybook cannot automock is recoverable, because the story
    still renders with the original module. So that rule favours a message.
    No requirement states the text of such a message, so the user decides
    on the new text.
- **Problem:** When Storybook cannot automock a module that a preview mocks,
  Mokly gives no message. The story calls the real code, or its spies record
  no calls, and nothing tells the author why. The folder's own Storybook logs
  the failure.
- **Impact if no action:** An author can spend time on a story whose mock
  does not apply, or trust a render that calls real code, such as a network
  client.
- **Root question:** How does an author learn that Storybook cannot automock
  a module, and which mock works in its place?
- **Options:**
  - **A.** Keep the documented limit as the only signal. Cost: the author
    learns of the failure only from the docs. Effort: Small.
  - **B.** Send a sidecar `diagnostic` event when Storybook's transform
    cannot automock a module:
    - The event names the logical module and Storybook's reason.
    - The sidecar sends it once for each module in a process.
    - The protocol and the guide state the event.
    - Storybook's own builder reports the same failure.
    - Cost: new terminal text that no requirement states.
    - Effort: Small.
  - **C.** Add support for star re-exports to Storybook's automock transform
    upstream. Mokly then gets it through `storybook/internal/mocking-utils`,
    with no copy. Cost: it needs a Storybook release that Mokly tests, and it
    covers only `export *`. A or B applies until then. Effort: Large.
- **Left out:**
  - A Mokly automock for `export *`. It breaks the decision that Storybook's
    own mock rules apply.
  - A build warning. A new warning fails `--strict`, and design call H12
    avoids such a warning under the adapter.
  - A bundle failure. It adds a build error, and it blocks a story that
    renders in its own Storybook.
- **Wider fix:** B, as a detection fix for each module that Storybook cannot
  automock. C removes only the `export *` case.
- **Previous examples:** The section "Mocks" of
  `docs/protocol/mokly-vite-adapter-storybook-mocks.md` records the CommonJS limit
  of automocks and its `__mocks__` way out. Storybook's own builder logs this
  failure at `chunk-BJKSML5X.js:627`.
- **Related:**
  - `plans/follow-ups/vite-plugin-read-sources.md`: a weak link.
    It names the load step of the same `storybook:mock-loader` plugin as one
    plugin read of a JavaScript transform. The two fixes change different code.
  - [storybook-guide-passes-300-lines.md](./storybook-guide-passes-300-lines.md):
    the same file, `docs/guides/authoring/storybook.md`. That item splits the
    guide into pages by concept. Its options A and B move the section "Mocks",
    which the **Location** here names, to a new page, such as
    `authoring/story-rendering.md`. Option B here changes the text of that
    section, and that text then goes to the page that takes the section. The
    branch that lands second updates the path. Neither item waits for the other.
- **Recommendation:** B. It tells the author when and why a mock does not
  apply, as Storybook's own builder does, at Small effort, and it fails no
  build.
- **Action:** ask the user, because B adds terminal text, a sidecar
  `diagnostic` event, that no requirement covers. The rule to warn and
  continue favours the message, and the user decides on the new text.
