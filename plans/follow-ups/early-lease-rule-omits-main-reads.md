# The early-lease rule omits reads of `main.*`

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-30, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 3, an open
  question of the doc fix round.
- **Location:**
  - `docs/protocol/mokly-base-preparation.md:40` to line 44, the rule for
    when a preparation leases an existing extraction before it loads the base
    configuration.
  - `crates/mokly-cli/README.md:63` to line 66, which restates that rule.
  - `crates/mokly-cli/src/changes_base_sources.rs:177`, `configured_sidecar`.
- **Reason:** The code has done this since commit `2741e4e0a` of 2026-11-25,
  before the branch that found it, and the review of that branch did not
  cover the rule.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Extraction:** a private copy of the base commit's sources that Changes
    renders the base from.
  - **Read of `main.*` before discovery:** Mokly runs a Storybook folder's
    `main.*` before it discovers entries, for a root without `dir` or for the
    links of a root with `dir` and `storybook.url`.
    `docs/protocol/mokly-storybook-main.md` owns the rules.
- **Background:**
  - Before Changes loads the base configuration, it leases an existing
    complete extraction when the working configuration needs a sidecar.
  - `configured_sidecar` decides this. It is true when the working
    configuration names a renderer, a PostCSS module, or a local stylesheet
    under the Vite adapter, or when it reads `main.*` before discovery
    (`config.needs_storybook()`).
  - The rule on the base preparation page names the first three cases, and
    the CLI README restates the same three.
- **Problem:** Neither page names a working configuration that reads
  `main.*` before discovery, which also selects the early lease.
- **Impact if no action:** A reader of the protocol cannot tell why a
  catalogue with only a Storybook root leases an extraction before the base
  configuration loads.
- **Root question:** Where does a reader find every condition that selects
  the early lease?
- **Options:**
  - **A.** Add the read of `main.*` before discovery to the rule, as a link to
    `docs/protocol/mokly-storybook-main.md`, and make the CLI README link the
    rule in place of its own list. The base preparation page has 250 lines,
    so the edit must replace words. Effort: Small.
  - **B.** Replace the list on both pages with a link to the sidecar start
    conditions of `docs/protocol/mokly-sidecar-pool.md`, because the early
    lease follows the same conditions. Effort: Small.
- **Left out:** Changing the code so that a read of `main.*` no longer
  selects the early lease. The read needs the base sources before discovery,
  so the lease saves an extraction.
- **Wider fix:** B. One owner of the sidecar conditions keeps the next
  trigger in one place.
- **Previous examples:** Commit `dc36973cb` corrected copied trigger lists
  when local stylesheets under the Vite adapter began to start a sidecar.
- **Related:**
  - `plans/follow-ups/base-install-term-trigger.md`: the same base
    preparation page and the same `configured_sidecar` facts.
- **Recommendation:** B. The early lease and the sidecar start then share
  one list.
- **Action:** fix after merge, apply B, because the rule predates the branch
  and changes no behaviour.
