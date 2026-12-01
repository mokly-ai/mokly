# Split errors omit alternate declaring files

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 205 and its check. The check added option C and the barrel and helper cases.
- **Location:** `packages/mokly/src/sidecar/registry-bridge.ts:95-102`, the `key` method, which picks one preferred declaring key, `:184`, where `register` records one declaring module for each registration, `:251-277`, the `split` method, `docs/protocol/mokly-vite-adapter-graph-splits.md`, section "Splits Between Graphs", and `tests/sidecar_vite_folder_graph_registry.test.ts:131`, the test "a shared declaring path leaves the wrapper and link split diagnostics intact".
- **Reason:** Only a split whose value has several declaring files, or whose definition an imported helper creates, meets the bug, and the error still keeps its code and its main text.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Folder graph:** the modules that Mokly compiles and evaluates with the
    Vite setup of one Storybook folder.
  - **Split:** one import request that resolves to different files in two
    folder graphs. Two imports are one request when they have the same
    written specifier and, for a relative specifier, importers in the same
    directory.
  - **Declaring key:** a declaring module, an export name, and a member path.
    The declaring module is the module whose own code binds the export. One
    value can have several declaring keys.
  - **Defining module:** the module whose code creates a definition. It can
    be an imported helper.
  - **Split clause:** the text
    `; the import {specifier} gives {file} in the Storybook folder {folder} and {other file} in {other folder}`
    at the end of an error message.
- **Background:**
  - The section "Splits Between Graphs" of
    `docs/protocol/mokly-vite-adapter-graph-splits.md` names two errors that
    a split can cause. The `Component` wrapper of a registered component
    fails as an unexported component. A link to a definition fails with
    `unknown-link-definition`.
  - The same section has this rule. When an import request that reaches the
    file of the failing value resolves in another graph to the file that
    declares the registered definition, the message ends with the split
    clause. Each path in it is a JSON-quoted repository-relative path.
  - The user chose this clause rule on 2026-11-27, in a decision of the
    Storybook support plan. The existing errors name a split, and nothing new
    fails `--strict`. A warning for each split was rejected, because it fires
    on normal per-folder aliases.
  - `split` takes one target file on the failing side: the preferred
    declaring key of `key`, then the defining module, then the source. On
    each other side, it reads one declaring module for each registration,
    the one that `register` picked with `preferredKey`.
- **Problem:**
  - The clause checks only one preferred declaration on each side. In an
    in-memory probe, the `#page` import of each folder selected its own
    `z-selected.ts`, and each value also had a key in `a-also-declares.ts`.
    The lookup found both keys and gave an empty split clause.
  - The probes of the check of 2026-12-01 gave an empty clause in three more
    cases with several declaring files: a shared factory copy, a copy defined
    in the other declaring file, and a copy that prefers the other declaring
    file. A direct alias gave the clause.
  - A split at an aliased helper that creates the definition gets no clause
    when a shared module declares both copies. The preferred key then names
    the shared module, which is the same file in both graphs.
  - A split through a re-exporting barrel, such as an `@/components` index,
    gets no clause either. The rule of the protocol page does not cover this
    case, because the request reaches neither a declaring file nor a defining
    module.
  - No test covers a value with several declaring files.
- **Impact if no action:** Authors see a missing registration error with no
  sign that the two folder setups resolved the same import to different
  files.
- **Root question:** How does a failed wrapper or link lookup name the import
  request that gave each folder its own copy of the definition?
- **Options:**
  - **A.** Search all declaring files and the defining module on both sides
    while `split` formats the error:
    - Use every declaring key of the failing value, and its defining module,
      as targets.
    - On each other side, read every declaring module of each registration
      and its defining module.
    - When several requests match, name the first in one fixed order, and add
      that order to the section "Splits Between Graphs". The order is a
      detail of the clause rule of 2026-11-27, which settles what the message
      names.
    - Add the regression case of B.
    - This adds work only when a lookup fails. The barrel case stays without
      a clause. Effort: Small.
  - **B.** Keep all declaring files, and join them to the recorded import
    requests in a shared lookup for wrapper and link errors. Add a
    regression where the matching request reaches the second declaration.
    Both errors already get the clause from the one `split` method, so the
    index adds work to each build and finds no more cases than A. Effort:
    Medium.
  - **C.** On a failed lookup, walk the recorded import edges of each graph:
    - Start from the files of the failing copy, its defining and declaring
      modules, and walk to their importers.
    - Stop at the nearest request that gives another file in another graph,
      when that file leads to a file of a registered definition there.
    - Name those two files, which can be a barrel or a helper.
    - Change the section "Splits Between Graphs" to say this, with the
      nearest-first order.
    - C changes the clause rule of 2026-11-27, because the clause can then
      name files that neither declare nor define the definition. No recorded user
      decision covers that change, so C needs the user. Effort: Medium.
- **Left out:**
  - Pick a different single preferred file. It can still miss the request.
  - A list of re-exporting modules. C is better on every point.
  - A protocol rule that names only the preferred file. It keeps the gap.
  - A match that ties the two files of a split. It does not find the request.
  - A warning for each split. The user rejected it on 2026-11-27, because it
    fires on normal per-folder aliases.
- **Wider fix:** C. The edge walk explains each split that stops the
  build, whatever file the request reaches. C needs a user decision, because
  it changes the clause rule.
- **Previous examples:** Commit `8d754a90c` kept the split diagnostics when
  a shared declaration hid the defining file. Its test at
  `tests/sidecar_vite_folder_graph_registry.test.ts:131` covers a split that
  reaches the defining file directly. Commit `4bc761f94` gave the lookup
  `get` the rule that any key that two copies share ties them. Commit
  `bc8205768` then made every eligible declaring path count.
- **Related:**
  - [vite-plugin-generated-declaring-exports.md](./vite-plugin-generated-declaring-exports.md):
    the same code. That item changes the declared exports that give this
    lookup its declaring keys. When its option C names virtual modules, A
    here matches the same names. Neither item waits for the other.
  - [story-lookup-across-folder-graphs.md](./story-lookup-across-folder-graphs.md):
    the same file. That item changes the `get` method of
    `registry-bridge.ts`, not `split`. Neither item waits for the other.
- **Recommendation:** A, with the regression case of B. A gives the clause
  the any-key rule that the lookup already has, and it costs work only when
  a lookup fails. C best protects the codebase, but it needs the user's
  answer.
- **Action:** fix after merge, apply A, because it is a Medium and Rare
  product bug, and the error keeps its code and its main text.
- **Done when:** A split error names the split for a value with several
  declaring files and for a definition that an imported helper creates. The
  status line of `docs/protocol/mokly-vite-adapter-graph-splits.md` no
  longer names this item. The branch that applies A records option C, with
  the barrel case, as a new item with the kind Needs decision, for the user
  to decide.
