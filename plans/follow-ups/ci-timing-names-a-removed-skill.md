# CI timing contract names a removed skill

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-10, from the change that pointed `AGENTS.md` at the shared skills.
- **Location:** `docs/protocol/ci-test-timing.md:17-19`, the section "Assertion Rule". `plans/follow-ups/integration-tests-need-gnu-timeout.md:39`. `plans/follow-ups/trusted-proxy-cidrs-lack-drift-check.md:20`.
- **Reason:** The page names code, so the `agents-md` skill sends its fix to a separate change that also moves that code out, as `plans/follow-ups/ci-timing-protocol-mechanics.md` proposes.

- **Source:** Implementation.
- **Category:** Docs or spec.
- **Terms:**
  - **Shared skills:** the agent procedures of the `Firna-AI/skills` repository, which `AGENTS.md` names.
- **Background:**
  - `docs/protocol/ci-test-timing.md` is the timing contract of the Node, browser, and Rust tests. Its section "Assertion Rule" says: "The shared `deterministic-tests` skill gives the evidence methods that replace such assertions and the allowed clock uses."
  - The shared skills have no `deterministic-tests` skill. The `testing` skill holds that content in its reference `references/deterministic-tests.md`.
  - On 2026-12-10, `AGENTS.md` changed its own link to the page to name the `testing` skill.
- **Problem:** The page and two follow-up items name a skill that does not exist.
- **Impact if no action:** A reader looks for a skill that is not there, and finds the evidence methods only by search.
- **Root question:** How do the timing contract and the follow-up items name the source of the evidence methods?
- **Options:**
  - **A.** Replace "The shared `deterministic-tests` skill" with "The shared `testing` skill" in the page. In `integration-tests-need-gnu-timeout.md:39` and `trusted-proxy-cidrs-lack-drift-check.md:20`, name the `testing` skill and its reference `deterministic-tests.md` in place of the `deterministic-tests` skill. Effort: Small.
- **Left out:** Only one direct fix is real. Removing the sentence drops the pointer to the evidence methods, which the contract needs.
- **Wider fix:** None. The `git-commit` skill already asks a change that removes or renames anything to search `docs/`, `plans/`, and every `README.md` for its name. The rename of the skill happened in the skills repository, so no change of this repository ran that search.
- **Previous examples:** Until 2026-12-10, `AGENTS.md` named the `deterministic-tests` skill twice. The change of that date replaced both. `plans/follow-ups/integration-tests-need-gnu-timeout.md:39` and `plans/follow-ups/trusted-proxy-cidrs-lack-drift-check.md:20` still name the removed skill.
- **Related:**
  - [ci-timing-protocol-mechanics.md](./ci-timing-protocol-mechanics.md): the same page. That item moves the path of the duration helper out of the page. One docs change can do both.
  - [viewer-clock-lint.md](./viewer-clock-lint.md): a weak link, the same page. It owns the status line of the page. Neither item waits for the other.
- **Recommendation:** A. It names the skill that holds the methods.
- **Action:** fix after merge, apply A, because the page names code, and its cleanup belongs to the change of `ci-timing-protocol-mechanics.md`.
