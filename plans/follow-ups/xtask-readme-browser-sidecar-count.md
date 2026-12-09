# The xtask README gives the wrong sidecar count of the browser example

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix.
- **Added:** 2026-11-26, from [PR #547](https://github.com/mokly-ai/mokly/pull/547), review round 1, outside the scope.
- **Location:** `xtask/README.md:174` and `tests/browser/example_servers.ts:16`.
- **Category:** Docs or spec.

- **Background:** The browser suite serves the example catalogue with a fixed number of render sidecars. `exampleServerCommand` in `tests/browser/example_servers.ts` builds that serve command, and it passes `--sidecars` with the value `2` at lines 16-17. `xtask/README.md:174` copies that command by hand.
- **Problem:** The README says that the shared browser example uses `--sidecars 1`. The test helper selects two.
- **Impact if no action:** A reader who reproduces the browser setup by hand starts a different server than the suite.
- **Options:**
  - **A.** Correct the README to the count that the helper uses. Effort: Small.
  - **B.** Replace the number in the README with a link to the helper. Effort: Small.
- **Related:**
  - [site-readme-guide-count.md](./site-readme-guide-count.md): the same class. `apps/site/README.md` copies the guide count of the site test by hand, and the copy went wrong. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md): it records the kind and the missing slots of this item, which a later branch fixes. Neither item waits for the other.
  - [flaky-example-serve-stop-git-revision.md](./flaky-example-serve-stop-git-revision.md): a weak link, the same helper. It cites `exampleServerCommand` in `tests/browser/example_servers.ts`, whose sidecar count the README copies. Neither item waits for the other.
- **Recommendation:** A. The README states a current fact, and the fix is one line.
- **Action:** fix after merge, apply A, because the README sentence went stale with #535 on 2026-11-25, before the pull request that found it, which changed other lines of `xtask/README.md` but not that sentence.
