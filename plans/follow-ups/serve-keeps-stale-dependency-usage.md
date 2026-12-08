# Serve keeps dependency usage of earlier head states

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-30, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 3,
  finding 86. It also holds the problem outside the scope that the finding
  check found in the bundle and stylesheet usage. The wider fix C covers
  that problem.
- **Location:**
  - `crates/mokly-render/src/dependency_usage.rs:22`, `UsedDependencies`, the
    set of used dependency directories of one runtime. Its `record` and its
    `unmapped` at line 54 only insert.
  - `crates/mokly-render/src/storybook_roots.rs:18`,
    `Runtime::expand_storybook_roots`, which adds the discovery directories
    of each expansion to that set at line 21.
  - `crates/mokly-render/src/runtime.rs:121`, `Runtime::with_tree`, which
    clones the runtime for each attempt and shares the set.
  - `crates/mokly-render/src/bundle.rs:281`, `record_usage`, which adds the
    directories of each bundle to the same set.
  - `crates/mokly-render/src/stylesheet_usage.rs:29`, `BufferedUsage::replay`,
    which adds the buffered stylesheet reads to the same set.
  - Three more writers of stylesheet reads to the same set:
    `crates/mokly-render/src/sources.rs:129-137`, `SideTree::record`,
    `crates/mokly-render/src/vite_stylesheets.rs:159-161`, and
    `crates/mokly-render/src/postcss.rs:248-256`.
  - The five reads of the set, when Changes selects the base dependencies or
    checks a base for reuse:
    - `crates/mokly-cli/src/changes_base.rs:124`
    - `crates/mokly-cli/src/serve_base.rs:124`
    - `crates/mokly-cli/src/serve_eager_work.rs:114`
    - `crates/mokly-cli/src/serve_eager_adoption.rs:23` and line 69
  - `crates/mokly-cli/src/changes_base.rs:207`, which reads the set of the
    base runtime for the base freshness roots.
  - `crates/mokly-compare/src/dependencies.rs:121`, the loop that falls back
    to the working installation for a used directory that the base install
    lacks.
  - `crates/mokly-catalogue/src/storybook_roots/inputs.rs:71`,
    `ResolvedConfig::storybook_discovery_dependency_directories`, and
    `crates/mokly-catalogue/src/preparation.rs:49`,
    `PreparedCatalogue::dependency_directories`.
  - `tests/storybook_base_dependencies.test.ts:13`, the test of the
    dependency selection for each kind of read of `main.*`.
  - `docs/protocol/mokly-base-dependencies.md`, whose status line names this
    gap, and whose section "Installation And Bundle Settings" defines usage.
- **Reason:** A restart clears the defect, and the fix reaches five read
  sites outside the diff of the branch that found it.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Changes:** Mokly's comparison of the working catalogue, the head, with
    the catalogue at the merge-base commit, the base.
  - **Base install:** The private dependency install of a base whose files
    Changes extracts to a private folder, used when the dependency inputs
    differ.
  - **Used directory:** A repository `node_modules` directory that a read of
    the head uses, under the usage rule below.
  - **Part:** One product of a catalogue, with its own roots and Storybook
    folder. A flat configuration is one part. On 2026-12-03 the user chose
    parts, option E, and moved the `storybook` field, with its `url`, from
    each root to the part.
  - **Discovery root:** A root without `dir` in a part that sets
    `storybook`. It takes its directories from the `stories` entries of the
    `main.*` of the part's Storybook folder.
  - **Link-only read:** A read of `main.*` for a part whose `storybook` object
    gives `url` and whose roots all have `dir`. It supplies only the titles of
    the Storybook ids. The section "Reads Before Discovery" of
    `docs/protocol/mokly-storybook-main.md` defines it.
- **Background:**
  - The section "Installation And Bundle Settings" of
    `docs/protocol/mokly-base-dependencies.md` gives the rule. When the head
    used a repository `node_modules` directory, ancestor or nested, that the
    base install lacks, Changes uses the working installation. It also gives
    a `base-dependencies` warning that names the directory.
  - The same section defines usage by purpose. A read uses its directory when
    it selects, compiles, or styles what the head renders. The load of
    `main.*` for a discovery root uses its directories. A link-only read uses
    none.
  - The rule dates from 2026-11-30. That day, the user chose to keep the
    link-only read of a root with `dir` and `url`. Since option E of
    2026-12-03, the `url` sits on the part, and the read serves a part with
    `url`. The work for that choice stopped counting its directories, and a
    review fix stated the rule.
  - One `UsedDependencies` set holds the used directories of a runtime.
    Nothing removes an entry from it.
  - The set has two lists. `unmapped` puts a directory in the mapped list
    when `dependency_directory` gives the same directory back. It puts each
    other directory in the unmapped list. Each read site passes both lists.
  - `expand_storybook_roots` adds the directories that the load of `main.*`
    of each discovery root read. `record_usage` adds the directories of each
    bundle.
  - `SideTree::record` adds each CSS file read. A deferred plain-CSS root
    buffers those reads, and `BufferedUsage::replay` adds them later. The
    Vite stylesheet loop and the PostCSS loops add their dependency reads
    too.
  - In Serve, each attempt clones the runtime with `with_tree`, which shares
    the set. So the set holds the directories of every attempt of the
    session.
  - The five reads in **Location** give the set to the dependency selection
    and to the reuse checks of a kept or an eager base.
  - The base freshness roots at `changes_base.rs:207` read the set of the
    base runtime. That set holds the discovery directories of the base, and
    it must keep them.
  - `ResolvedConfig::storybook_discovery_dependency_directories` gives the
    discovery directories of one configuration.
    `PreparedCatalogue::dependency_directories` holds the directories that
    the completed bundles of one generation reached.
  - `crates/mokly-cli/src/serve_base.rs:111-121` already reads
    `PreparedCatalogue::dependency_directories` for a base under the HTML
    dependency policy, the policy for a base whose files Changes does not
    extract.
  - A reproduction: start Serve with a discovery root whose `main.*` imports a
    helper from `packages/docs/node_modules`. Then give the root an explicit
    `dir`, and give its part's `storybook` object a `url`. The new expansion
    adds no discovery directory.
  - `tests/storybook_base_dependencies.test.ts` starts a separate CLI process
    for each configuration, so no test covers a change in one session.
- **Problem:** In Serve, a root that changes from a discovery root to an
  explicit `dir` keeps its former discovery directory in the set. When the
  base install lacks that directory, Changes warns
  `base dependencies at "<lockfile>" lack "packages/docs/node_modules"; using working-tree dependencies`.
  A package import that an edit removes keeps its directory in the set in
  the same way.
- **Screenshot:** None, because nobody captured the Serve terminal after
  the change of the root.
- **Impact if no action:** Changes can render the base with working
  dependency versions, and warn, until Serve restarts. Build and `publish`
  run one attempt, so they do not have the problem.
- **Root question:** How does Changes use only the dependency directories of
  the head catalogue that it compares?
- **Options:**
  - **A.** Keep the discovery directories in a separate set. Replace that
    set in `AttemptPreparation::adopted` at
    `crates/mokly-cli/src/serve_services.rs:199`, when Serve adopts an
    attempt. Cost: a second set beside the shared one, and the bundle and
    stylesheet case stays. Effort: Medium.
  - **B.** Keep the discovery directories on the accepted configuration, and
    pass them to the dependency selection and to the reuse checks. Effort:
    Medium.
    - `expand_storybook_roots` stops adding them to the shared set.
    - Each of the five read sites adds the list of the configuration that it
      compares. It splits the list over its two lists, as `unmapped` does.
    - The sites in `changes_base.rs`, `serve_base.rs`, and
      `serve_eager_adoption.rs` get the configuration from their request.
      `BaseRequest::working_config` is at
      `crates/mokly-compare/src/base_render.rs:123`, and
      `BaseRetentionRequest::working_config` is at
      `crates/mokly-compare/src/base_retention.rs:18`.
    - The eager work in `serve_eager_work.rs` holds its configuration at line 73.
    - Check that each of these is the expanded configuration, which holds
      the read records of `main.*`.
    - The base freshness roots at `changes_base.rs:207` keep the discovery
      directories of the base.
    - A regression test changes the root in one Serve process, and checks
      that Changes keeps the base install.
    - Cost: the bundle and stylesheet case stays.
  - **C.** Keep every kind of dependency evidence with the catalogue that
    used it, starting from `PreparedCatalogue::dependency_directories`. The
    bundle, stylesheet, and discovery evidence then travel through cache
    reuse, and the five read sites read the evidence of the compared
    catalogue. C changes each of the six writers in **Location**:
    `record_usage`, `BufferedUsage::replay`, `SideTree::record`, the Vite
    stylesheet loop, the PostCSS loops, and `expand_storybook_roots`. Cost:
    the compiler and stylesheet evidence must survive each kind of cache
    reuse. Effort: Large.
- **Left out:** Clear the shared set when Serve reloads. It also discards the
  directories of retained JavaScript and stylesheet results, which can then
  keep a base install that lacks a used directory.
- **Wider fix:** C. Each comparison then reads only the evidence of the
  catalogue that it compares, for every kind of read.
- **Previous examples:** Commit `87e8984cf` of 2026-11-21 tied the base
  selection to the adopted head preparation. Partial dependency evidence
  could select the wrong installation. The section "Start" of
  `docs/protocol/mokly-eager-base-preparation.md` records that decision.
- **Related:**
  - `plans/follow-ups/serve-edit-background-pass-split.md`: the same read
    site, `crates/mokly-cli/src/serve_base.rs:124`. That item keeps the
    kept-base check after the renders of the pass, because the check reads
    the directories that the renders record. Under C, the check reads the
    evidence of the prepared catalogue instead. Neither item waits for the
    other.
  - `plans/follow-ups/storybook-discovery-reads-framework.md`: the same
    dependency directories of discovery. A `framework` getter in `main.*`
    can add framework-only directories to them, and Serve then keeps those
    directories until a restart. Neither item waits for the other.
- **Recommendation:** B. It fixes the reported case at Medium effort, and C
  is Large. C best protects the codebase, because it also ends the bundle and
  stylesheet case.
- **Action:** fix after merge, apply B, because a restart clears the defect
  and B reaches five read sites outside the reviewed diff.
- **Done when:** In Serve, Changes uses the discovery directories of the
  configuration that it compares, and of no earlier one. The branch that
  ends this item records C, with the bundle and stylesheet case, as a new
  item. It narrows the status line of
  `docs/protocol/mokly-base-dependencies.md` to that case, and links the new
  item there.
