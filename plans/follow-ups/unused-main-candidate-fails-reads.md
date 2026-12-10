# An unused `main.*` candidate can fail reads

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-29, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 2,
  finding 58, with the options C and D and the new problems of its finding
  check. The branch applied option B of the finding.
- **Location:**
  - `packages/mokly/src/sidecar/storybook-main.ts:235`, `findMain`, which
    reads all ten main candidates of a folder.
  - `packages/mokly/src/sidecar/storybook-main.ts:48` to line 51, where the
    required read of `readStorybook` gives `mainError` for an unreadable
    later candidate.
  - `packages/mokly/src/sidecar/storybook-main.ts:199` to line 201, where
    `frameworkMain` throws for an unreadable later candidate.
  - `packages/mokly/src/sidecar/storybook-main-candidate.ts:14`,
    `readMainCandidate`, and `packages/mokly/src/sidecar/storybook-folders.ts:49`,
    `storybookCandidates`, the candidate names.
  - `packages/mokly/src/sidecar/storybook-main-worker.ts:98`, where the worker
    takes the selected file from Storybook's `getInterpretedFile`.
  - The section "Inputs" of `docs/protocol/mokly-storybook-main.md` and
    `docs/protocol/mokly-watch.md:96`
    ([Invalidation Through The Render Graph](../../docs/protocol/mokly-watch.md#invalidation-through-the-render-graph):
    "the `main.*` file of a Storybook folder ..."), the input rules.
  - The section "Failures" of `docs/protocol/mokly-storybook-main.md` and the
    section "Storybook" of `docs/protocol/mokly-sidecar.md`, the `mainError`
    rule.
  - The section "The Main File" of `docs/protocol/mokly-storybook-main.md`,
    which says that Mokly finds `main.*` as Storybook does.
  - `tests/storybook_main_unreadable.test.ts`, the test of an unreadable
    candidate in the link-only read.
- **Reason:** The recommended option narrows the input rules of two protocol
  pages, and no user decision covers that change.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **`main.*`:** The Storybook configuration file of a Storybook folder, such
    as `.storybook/main.ts`. Mokly runs it with Storybook's loader to read
    `stories` and `framework`.
  - **Main candidate:** One of the ten names that Mokly checks for `main.*`,
    in Storybook's extension order: `.js`, `.ts`, `.jsx`, `.tsx`, `.mjs`,
    `.mts`, `.mtsx`, `.cjs`, `.cts`, and `.ctsx`.
  - **Selected file:** The first main candidate that is present. Storybook
    loads it and never reads a later candidate.
  - **Link-only read:** The read of `main.*` for a root with `dir` and `url`,
    which uses `stories` only for the titles of the Storybook ids. A failed
    load gives ids with no matching `stories` entry, and no error.
  - **Framework lookup:** The load of `main.*` in a compile, when the
    configuration directory does not resolve `@storybook/react`. A failure
    fails `bundle` with `bundle-failed`.
- **Background:**
  - The section "The Main File" of `docs/protocol/mokly-storybook-main.md`
    says that Mokly finds the `main.*` file of a Storybook folder as Storybook
    does. Storybook 10.6.2 selects it
    with `getInterpretedFile` from `storybook/internal/common`. That function
    tries the candidates in order and stops at the first one for which
    `existsSync` is true.
  - When a folder holds more than one candidate, Storybook's
    `validateConfigurationFiles` warns "Multiple main files found in your
    configDir". It says that Storybook uses the first one and ignores the
    others.
  - Three input rules make every other candidate an input:
    - The section "Inputs" of `docs/protocol/mokly-storybook-main.md`. Its
      rule covers a read before discovery and a framework lookup that loads
      `main.*` itself. For such a read, `main.*`, each other candidate name,
      and each local file that the load reads are inputs.
    - `docs/protocol/mokly-watch.md:96` to line 99
      ([Invalidation Through The Render Graph](../../docs/protocol/mokly-watch.md#invalidation-through-the-render-graph):
      "the `main.*` file of a Storybook folder ..."): the `main.*` file, its
      other candidate names, and the files that it loads move every render
      key. The rule holds when Mokly reads `main.*` to resolve
      `@storybook/react`.
    - The section "Inputs And Serve" of
      `docs/protocol/mokly-vite-adapter-inputs.md`, for the Vite reads of
      `main.*`. These are the load of a Storybook setup and a framework
      lookup that reuses that load. That load records all ten candidates as
      setup inputs, at `packages/mokly/src/sidecar/storybook-vite.ts:89` to
      line 93. It checks each one with `fs.access`, which does not fail for
      an unreadable file.
  - `docs/protocol/mokly-sidecar.md` links the generated
    `ReadStorybookResult` for the fields of `readStorybook`. Its doc comments
    give `inputs` for each observed path and `absentInputs` for each
    candidate name without a file.
  - The section "Storybook" of `docs/protocol/mokly-sidecar.md` says that a
    missing or unloadable `main.*` and invalid `stories` give
    `{ mainError }`. No rule names an unreadable candidate that Storybook does
    not load.
  - Mokly reads `main.*` in three ways:
    - The required read of `readStorybook`, for a root without `dir`, takes
      the directories of the root from `stories`. A failure gives `mainError`,
      and discovery fails with `config-invalid`.
    - The link-only read of `readStorybook`, for a root with `dir` and `url`.
    - The framework lookup, through `frameworkMain`.
  - `findMain` reads all ten candidates. The first present one is the selected
    file, and it gives the digest or the absence of each other candidate. A
    candidate whose read fails, such as a file with mode `000`, is unreadable.
  - Mokly watches each unreadable input, at
    `crates/mokly-catalogue/src/storybook_roots.rs:125`. Static verification
    checks that it stays unreadable, at
    `crates/mokly-static/src/fingerprint_walk.rs:21`.
  - Two design calls of track G, of 2026-11-28, bound the fix:
    - `url` is not a render input. A change of `url` changes no document,
      view, or comparison, as `docs/protocol/mokly-storybook-links.md:44`
      ([The Storybook URL](../../docs/protocol/mokly-storybook-links.md#the-storybook-url):
      "`url` is not a render input.")
      says.
    - A root with `dir` can give `url` while its `main.*` is missing or fails
      to load. Its files then take their ids from the meta `id` or the meta
      `title` alone. The framework lookup still fails `bundle` when a render
      needs the framework. The section "Failures" of
      `docs/protocol/mokly-storybook-main.md` states this rule. Since
      2026-11-30, it lists the failures of the load that fall back. The ids
      then follow the Storybook id rules with no matching `stories` entry.
      Those rules also apply a literal `parameters.__id`, which this design
      call does not name.
  - On 2026-11-29 the branch fixed the link-only read. `findMain` gives the
    selected file and the other candidates in separate fields. An unreadable
    later candidate no longer drops the `stories` entries of a readable
    selected file. So a prefixed `main.js` beside an unreadable `main.ts`
    gives the prefixed link, and `main.ts` stays a watched input.
    `tests/storybook_main_unreadable.test.ts` covers both orders.
  - The reply of the link-only read reports an unreadable later candidate
    only in `unreadableInputs`. It gives no error for that candidate.
  - Two reads still let an unused candidate decide their outcome:
    - The required read gives `mainError` when any candidate is unreadable,
      also a later one that Storybook never reads. Commit `857294b77` of
      2026-11-29, the fix of the first review of the branch, wrote this rule.
    - The framework lookup throws for the same layout, as it did before the
      branch.
- **Problem:** Mokly lets a `main.*` candidate that Storybook never loads
  decide the outcome of a read. An unreadable later candidate fails the
  required read and the framework lookup, although Storybook loads the selected
  file without an error.
- **Impact if no action:** A project whose Storybook works fails Build and
  Serve with an error that names a file that Storybook ignores. The author
  must delete that file or make it readable.
- **Root question:** How does the `main.*` file that Storybook loads, and no
  other candidate, decide the outcome of each read of a Storybook folder?
- **Options:** The letters follow the options of the finding and of its finding
  check on the source branch. The branch applied B. A and B are under **Left
  out**.
  - **C.** Take the outcome of each of the three reads from the selected file
    alone. Effort: Medium.
    - Keep the scan of all ten candidates, so that each other candidate stays
      an input, as the input rules say.
    - An unreadable later candidate then fails no read. It stays an
      unreadable input, which Mokly watches and static verification checks.
    - State that rule in the section "Failures" of
      `docs/protocol/mokly-storybook-main.md`, beside the failure rule of each
      read. No requirement covers it today, so it needs the user.
    - Cost: Mokly keeps reading and watching files that Storybook ignores,
      and the Storybook main file page gets a new rule for them.
  - **D.** Stop the scan at the selected file, as `getInterpretedFile` does.
    Effort: Small.
    - `findMain` reads the candidates in order up to the selected file, and
      no later one. The selected file and the absent candidates before it are
      then the only candidate inputs.
    - A later candidate cannot change what Storybook loads while the selected
      file stays. A change or a removal of the selected file is an input
      change, and the next scan then reads the later candidates.
    - Narrow the two input rules. The section "Inputs" of
      `docs/protocol/mokly-storybook-main.md` and watch near line 85 name the
      candidates before the selected file, not each other candidate.
    - D leaves the Vite input rule and the load of a Storybook setup as they
      are. That load keeps every candidate name as a setup input.
    - The sidecar page needs no change. It links the generated
      `ReadStorybookResult`, whose doc comments say only that `inputs` and
      `absentInputs` hold the observed paths.
    - The required read, the link-only read, and the framework lookup then
      never read an unused candidate.
    - Change the "later" case of `tests/storybook_main_unreadable.test.ts`.
      After the `chmod` of `main.ts` at line 60, it waits for a new revision.
      Under D, `main.ts` is no input, so no new revision comes.
    - Cost: an edit of a later candidate no longer reloads Serve. Storybook
      ignores that file too.
- **Left out:**
  - A, which keeps the entries of the selected file in the link-only read,
    and B, which the branch applied on 2026-11-29. Both leave the required
    read and the framework lookup as they are.
  - Change the link-only read alone. An unreadable later candidate already
    changes no outcome of that read. The required read and the framework
    lookup still fail.
  - Change nothing. A project whose Storybook loads keeps failing Build and
    Serve.
- **Wider fix:** D. The scan of `findMain` then reads no file that Storybook
  does not load. So no unused candidate can decide the outcome of a read that
  uses `findMain`, or become an input of such a read.
- **Previous examples:**
  - `plans/follow-ups/storybook-main-selected-path.md`: Mokly checks one
    `main.*` file, and Storybook loads another one.
  - The first review of the branch, on 2026-11-28, found that an unreadable
    `main.*` of a link-only read failed Build. Its fix, in commit
    `857294b77`, made every unreadable candidate an input and wrote the
    `mainError` rule of the required read.
- **Related:**
  - `plans/follow-ups/storybook-main-selected-path.md`: the same function,
    `findMain`, and the same selection. Its option D takes the selected file
    from `getInterpretedFile`, which also stops at a directory. D here stops
    the scan at that file. Do both in one branch when both are open. That
    item does not wait for this answer.
  - `plans/follow-ups/storybook-main-exit-loses-inputs.md`: the same function,
    `readStorybook`. That item makes the reads of the load reach the parent on
    every outcome, and D here changes which candidates the parent reads. They
    do not conflict.
  - `plans/follow-ups/storybook-main-read-coverage.md`: the same input rule
    of `docs/protocol/mokly-storybook-main.md`. That item states which reads
    of the load Mokly tracks, and D here removes the later candidate names
    from the same rule. They do not conflict.
  - `plans/follow-ups/required-main-read-absolute-path.md`: the same
    function, `findMain`, and the same candidate error. That item changes how
    the error of an unreadable selected file names the file. This item
    decides whether an unreadable later candidate fails a read. Neither
    waits for the other.
  - `plans/follow-ups/story-id-override-missing-from-guide.md`: the design
    call of 2026-11-28 on a failed link-only read, which the **Background**
    above describes, leaves out the literal `parameters.__id` override. The
    section "Failures" of `docs/protocol/mokly-storybook-main.md` gives those
    ids through the id rules, the override included. That item adds the
    override to the Storybook guide. Neither waits for the other.
  - `plans/follow-ups/storybook-discovery-reads-framework.md`: the same
    class of cause and the same sections "Failures" and "Inputs". There an
    unused `framework` field decides the outcome of a read before discovery,
    and here an unused candidate does. Neither waits for the other.
  - [storybook-guide-passes-300-lines.md](./storybook-guide-passes-300-lines.md): a weak link, the same page, `docs/guides/authoring/storybook.md`. That item splits the guide, and it moves the link section where option A of `story-id-override-missing-from-guide.md` adds the ID override. Neither item waits for the other.
  - `plans/follow-ups/windows-base-skips-storybook-main-below-colon.md`: a
    weak link, the same code. That item cites the failure of a required read
    for a candidate error other than a missing file
    (`packages/mokly/src/sidecar/storybook-main.ts:48-51`), which C and D
    here change. Neither waits for the other.
- **Recommendation:** D. Every read then follows the file that Storybook
  loads, at Small effort, under the rule that Mokly finds `main.*` as
  Storybook does. If the user keeps the input rules, C.
- **Action:** decide after merge, because D narrows the input rules of
  `docs/protocol/mokly-storybook-main.md` and `docs/protocol/mokly-watch.md`,
  and no recorded user decision covers that change.
