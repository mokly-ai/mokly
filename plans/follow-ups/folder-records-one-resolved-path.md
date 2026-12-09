# Folder discovery rebuilds resolved file paths

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`,
  Milestone 38 review round 2 of `plans/storybook-support.md`: finding 506,
  its option B, with the new option C and the corrected reason of its check.
- **Location:** `crates/mokly-catalogue/src/discovery_folders.rs:43-49`,
  where the folder pass rebuilds the resolved location of each file, and
  `:80-81`, where it builds a written absolute path for `folder_path` and
  strips the root again. `crates/mokly-catalogue/src/identity.rs:16`, the
  `folder_path` function. `crates/mokly-catalogue/src/discovery_walk.rs:47-50`
  and `:76-79`, the copies of the suffix rule in the walk, and `:186-198`,
  where the walk projects each matched file and records it. `docs/protocol/mokly-root-discovery.md:196-204` ([Roots From `main.*`](../../docs/protocol/mokly-root-discovery.md#roots-from-main): "A file that two `stories` entries of ..."),
  the folder record rules of the section "Roots From `main.*`".
- **Reason:** The fix of the alias case works, and option B changes the
  record of each discovered file and another path builder, which the branch
  that found it did not need to change.

- **Source:** Review.
- **Category:** Code structure.
- **Terms:**
  - **Folder record:** a `_folder.json` file that gives a catalogue folder
    its settings and its exclusion globs.
  - **Resolved path:** the location of a file after Mokly follows a directory
    alias of its root, such as a Storybook `stories` entry that reaches the
    file through a link.
  - **Suffix rule:** the rule that a resolved path is the resolved location
    of the root, its `identity`, joined with the path of the file below the
    written root directory. It needs no file system call, because the walk
    never follows a link below a root.
- **Background:**
  - The walk projects each matched file with `project_file`, at
    `crates/mokly-catalogue/src/discovery_walk.rs:186-187`, and records its
    identity in a `SourceFile`, at lines 191-198. The overlap check uses that
    identity, at line 153.
  - Folder records use resolved locations to apply their exclusions and to
    pick the entry that owns a record, under
    `docs/protocol/mokly-root-discovery.md:196-204`
    ([Roots From `main.*`](../../docs/protocol/mokly-root-discovery.md#roots-from-main):
    "A file that two `stories` entries of ..."): "Folder records compare
    directories by resolved location, as the overlap check does." A record
    keeps the written spelling of its chosen entry in its catalogue path.
  - Commit `37a03cd99`, `fix(catalogue): resolve folder record directories (review 351)`,
    added the resolved locations on purpose with the suffix rule. Before it,
    the folder pass used the written path of each file, and `folder_path`
    got the written directory.
  - The walk lists directories by the same suffix rule, at
    `discovery_walk.rs:47-50` and `:76-79`, and the folder pass keys each
    record by its resolved directory, at `discovery_folders.rs:152`.
  - `SourceFile.identity` holds the identity as a repository-relative string.
    Its one production reader is the source inventory, at
    `crates/mokly-catalogue/src/discovery.rs:223`. Six places in the tests
    construct it, in two tests and three helper functions, and B changes each
    of them:
    `crates/mokly-catalogue/src/_tests_/reference_tests.rs:33` and `:43`,
    `crates/mokly-catalogue/src/_tests_/declared_controls_tests.rs:34`,
    `crates/mokly-render/tests/integration/plan_support.rs:111`,
    `crates/mokly-render/src/_tests_/definitions_tests.rs:10`, and
    `crates/mokly-render/src/_tests_/bundle_inputs_tests.rs:99`.
  - The tests at `tests/sidecar_storybook_roots.test.ts:33-81` cover linked
    and unlinked Storybook entries. The Rust fixture tree has no links, at
    `crates/mokly-catalogue/tests/support/memory.rs:69-82`.
- **Problem:**
  - The folder pass rebuilds the resolved location of each file from its
    written path and the identity of its root, at
    `discovery_folders.rs:43-49`. It does not use the identity that the walk
    already recorded.
  - For `folder_path`, it joins the written root directory with the suffix
    of the record, at `discovery_folders.rs:80-81`, and `folder_path` strips
    that root again.
  - Both values agree with the walk today, on the working tree and on the Git
    tree, because the walk never follows a link below a root. So this is a
    maintenance risk, not wrong output.
- **Impact if no action:** Discovery keeps two ways to get a resolved
  location. A change to either one must keep the overlap check, the
  exclusions, and the folder placement in agreement.
- **Root question:** How can the folder pass take each path that it needs
  from one derivation: the resolved location of each file, for exclusion and
  ownership, and the suffix of each record below its chosen entry, for
  placement?
- **Options:**
  - **A.** Read the resolved location of each file from the walk candidates
    during folder placement. Cost: it keeps the join and the strip of
    `folder_path`, and it needs a branch for a lookup result that cannot be
    missing, because the `rust` skill forbids `unwrap` and `expect`.
    Effort: Small.
  - **B.** Carry one native resolved path through discovery, and turn it
    into a repository-relative string only when Mokly writes the source
    inventory. Pass the relative folder suffix to `folder_path`. Cost: it
    changes the record of each discovered file and the path builder. The
    walk still lists directories by the suffix rule, so B gives one resolved
    location to the folder decisions, not to the whole walk. Effort: Medium.
  - **C.** Name the suffix rule once. Add one `ResolvedRoot` method that
    joins a walked suffix to the root `identity`, with a doc comment that
    states the no-link rule. Use it in the output check and the scan path
    of the walk, for each file in the folder pass, and for the record key in
    `Walk::folder`, at `discovery_folders.rs:111`. That key comes from
    `project_file` today, at line 113, so C also changes how Mokly makes it.
    Give `folder_path` the suffix. Cost: no public type
    changes and no lookup, but the overlap check keeps the identity that the
    walk projects, so only the no-link rule keeps the two derivations in
    agreement. C also edits walk lines that are on `main`. Effort: Small.
- **Left out:**
  - Resolve each file again with a file system call: B gives the same value
    with no file system call.
  - Rebuild a native path from the `SourceFile.identity` string: it can lose
    file name information, because `relative` at
    `crates/mokly-catalogue/src/config.rs:201-208` uses `to_string_lossy`,
    which replaces each part of a name that is not valid Unicode.
- **Wider fix:** B. The folder decisions then share the one resolved path of
  each file with the walk. After B, the walk still lists directories by the
  suffix rule, so B covers the folder decisions, not the whole walk.
- **Previous examples:** Commit `4614c4a90` applied the same resolve-once
  principle to the configured renderer and PostCSS paths.
- **Related:**
  - [mokly-production-expect-rule.md](./mokly-production-expect-rule.md):
    a weak link, the same rule. The cost of A here counts a branch for a
    lookup result that cannot be missing, because the `rust` skill forbids
    `unwrap` and `expect`. Option A of that item allows `expect` for an
    impossible state of same-version output, which can remove that branch.
    Neither item waits for the other.
  - `plans/follow-ups/windows-base-names-bypass-the-walk.md`: the same code.
    Since 2026-12-04, a second pass after the walk checks the base files whose
    Git names Windows cannot hold. It applies the suffix rule again, for its
    output check at `crates/mokly-catalogue/src/discovery_non_native.rs:75-86`
    and for the identity of each such file, which its overlap check uses, at
    lines 48-63. B there removes that pass, and B here carries one resolved
    path through discovery, so the branch that lands second keeps one
    derivation. No option of either item depends on the other.
  - `plans/follow-ups/catalogue-diagnostics-print-location-twice.md`: a weak
    link, the same function, `Walk::folder`
    (`crates/mokly-catalogue/src/discovery_folders.rs:111-165`). Option C here
    changes its record key at lines 112-113, and options A, C, D, and E there
    change its `invalid-folder` builder at lines 130-141. No option of either
    item depends on the other.
  - `plans/follow-ups/base-read-cause-unknown.md`: a weak link, the same
    function, `Walk::folder`. Option C here changes its record key at
    `crates/mokly-catalogue/src/discovery_folders.rs:112-113`, and options B
    and C there change its read error at line 120. No option of either item
    depends on the other.
  - `plans/follow-ups/denied-directory-rule-contradicts-walk.md`: a weak
    link, the same code. Its option C changes the branch of the walk that
    skips a denied or output directory, where `discovery_walk.rs:47-50`
    builds the physical path of the output check. No option of either item
    depends on the other.
- **Recommendation:** B. It also removes the join and the strip of
  `folder_path`. A keeps that step and needs a branch for a missing lookup,
  and C keeps two derivations.
- **Action:** fix after merge, apply B, because the fix of the alias case
  works, and B changes the record of each discovered file and another path
  builder.
