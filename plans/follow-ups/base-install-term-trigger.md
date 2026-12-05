# Two items misstate when a base install runs

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Outside the scope.
- **Added:** 2026-11-01, from the branch
  `conductor/rust-rebuild-150-process-tree-stops`. The finding check of its
  third review round found it outside the scope.
- **Location:** `plans/follow-ups/typed-lockfile-model.md:14` to line 16, and
  `plans/follow-ups/yarn-tls-file-confinement.md:18` to line 20.
- **Reason:** The two items are older than the branch that found the
  problem, and the diff of that branch does not change them.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Base install:** the private install of the base commit's
    dependencies, when the base needs an extraction and its dependency
    inputs differ from the working tree.
  - **Dependency inputs:** the tracked package manifests and lockfiles of a
    side, and with pnpm or Yarn lockfiles also the manager configuration
    files.
- **Background:**
  - Each of the two items defines the base install with the same words
    in its **Terms**. The words are: "the private install of the base
    commit's dependencies that Changes runs when the base lockfile differs
    from the working tree."
  - `crates/mokly-cli/src/changes_base_sources.rs:131` to line 136 sets the
    flag `needs_sidecar`, which says whether the base needs an extraction.
    The flag reads the base configuration and the base catalogue. It is true
    in each of these cases, the first three from `configured_sidecar` at
    line 177:
    - The configuration reads `main.*` before discovery.
    - The configuration names a renderer or PostCSS.
    - The configuration names a local stylesheet under the Vite adapter.
    - The catalogue has an entry module or a stories file that is not
      excluded.
  - Lines 137 to 141 extract the base sources only when `needs_sidecar` is
    true. `crates/mokly-cli/src/changes_base.rs:119` to line 130 then
    prepares the base dependencies. Only that path can start a package
    manager.
  - Otherwise, `crates/mokly-cli/src/changes_base.rs:132` calls
    `html_dependencies` of `crates/mokly-cli/src/changes_freshness.rs`. It
    compares only the manifests and the lockfiles that govern the
    `node_modules` directories of the head. When they differ, it gives the
    warning "Base dependencies differ. HTML comparison uses working-tree
    dependencies."
  - The section "HTML Package Styles" of `docs/protocol/mokly-comparison.md`
    states the rule. A base that needs no extraction under the section
    "Sources" of `docs/protocol/mokly-base-preparation.md` "needs no Node
    process or package installation." A base that needs an extraction, also
    one that reads `main.*` only for its links, selects its dependencies
    under the package tiers.
  - `crates/mokly-compare/src/dependencies.rs:54` uses the working tree's
    dependencies with no install when the dependency inputs of both sides
    are equal.
  - `docs/protocol/mokly-base-dependencies.md:13` to line 16 lists the
    dependency inputs. They hold every tracked package manifest and
    lockfile. With pnpm or Yarn lockfiles, they also hold
    `pnpm-workspace.yaml`, `.yarnrc.yml`, `.yarnrc`, and `.npmrc`.
  - On 2026-11-19, a smoke test met both conditions of the **Base install**
    term above, on macOS and on Linux. In each case, the base had a
    `.mockup.ts` entry module and a local dependency, and the working tree
    dropped that dependency. Mokly then started Yarn Classic to install the
    base dependencies.
- **Problem:** The two items say that a lockfile difference alone starts
  a base install. A base that needs no extraction never starts one. A change
  to a manifest or to a manager configuration file can also start one.
- **Impact if no action:** A reader who sets up a run from these words can
  choose a base that needs no extraction, such as a plain HTML catalogue. No
  install then starts.
- **Root question:** How do these items tell a reader when Changes starts a
  base install?
- **Options:**
  - **A.** Replace the **Base install** term of each item with the term
    above. Add the **Dependency inputs** term and the facts that an item
    needs from the **Background** above. Skip an item that a branch has
    already deleted. Effort: Small.
  - **B.** Cut the condition from the term of each item. Each term then says
    only "the private install of the base commit's dependencies". No item
    then holds a condition that can become stale. A reader who sets up a
    real install must find the conditions in the code. Effort: Small.
  - **C.** Do A. Also add one sentence to
    `docs/protocol/mokly-base-dependencies.md` that states both conditions
    in one place. The two pages then state the rule for a base that needs no
    extraction twice, and the two copies can drift. Effort: Small.
- **Left out:**
  - Change nothing. The two items stay wrong, so it fails the goal.
  - Replace the condition with a link to the two protocol pages. It breaks
    the rule of the `plans` skill that an item copies each fact that its
    work needs.
  - A lint or a test that compares each copy of the term with the code. It
    breaks the rule of the `testing` skill that plans and doc prose get no
    test.
  - Install the dependencies of a base that needs no extraction. It breaks
    the rule in force in the section "HTML Package Styles" of
    `docs/protocol/mokly-comparison.md`.
- **Wider fix:** None. The `plans` skill already requires each item to
  agree with the code and to copy its own facts. C gives one source to copy
  from, but it does not stop a wrong copy.
- **Previous examples:** On 2026-11-01, two new items of the branch
  `conductor/rust-rebuild-150-process-tree-stops` copied the same words. A
  review of that branch found that one copy led its smoke task to an
  HTML-only catalogue, which starts no install.
- **Related:**
  - `plans/follow-ups/configured-sidecar-storybook-term-unused.md`: the same
    function, `configured_sidecar`. Its option A removes the term for a read
    of `main.*` before discovery. A base configuration with such a read then
    sets `needs_sidecar` through its missing inventory, not through
    `configured_sidecar`. The branch that lands second corrects the first
    case of the list in the **Background** above. When A here lands first,
    that case is in the copies that A writes into
    `plans/follow-ups/typed-lockfile-model.md` and
    `plans/follow-ups/yarn-tls-file-confinement.md`, so correct it there.
    The two changes do not conflict.
- **Recommendation:** A. It makes each item true and keeps the conditions
  that a real run needs, at the same effort as B.
- **Action:** fix after merge, apply A, because the branch that found the
  problem does not change the two items, and A adds no requirement.
