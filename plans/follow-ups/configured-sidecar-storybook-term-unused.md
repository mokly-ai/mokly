# The Storybook term of `configured_sidecar` never counts

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-30, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 4,
  finding 113. The finding check of that finding found this problem outside
  the scope, because the code is older than the reviewed diff.
- **Location:**
  - `crates/mokly-cli/src/changes_base_sources.rs:178`, the
    `config.needs_storybook()` term of `configured_sidecar`, which spans
    line 177 to line 182.
  - `crates/mokly-cli/src/changes_base_sources.rs:153`, where
    `early_sources` calls `configured_sidecar` with the working
    configuration.
  - `crates/mokly-cli/src/changes_base_sources.rs:122` to line 136, in
    `source_generation`. A pending read of `main.*` leaves the inventory
    empty there. The function then calls `configured_sidecar` with the base
    configuration to set `needs_sidecar`.
  - `crates/mokly-cli/README.md:545` to line 550, the sentences of the Key
    Code bullet of `src/changes_base.rs` that describe the term.
- **Reason:** Commit `2741e4e0a` of 2026-11-25 added the term, and the
  reviewed diff of the branch that found it does not change
  `configured_sidecar`.

- **Source:** Review.
- **Category:** Dead code.
- **Terms:**
  - **`main.*`:** The Storybook configuration file of a Storybook folder,
    such as `.storybook/main.ts`.
  - **Read of `main.*` before discovery:** Mokly runs the `main.*` of a
    Storybook folder before it discovers files. It does so for a root
    without `dir`, and for the story links of a root with `url`.
  - **Expanded configuration:** A configuration after
    `Runtime::expand_storybook_roots` ran its reads of `main.*` before
    discovery. Each root that read `main.*` then holds the result.
  - **Extraction:** A private copy of the base commit's sources that Changes
    renders the base from.
  - **Early lease:** A lease of an existing complete extraction, which base
    preparation takes before it loads the base configuration.
- **Background:**
  - `configured_sidecar` is true when the configuration still has a read of
    `main.*` before discovery (`config.needs_storybook()`). It is also true
    when the configuration names a renderer, a `postcss` module, or a local
    stylesheet under the Vite adapter.
  - `needs_storybook()` (`crates/mokly-catalogue/src/storybook_roots.rs:89`)
    is true while a root still has to read `main.*`. Such a root has no
    `dir` and no expanded `stories` entry yet, or it has `url` and no read
    result yet.
  - A search of `crates/` finds two callers of `configured_sidecar`, at
    line 131 and line 153.
  - The first caller, `early_sources`, gives the working configuration.
    Serve expands it at `crates/mokly-cli/src/serve_services.rs:232`. Eager
    base preparation starts with the expanded copy at line 236. Each Serve
    comparison source keeps the same copy
    (`crates/mokly-cli/src/serve_changes.rs:86`), and its classification
    gives that copy to base preparation. Build and Publish expand it at
    `crates/mokly-cli/src/static_runtime.rs:141` to line 142, and they give
    the expanded copy to Changes. An expansion error stops the command
    before base preparation.
  - After a successful expansion, each root that read `main.*` holds the
    result. A failed link-only read also gives a result, with no `stories`
    entries (`packages/mokly/src/sidecar/storybook-main.ts:84` to line 90).
    So `needs_storybook()` is false for each working configuration that
    reaches `early_sources`.
  - The second caller, `source_generation`, gives the base configuration.
    When `needs_storybook()` is true there, line 122 leaves the inventory
    empty. Line 132 then makes `needs_sidecar` true for the missing
    inventory. So the term changes nothing at this call either.
  - The section "Sources" of `docs/protocol/mokly-base-preparation.md`, at
    line 40 to line 48, gives the early-lease rule. A renderer, a PostCSS
    module on the default compiler, or a local stylesheet under the Vite
    adapter of the working configuration selects the early lease. A read of
    `main.*` does not.
  - The CLI README says that a read of `main.*` before discovery that has
    not run makes `configured_sidecar` true. It adds that only a base
    configuration meets this condition.
  - No test covers the term. `crates/mokly-cli/src/_tests_/changes_base_tests.rs`
    tests the early lease for a renderer, a Vite stylesheet, and PostCSS.
- **Problem:** The `config.needs_storybook()` term never changes the result
  of `configured_sidecar`, at either call. A reader can take it as a rule
  that a read of `main.*` selects the early lease, but no caller meets it.
- **Impact if no action:** Readers of the code expect an early lease for a
  catalogue whose only sidecar need is a Storybook root, which never
  happens. A later caller that gives an unexpanded working configuration
  would take the early lease without a decision.
- **Root question:** How does the code show which configurations select the
  early lease and the dependency step?
- **Options:**
  - **A.** Remove the term from `configured_sidecar`. The base call keeps its
    result through the missing inventory at line 132. In the Key Code
    bullet of the CLI README, drop the condition and the sentence about the
    reads of the working configuration. Say there that a base configuration
    with a pending read of `main.*` selects the dependency step through its
    missing inventory. Cost: none in behaviour, and the README bullet
    changes with the code. Effort: Small.
  - **B.** Keep the term. Add a doc comment on `early_sources` that says
    each caller gives an expanded working configuration, so the term never
    selects the early lease. Cost: the code keeps a condition that no
    caller meets. Effort: Small.
  - **C.** Make a working read of `main.*` before discovery select the early
    lease. `early_sources` then checks whether the working configuration
    read `main.*`, not whether a read is pending. Cost: it changes the
    early-lease rule of `docs/protocol/mokly-base-preparation.md`, so it
    needs a user decision. Effort: Medium.
  - **D.** Give the expanded working configuration its own type, and carry
    that type in the base requests of `crates/mokly-compare`. Then no
    working-side check can see a pending read. Cost: a type change in two
    crates for one dead term. Effort: Medium.
- **Left out:** Change nothing. The misleading term stays, so it fails the
  goal.
- **Wider fix:** D. A type for the expanded configuration stops each later
  working-side check from testing a pending read.
- **Previous examples:** None found in the code. On 2026-11-30, a follow-up
  item read this term as a rule that a read of `main.*` selects the early
  lease. Review round 4 of the branch that found this item showed that
  premise to be wrong, and the branch deleted that item.
- **Related:**
  - `plans/follow-ups/base-install-term-trigger.md`: the same function. Its
    **Background** says that `configured_sidecar` gives the first case that
    sets `needs_sidecar`, a read of `main.*` before discovery. Option A here
    moves that case to the missing inventory. The branch that lands second
    corrects that sentence. When that item lands first, its option A copies
    the sentence into `plans/follow-ups/typed-lockfile-model.md` and
    `plans/follow-ups/yarn-tls-file-confinement.md`, so correct it there.
    The two changes do not conflict.
  - `plans/follow-ups/vite-replaced-settings-act-as-inputs.md`: the same
    function. That item treats the `postcss` term of `configured_sidecar`
    as a trigger of base dependency preparation. Its option E splits the
    resolved configuration at load into the authored settings and the active
    inputs. Its option F gives the active inputs a type for each compiler,
    the same kind of fix as D here. Neither waits for the other.
- **Recommendation:** A. It removes a condition that no caller meets, and
  the README then states the rule that the code runs. D protects the
  codebase best, but one dead term does not pay for a type change in two
  crates.
- **Action:** fix after merge, apply A, because the term is older than the
  branch that found it and changes no behaviour.
