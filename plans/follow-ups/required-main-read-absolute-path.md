# Required `main.*` read errors show absolute paths

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-30, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 3,
  finding 102. Its finding check moved it outside the scope, because the
  code is older than the reviewed diff.
- **Location:**
  - `packages/mokly/src/sidecar/storybook-main.ts:48` to line 51, where the
    required read of `readStorybook` returns the candidate error as
    `mainError`.
  - `packages/mokly/src/sidecar/storybook-main.ts:245` and line 248, where
    `findMain` stores the error text of an unreadable selected file and of
    an unreadable later candidate.
  - `packages/mokly/src/sidecar/storybook-main.ts:201`, where
    `frameworkMain` throws the same text.
  - `packages/mokly/src/sidecar/file-digests.ts:41`, the `fs.openSync` call
    whose error message holds the absolute path.
  - `packages/mokly/src/sidecar/errors.ts:14`, `detail`, which returns the
    message of an error.
  - `crates/mokly-render/src/storybook_roots.rs:49`, which turns `mainError`
    into a `config-invalid` issue, and `crates/mokly-cli/src/build_output.rs:216`,
    which prints that issue.
  - The section "Failures" of `docs/protocol/mokly-storybook-main.md`, which
    holds the rule.
  - `tests/storybook_main_unreadable.test.ts`, which tests unreadable
    candidates of a link-only read only.
- **Reason:** Commits `857294b77` and `8d3aa7b1f` of 2026-11-29 wrote this
  code, and the reviewed diff only moved the rule to a new page.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **`main.*`:** The Storybook configuration file of a Storybook folder,
    such as `.storybook/main.ts`. Mokly runs it with Storybook's loader.
  - **Required read:** The read of `main.*` for a root that names a
    Storybook folder and no `dir`. The root takes its directories from the
    `stories` entries.
  - **`mainError`:** The failure reply of the sidecar request
    `readStorybook`. The core turns it into a `config-invalid` diagnostic.
  - **Selected file:** The first `main.*` candidate that is present, in
    Storybook's extension order.
- **Background:**
  - The section "Failures" of `docs/protocol/mokly-storybook-main.md` gives
    the rule. When the required read finds no `main.*`, fails to load it, or
    gets no `stories` list, the configuration fails with `config-invalid`.
    The message names the `main.*` file, repository-relative, and the
    reason.
  - `findMain` checks each candidate with `readMainCandidate`, which opens
    the file through `fileDigest` and `fs.openSync`. A file with mode `000`
    passes the type check and fails the open.
  - Node's error message for that open holds the absolute path, for example
    `EACCES: permission denied, open '/home/alice/project/.storybook/main.ts'`.
    `detail` returns that message unchanged.
  - The required read returns the text as `mainError`, with no
    repository-relative name. The core gives it to the terminal as the
    `config-invalid` message.
  - On the base side, the source root is a private extraction of the base
    commit in the cache folder. The message then names that folder.
  - The required read also returns the error of an unreadable later
    candidate as `mainError`. Line 248 stores that error with the same
    absolute path. `plans/follow-ups/unused-main-candidate-fails-reads.md`
    decides whether such a candidate fails the read at all.
  - The framework lookup, which loads `main.*` during `bundle`, throws the
    same text for the same layouts. `bundle` then fails with
    `bundle-failed`.
  - Node's error object also holds the parts of the reason without the
    path. Examples are `code`, here `EACCES`, and `syscall`, here `open`.
  - Other failures of the required read already start with the
    repository-relative name, such as `.storybook/main.*: no main file found`.
- **Problem:** A required read with an unreadable selected file, or an
  unreadable later candidate, gives a `config-invalid` message with the
  absolute path and no repository-relative name. This breaks the rule of the
  section "Failures".
- **Screenshot:** None, because nobody captured the Build terminal for this
  layout.
- **Impact if no action:** The same invalid configuration gives a different
  file location in each checkout. A base failure can name a private
  extraction folder.
- **Root question:** How does a failed read of `main.*` name the file that the
  author must repair?
- **Options:**
  - **A.** Format the error of the required read with the
    repository-relative name and a reason without the path. Build the reason
    from the fields of Node's error. Cover the selected file and each later
    candidate. Extend `tests/storybook_main_unreadable.test.ts` with an
    unreadable selected file of a root without `dir`, and assert the
    message. Cost: the framework lookup keeps the absolute path. Effort:
    Small.
  - **B.** Keep the path and the reason apart until one shared formatter
    writes each candidate read diagnostic. Use the formatter in the required
    read and in the framework lookup. Add the regression case of A. Effort:
    Medium.
  - **C.** Rewrite the paths in the error text with the path tokenizer of
    option B of `plans/follow-ups/sidecar-diagnostic-text-conversion.md`.
    Cost: it waits for that module, and it parses text that the sidecar can
    write right at once. Effort: Medium.
- **Left out:**
  - A new wire field for the path. It adds work in both processes for the
    same terminal text.
  - Remove the prefix of the source root from `main_error` in the core, which
    sends `source_root` at `crates/mokly-render/src/storybook_roots.rs:36`.
    The core then edits text that it did not write. A real path or a link
    target can differ from the source root that the core knows. C does the
    same work with the path rules of the sidecar.
  - Keep the absolute path. It breaks the rule in force in the section
    "Failures".
- **Wider fix:** B. One formatter keeps the checkout paths out of every
  candidate read diagnostic.
- **Previous examples:** Commit `c7a30bfaa` of 2026-11-25 corrected the file
  location that Mokly reported when a `stories` entry resolves outside the
  repository.
- **Related:**
  - `plans/follow-ups/unused-main-candidate-fails-reads.md`: the same
    function, `findMain`, and the same candidate error. That item decides
    whether an unreadable later candidate fails a read, and it waits for the
    user. This item changes how the error names the file. Neither waits for
    the other.
  - `plans/follow-ups/storybook-main-selected-path.md`: the same selected
    file. Its option D selects the file in the worker and names it in the
    error message. The formatter of B must then also write that message. Do
    both in one branch when both are open.
  - `plans/follow-ups/sidecar-diagnostic-text-conversion.md`: the same kind
    of fix. Its option B gives every caller of `detail` one module for safe
    diagnostic text. The formatter of B here can live in that module, but B
    does not wait for it. C here needs the path tokenizer of that module.
  - `plans/follow-ups/story-reason-path-boundaries.md`: the same rewrite
    rules. Its option D gives the path rewrites one path-end rule, which C
    here then also uses.
  - `plans/follow-ups/windows-base-skips-storybook-main-below-colon.md`: the
    same code. On Windows, the base extraction skips the `main.*` of a
    Storybook folder with a part that Windows cannot store. When Windows
    reports that missing file with an error other than `ENOENT` or `ENOTDIR`,
    the required read fails with the text of that error, which holds the
    absolute path of the candidate file. B here then names the file
    repository-relative. No option of either item depends on the other.
- **Recommendation:** B. It fixes the required read and the framework lookup
  with one rule for the file name.
- **Action:** fix after merge, apply B, because an unreadable selected file is
  rare, and the shared formatter touches both read paths.
