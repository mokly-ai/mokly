# No rule names a symbol beside code pointers

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-12-09, from round 2 of the review of the branch
  `calummoore/build-esbuild-memory-after-config-parts-nfgj`: the wider fix
  of finding 5, option E of its check, which the final call split off.
- **Location:** In the `Firna-AI/skills` repository, at commit `dcd1662`:
  - The four places that ask an item or a finding for a line. They are the
    **Location** slot of `skills/plans/templates/follow-up.md:6` and the
    **Location** slot of the section "Item layout" of
    `skills/decisions-and-findings/SKILL.md:161`. They are also "The file
    path and line reference when possible" in the section "Finding format"
    of `skills/implementation-review/SKILL.md:82`, and "Include the
    relevant file path and line reference when possible" in the section
    "Scope" of `skills/implementation-review/references/review-prompt.md:126`.
  - The section "Writing an item" of
    `skills/plans/references/follow-up-items.md`.
  - The rename search: the sentence at `skills/documentation/SKILL.md:11-12`
    and the section "Removals and renames" of
    `skills/git-commit/SKILL.md:96`.
  - For option C, also a new script under `scripts/` of this repository and
    the section `## Repository rules` of `AGENTS.md`.
- **Reason:** Each option except A changes the shared skills of every
  repository that uses them, so the user decides, and no work of a branch
  waits for the answer.

- **Source:** Review.
- **Category:** Process.
- **Terms:**
  - **Follow-up item:** one file under `plans/follow-ups/` that records work
    that waits until after a merge.
  - **Line pointer:** a `path:line` code span in a follow-up item that names
    a place in a file.
  - **Code pointer:** a line pointer into a source file, such as
    `packages/mokly/src/sidecar/session.ts:157`. A doc pointer is a line
    pointer into a `README.md` or a page under `docs/`. Until 2026-12-10, it
    could also point into the plan index `plans/README.md`.
  - **Symbol:** the name of the function, type, method, or `case` label
    that holds the cited line, such as `Session.dispatch` or
    `case "shutdown"`.
  - **Rename search:** the rule of the `documentation` and `git-commit`
    skills that a change that removes or renames a name searches `docs/`,
    `plans/`, and every `README.md` for that name.
- **Background:**
  - The **Location** slot of the item template asks for "Each file path and
    line, or "None" when the work has no place in the code. Do not point to
    the body." The **Location** slot of the item layout of
    `decisions-and-findings` asks for "The file path and line, or "None"
    when the item has no place in the code."
  - The `decisions-and-findings` skill says that the template copies the
    slots from **Terms** to **Action**. The **Location** slot is outside
    that range, and the two texts differ. So a change of one does not change
    the other.
  - Two more places of the **Location** ask for a line: the finding format
    of the `implementation-review` skill and its reviewer prompt. Review
    findings become follow-up items, so their pointers take the same form.
  - A change that adds or removes lines above a cited place moves every
    pointer below it. For code pointers and README pointers, no rule makes a
    branch find those pointers. The rename search finds only a removed or
    renamed name. The `git-merge` skill checks only the `docs/`, `plans/`,
    or `README.md` lines that the branch itself changes.
  - For protocol pages, a rule exists. "Keeping an item current" of the
    `plans` skill makes a change that edits a protocol section search
    `plans/follow-ups/` for the page path and the section heading.
  - The rename search also misses a symbol that moves to another file. The
    deleted item `plans/follow-ups/follow-up-line-pointer-drift.md` said so
    at its lines 41 to 42, and its option D added a search for moved
    symbols. `git show 2e0dec995^:plans/follow-ups/follow-up-line-pointer-drift.md`
    shows it.
  - On 2026-12-09 round 2 of the review of the branch above compared each
    full-path line pointer, in each item that the branch did not change,
    into each file that the branch changed. It compared the cited lines at
    the merge base `3a7df65c5` and at the head `06d2e4a6e`, with whitespace
    ignored. That branch merged into `main` as the squash commit `38e3755f4`
    of #802, so a clone does not hold `06d2e4a6e`. 79 spans differ: 63 distinct pointers in 52 items, into 15
    files. 41 are code pointers, and 22 are doc pointers. The largest
    groups are `packages/mokly/src/sidecar/session.ts` (10),
    `crates/mokly-render/src/bundle_attempt.rs` (10),
    `packages/mokly/src/sidecar/README.md` (9), and
    `crates/mokly-cli/README.md` (8). The count is a lower bound: a bare
    `:213-216` or "and line 142" after a full path adds about 27 more in 18
    items.
  - `follow-up-line-references-drift.md` records those pointers. It also
    records 125 pointers in 70 items that the config parts change, #789,
    moved, by the same comparison at its squash commit `d18f307dc`.
    `folder-evidence-line-pointers.md` records 101 more in 38 items, by its
    own count of 2026-12-09. Each
    branch that moves lines adds more.
  - `follow-up-protocol-pointers-by-section.md` asks the user for a rule for
    doc pointers. Its option D says "Code keeps its path and line". Its
    option G, and its recommended option I, also name code by path and
    symbol with no line, the form of D here.
  - The `testing` skill puts plans under "What never gets a test". Only a
    link check and a drift check of generated files stay. So no test can
    resolve the cited lines of an item.
  - Before this item, four texts in `folder-evidence-line-pointers.md` named
    the `documentation` skill as the rule in force for moved code lines. The
    branch above corrected them on 2026-12-09. Five texts in three other
    items stay false, and `follow-up-text-errors-2026-12-03.md` records
    them for a fix:
    - `vite-items-stale-facts.md:296-298` and
      `base-sidecar-index-items-stale-facts.md:247-249` say that the
      `documentation` skill is the rule in force for code lines that move.
    - `vite-items-stale-facts.md:294-295` and
      `base-sidecar-index-items-stale-facts.md:245-246` leave out code
      pointers with no line, because "no open item proposes that
      convention". Option D here proposes it.
    - `closure-read-items-stale-facts.md:235-236` says "For line pointers
      into code, no open item proposes a rule".
  - A symbol must come from a read of the code. On 2026-12-09 a fix of
    `sidecar-shutdown-keeps-esbuild.md` named "the `case "shutdown"` of
    `Session.call`". That case is in `Session.dispatch`, which
    `Session.call` calls. The fresh item check of the `plans` skill asks
    that each name agree with the code.
- **Problem:** No rule asks for a symbol beside a code pointer. So a moved
  line leaves the reader with a wrong line and no name to search, and each
  branch that moves lines leaves dozens of wrong pointers in items that it
  did not change.
- **Impact if no action:** Each later branch adds more wrong pointers, and
  the class items grow. A reader opens the wrong code first, and a wrong
  pointer can mislead the fix of its item.
- **Root question:** Should each code pointer in a follow-up item carry a
  symbol beside its line, as a rule of the shared `plans` skill, so that a
  moved line costs one search and no branch has to re-anchor the pointers
  that it moves?
- **Options:**
  - **A.** Change nothing. Each review finds the moved pointers of its
    branch, and a class item records them for a later pass. Cost: the
    class items keep growing, and the pointers stay wrong until that pass.
    Effort: Small.
  - **B.** Add a rule to the shared `plans` skill: a follow-up item names
    the symbol beside each code pointer, read from the code, and the line
    is only a hint.
    - Change each of the four places of the **Location** to "path, line, and
      symbol" for code. Each place changes by hand, because the template
      does not copy the **Location** slot.
    - Extend the rename search to a symbol that moves to another file: the
      change searches `plans/follow-ups/` for the name and corrects the path
      beside it.
    - A moved line then costs one search. The extended search keeps the
      symbol and its path true when a name changes or moves to another
      file. Existing pointers take the form when a branch fixes or edits
      their item.
    - Cost: the shared instructions of every repository change. The line
      still drifts. The moved-symbol search is a manual step that a branch
      can forget.
    - Effort: Small.
  - **C.** Apply B, and add a repository script, not a gate. It lists the
    line pointers under `plans/follow-ups/` into the files that a branch
    changed. It moves each pointer whose cited text only moved, through the
    diff, and it lists the other pointers for a read. The working agent
    runs it before the push, under a new rule in `AGENTS.md`. Cost: a new
    script with its test, it must parse prose such as "and line 142", and
    it helps only when each branch runs it. Effort: Medium.
  - **D.** Apply B with no line: a code pointer gives its path and symbol
    only. No move inside a file can break it. Cost: a pointer into a long
    function or into one `case` of a long `switch` loses precision. Effort:
    Small.
- **Left out:**
  - A gate or a test that resolves each pointer: the `testing` skill allows
    no test of plans apart from the link check, and a moved line usually
    still exists, so a check that the line exists passes.
  - A marker comment in the code at each cited line: each cited place
    already sits in a named function, type, method, or `case` label, so a
    marker adds markup only to serve plans.
  - A permalink at a fixed commit as the rule: the reader sees the old code
    and must still find the current place by a name, so it needs the
    symbol of B anyway.
  - A wider question in `follow-up-protocol-pointers-by-section.md`: that
    item asks about doc pointers, whose form differs, because a README
    paragraph has no symbol. Its option G asks about code pointers too, in
    the form of D here. One pull request to the skills repository can still
    carry both rules.
- **Wider fix:** B. Its symbol is structural for a move inside a file: the
  symbol stays true, and no branch has to remember a step. Its moved-symbol
  search covers a rename and a move to another file, but each branch must
  run that search. C adds a detection step that ranks below B, because each
  branch must run it.
- **Previous examples:**
  - The item
    [`plans/follow-ups/follow-up-line-pointer-drift.md`](https://github.com/mokly-ai/mokly/blob/be42d49389035be592175cef37933a48ecab0291/plans/follow-ups/follow-up-line-pointer-drift.md),
    which commit `2e0dec995` deleted on 2026-11-20. Its option D proposed
    file-and-symbol anchors for code pointers, and a search for a symbol
    that moves to another file.
  - #410 and #351, of the branch `calummoore/mokly-return-warmup`, re-anchored
    pointers with a symbol beside each. #351 merged as the squash commit
    `a2f61eb53` on 2026-11-20, for example with `sidecar.ts:26` (`send`) in
    `plans/follow-ups/` at that commit.
  - `follow-up-line-references-drift.md`, `folder-evidence-line-pointers.md`,
    and `confined-inputs-line-references.md` record moved pointers.
- **Related:**
  - `plans/follow-ups/follow-up-line-references-drift.md`: the class item
    that this wider fix was split off from. Its recommended option D
    already puts a symbol beside each code pointer that it re-anchors.
    Neither item waits for the other.
  - `plans/follow-ups/folder-evidence-line-pointers.md`: the same class.
    Its option B is the form of B here for its own pointers. Its **Wider
    fix** names B here. Neither item waits for the other.
  - `plans/follow-ups/follow-up-protocol-pointers-by-section.md`: the same
    four places in the shared skills, for doc pointers. Its option G names
    code by path and symbol with no line, which is D here and conflicts with
    B here. One pull request to the skills repository can carry both rules.
    Neither item waits for the other.
  - `plans/follow-ups/follow-up-text-errors-2026-12-03.md`: the same false
    texts. It corrects the five texts above. Neither item waits for the
    other.
  - `plans/follow-ups/vite-items-stale-facts.md`,
    `plans/follow-ups/base-sidecar-index-items-stale-facts.md`, and
    `plans/follow-ups/closure-read-items-stale-facts.md`: this item makes
    their texts above false. The first two name the `documentation` skill as
    the rule in force for code lines that move, and the third says that no
    open item proposes a rule for code pointers. Neither item waits for the
    other.
  - `plans/follow-ups/follow-up-code-lists-go-stale.md`: the same class,
    item text that a later code change makes stale, and the same file,
    `skills/plans/references/follow-up-items.md`. One pull request to the
    skills repository can carry both rules. Neither item waits for the
    other.
  - `plans/follow-ups/follow-up-checks-miss-claim-conditions.md`: the same
    places. Its option C changes "Writing an item" and the template, which
    B here also changes. One pull request can carry both. Neither item
    waits for the other.
  - `plans/follow-ups/follow-up-template-workspace-rule.md`,
    `plans/follow-ups/follow-up-effort-grade-mismatch.md`,
    `plans/follow-ups/follow-up-reason-action-sentence-rule.md`, and
    `plans/follow-ups/closed-experiment-record-kind.md`: the same template,
    `skills/plans/templates/follow-up.md`. Each changes other placeholders
    of it, and B here changes its **Location** slot. One pull request can
    carry them all. No item waits for another.
  - Weak links, the same template `skills/plans/templates/follow-up.md` at
    other places. One pull request can carry them with B here. No item waits
    for another:
    - `plans/follow-ups/merge-trusts-stored-item-outcomes.md`: its option B
      changes the template.
    - `plans/follow-ups/option-order-conflicts-with-added-letters.md`: its
      options B, D and E change the **Options** placeholder.
    - `plans/follow-ups/item-check-skips-fix-scale-and-order-rules.md`: its
      option C changes the **Action** placeholder.
  - `plans/follow-ups/moved-code-pointers-have-no-report.md`: the same root
    question for code pointers, and options that conflict. Its option C is a
    report of moved pointers, as C here is. Its **Left out** rejects pointers
    by function name with no line, which D here proposes. Neither item waits
    for the other.
  - `plans/follow-ups/follow-up-upkeep-rules.md`: a shared fix. Its option C
    names code pointers by function or test name, with a line only in
    **Location**, the form of B and D here. One pull request to the skills
    repository can carry both. Neither item waits for the other.
  - `plans/follow-ups/confined-inputs-line-references.md`: a weak link, an
    earlier case of moved line pointers, into a protocol page. The
    **Previous examples** here name it. Neither item waits for the other.
  - `plans/follow-ups/workspace-plan-edits-have-no-owner.md`: the same
    section of the shared skills. Its option C changes "Removals and renames"
    of `skills/git-commit/SKILL.md` for a workspace branch, and its option D
    keeps that section as it is. B here extends the rename search of the same
    section. One pull request to the skills repository can carry both.
    Neither item waits for the other.
  - `plans/follow-ups/item-fields-after-added-facts.md`: a weak link, the
    same page `skills/plans/references/follow-up-items.md`. Its option B
    adds a rule for added facts to "Keeping an item current", and B here
    adds a rule for code pointers to "Writing an item". Its option J also
    adds a slot to `skills/plans/templates/follow-up.md`, whose **Location**
    slot B here changes. One pull request to the skills repository can carry
    both. Neither item waits for the other.
  - `plans/follow-ups/deleted-path-references-have-no-report.md`: the same
    section of the shared skills. Its option B extends
    `scripts/audit-deletions.sh` of the `git-commit` skill to list each line
    that still names a path that the diff deletes or renames. B here extends
    the rename search of "Removals and renames" to a symbol that moves to
    another file. One pull request to the skills repository can carry both.
    Neither item waits for the other.
  - [follow-up-text-errors-2026-12-09-index-types.md](./follow-up-text-errors-2026-12-09-index-types.md): the same cause. That item lists many moved code pointers that a symbol here would help to find. Neither item waits for the other.
- **Recommendation:** B. A symbol beside each code pointer makes a moved
  line cost one search, at the cost of one rule, but the lines still drift.
  D removes the drift, but it loses the precision of the line in long
  functions, which B keeps as a hint. C adds a script that helps only when a
  branch runs it.
- **Action:** decide after merge, because B changes the **Location** slot
  of the shared item template and item layout, content that the user
  merged in `Firna-AI/skills`, and no answer of the user covers that
  change.
