# Seventeen follow-up items hold stale facts

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-03, from rounds 1 and 2 of the review of the branch
  `calummoore/conductive-recover-the-storybook-merge-s-7o3q`, their finding
  checks, and the fresh checks of its follow-up item fixes: problems outside
  the scope. Widened on 2026-12-08 from the branch
  `calummoore/mokly-connect-472-475-c-and-476-g-opja`, the follow-up pass of
  item 476 G, whose fresh check found two grades that disagree in
  `empty-tmpdir-puts-scratch-in-checkout.md`. Widened on 2026-12-09 from
  round 2 of the review of the branch
  `calummoore/build-esbuild-memory-after-config-parts-nfgj`, the check of its
  finding 5, and the fresh item check after it: stale texts in three more
  items. The same branch fixed the parts of this item on
  `sidecar-bundle-row-fields.md`, `folder-evidence-line-pointers.md`, and
  `follow-up-protocol-pointers-by-section.md`.
- **Location:** These items under `plans/follow-ups/`, at the lines that
  **Background** names:
  - `restore-decoder-charge.md:20-21` and `:41-45`.
  - `sidecar-limit-named-core-count.md:18`, `:30`, and `:48`.
  - `follow-up-list-hides-item-choices.md:6` and `:42`.
  - `doc-splits-have-no-removal-audit.md:31`.
  - `skills-repository-name.md:6`, `:15`, `:21`, and `:25`.
  - `installed-module-watch-paths.md:163-169`.
  - `storybook-preset-outside-roots.md:111` and `:113`.
  - `encoded-marker-tokens.md:6`, `:21`, `:29`, and `:30`.
  - `prepare-only-describe.md:10`.
  - `postcss-source-handoff.md:9-13`, `:30`, `:34`, `:38`, and `:71`.
  - `stylesheet-key-unread-settings.md:16-22`, `:27`, `:32`, and `:48`.
  - `vite-replaced-settings-act-as-inputs.md:257-258`.
  - `validation-identity-holds-input-lock.md:10-23`.
  - `empty-tmpdir-puts-scratch-in-checkout.md:3` and `:97`.
  - `vite-items-stale-facts.md:294-295` and `:296-298`.
  - `base-sidecar-index-items-stale-facts.md:245-246` and `:247-249`.
  - `closure-read-items-stale-facts.md:235-236`.
- **Reason:** The texts predate the branch that found them, or a merge before
  that branch made them wrong, and its review keeps such problems for a
  separate branch.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Line pointer:** a `path:line` code span in a follow-up item that names a
    place in a file.
  - **Class-map pass:** `bundle_styles::prepare` in
    `crates/mokly-render/src/bundle_styles.rs`, which compiles the stylesheet
    roots of a side for their CSS Module class names.
  - **Vite adapter:** the optional compile path that transforms stylesheets
    through the project's own Vite setup.
- **Background:**
  - Each entry names an item, the text that is wrong, and the fact that holds.
    The line numbers hold on 2026-12-03, at the head of the branch above,
    except in the two groups on the stylesheet record key and on
    `vite-replaced-settings-act-as-inputs.md`. The code pointers of those
    two groups hold on 2026-12-08, in the working tree of the branch
    `calummoore/mokly-config-parts-jx9q`. The page length, the moved code
    targets, the moved item lines, and the group added on 2026-12-09 hold on
    2026-12-09, in the working tree of the branch
    `calummoore/build-esbuild-memory-after-config-parts-nfgj` after its
    commit `06d2e4a6e` and its merge of #786, commit `4eb670d7f`. Only that
    branch holds `06d2e4a6e`. Pointers into `doc-splits-have-no-removal-audit.md` hold at the head of the change of 2026-12-10 that pointed `AGENTS.md` at the shared skills.
  - A file name that ends in `.md` and has no directory is an item under
    `plans/follow-ups/`. A pointer that starts with a colon is in the file of
    the pointer before it.
  - `restore-decoder-charge.md`, the thread count:
    - Its **Problem**, at line 20, counts "render workers, one per core". Its
      **Impact**, at line 21, names "a 64-core machine".
    - `Services::with_profile` sizes the render workers with
      `std::thread::available_parallelism()`, at
      `crates/mokly-cli/src/render_runtime.rs:138-140`. The same count sets the
      default sidecar limit, at `crates/mokly-cli/src/entry.rs:77` and
      `crates/mokly-cli/src/options.rs:50`. At the branch head above, the
      two calls are at `render_runtime.rs:134` and `entry.rs:111`.
    - That function counts the logical CPUs that the process can use. On
      Linux it also applies the affinity mask and the cgroup CPU quota of the
      process.
    - So the Problem must count one worker for each logical CPU that the
      process can use. The Impact must name a machine where that count is 64.
      The 5.4 MB stays.
    - The **Related** entries between this item and
      `sidecar-limit-named-core-count.md` quote the old words, at lines 41 to
      45 here and at line 48 there.
  - The length of `docs/protocol/mokly-sidecar.md`, and a term:
    - `sidecar-limit-named-core-count.md:30` says that the page "has 250 of
      its 250 allowed lines since #664 on 2026-12-03". So it says that a fix
      must not make the page longer.
    - #664 on 2026-12-03 took the page to 250 lines. #746, commit
      `dd92c9bca`, took it to 230 lines on 2026-12-07, and #789 took it to
      241 lines on 2026-12-08. The page has 241 lines on `main` and at the
      branch head above.
    - `xtask/protocol-document-caps.json` gives the page no exact cap, so the
      cap of 250 lines applies. So the page has 9 free lines. A change of the
      sentence on the default pool size, at line 19 of the page, can add a
      line.
    - The **Terms** entry at `sidecar-limit-named-core-count.md:18` calls the
      limit "the most sidecars that a pool can start". Lines 71 to 72 of
      `docs/protocol/mokly-sidecar-memory.md` say that each slot holds one
      sidecar at a time and that the limit bounds the slots.
    - A slot goes on after a memory recycle with a replacement worker, as
      lines 23 to 24 of that page say. So the limit bounds the sidecars that
      are alive at one time, not the sidecars that a pool starts.
  - The name and the place of the shared skills repository:
    - `follow-up-list-approval-state.md:30` said that `AGENTS.md:15-19` names
      that repository. The change of 2026-12-10 fixed that line: it now names
      `Firna-AI/skills` and the intro of `AGENTS.md`. No fix remains for it.
    - The same item names the repository `futex-ai/skills`, at lines 8 and
      162 on 2026-12-10. Line 31 names it only as the old name. `skills-repository-name.md` already records that name for it.
    - `skills-repository-name.md` says that three items name
      `futex-ai/skills`, at lines 6, 15, 21, and 25. The 2026-12-03 review
      found that name in two more items on its branch:
      `follow-up-list-hides-item-choices.md:6` and
      `doc-splits-have-no-removal-audit.md:31`. The catalogue JSON branch
      corrected the first item on 2026-12-02, when it recorded the
      follow-up items of the review of #649. The second
      item still needs the correction.
    - `follow-up-list-hides-item-choices.md:42` gives the reason "condition 6
      holds". The `decisions-and-findings` skill forbids a citation of a
      condition by its number.
    - The condition that holds, in words: D changes the shared `plans` skill
      of every repository that uses it, and no recorded user decision covers
      that change.
  - Line pointers into code that the branch above did not change. Each arrow
    leads from the pointer, as the item writes it, to the target that holds:
    - `installed-module-watch-paths.md:165`:
      `crates/mokly-render/src/graph.rs:184` → `prepare_roots` at
      `crates/mokly-render/src/graph.rs:228-240`, whose result the graph takes
      as `stylesheet_roots` at line 248.
    - `installed-module-watch-paths.md:167-169`:
      `crates/mokly-render/src/bundle.rs:257`, line 272, and line 262 → the
      class-map pass, `bundle_styles::prepare` at
      `crates/mokly-render/src/bundle_styles.rs:131-197`.
    - That pass compiles through `prepare_roots` at line 145, and at line 171,
      line 178, and line 225. `fill_uncovered`, at lines 199 to 232, compiles
      the CSS Modules that no root covers.
    - The pass keeps only class maps, named exports, and input digests, so it
      still drops the watch result of its compiles.
    - These targets moved after 2026-12-03. At the branch head above,
      `graph.rs` no longer calls `prepare_roots`. The function is
      `prepare_roots` at `crates/mokly-render/src/bundle_style_roots.rs:31`.
      The class-map pass calls it at `bundle_styles.rs:153`, and
      `module_styles.rs:65` also calls it. `bundle_styles::prepare` starts at
      line 137, and `fill_uncovered` at line 213. The graph takes the roots
      as `stylesheet_roots` at `graph.rs:229`.
    - `storybook-preset-outside-roots.md:111`: `stylesheet_compiler.rs:165`,
      which that item places in `crates/mokly-render/src` → the uses of
      `resolution_files` at
      `crates/mokly-render/src/stylesheet_compiler.rs:167-168` and `:175-187`.
    - `storybook-preset-outside-roots.md:113`:
      `crates/mokly-graph/src/graph.rs:130` →
      `crates/mokly-graph/src/graph.rs:131`.
    - `encoded-marker-tokens.md:6` and line 29: `marker-tokens.ts:13-27` →
      `checkMarkerTokens` at
      `packages/mokly/src/sidecar/marker-tokens.ts:15-29`.
    - `encoded-marker-tokens.md:21`: `marker-tokens.ts:5-11` → the token
      constants and `markerToken` at
      `packages/mokly/src/sidecar/marker-tokens.ts:5-13`.
    - `encoded-marker-tokens.md:6` and line 30: `markup.ts:111` → the call at
      `packages/mokly/src/sidecar/markup.ts:113`.
    - `prepare-only-describe.md:10`: `crates/mokly-sidecar/src/wire.rs:167` →
      `Response::decode_result` at `crates/mokly-sidecar/src/wire.rs:168`.
    - `postcss-source-handoff.md:9` and line 30:
      `crates/mokly-css/src/types.rs:92` → `CssProcessor` at
      `crates/mokly-css/src/types.rs:169`.
    - `postcss-source-handoff.md:10` and line 34:
      `crates/mokly-css/src/compiler.rs:146` → the `process` call at
      `crates/mokly-css/src/compiler.rs:159-162`.
    - `postcss-source-handoff.md:11` and line 38:
      `crates/mokly-render/src/stylesheet_compiler.rs:56` → the
      `PostCss::for_root` call at
      `crates/mokly-render/src/stylesheet_compiler.rs:154`.
    - `postcss-source-handoff.md:13` and line 71:
      `crates/mokly-css/src/_tests_/compiler_tests.rs:149` → the
      `CssProcessorMock::process` expectation at
      `crates/mokly-css/src/_tests_/compiler_tests.rs:247`.
  - The stylesheet record key after #664, in two items. The code pointers of
    this group hold on 2026-12-08:
    - Since #664 on 2026-12-03, `stylesheets::attempt` builds the key from
      `config.render_key_settings()`, at
      `crates/mokly-render/src/stylesheets.rs:66`.
    - That function, at `crates/mokly-catalogue/src/storybook_links.rs:57-69`,
      copies the authored configuration. It replaces the `storybook` setting
      of the flat shape, and of each part of the parts shape, with the
      effective Storybook folder of that part. A part is one product of a
      catalogue. The user chose parts on 2026-12-03, option E, and moved the
      `storybook` setting from each root to the part.
    - The same function feeds the render and comparison keys, for example at
      `crates/mokly-graph/src/config_key.rs:11` and
      `crates/mokly-render/src/bundle_inputs.rs:120`.
    - Under the Vite adapter, `attempt` also appends `:vite:`, the source
      root, and the `Debug` text of `side.vite_inputs`, at
      `crates/mokly-render/src/stylesheets.rs:73-77`. The key holds no list
      of the standalone stylesheet roots since 2026-12-08: each such root
      carries its owner part, and the stylesheet node key holds that part.
  - `stylesheet-key-unread-settings.md`, against that key:
    - Lines 16 to 17 say that `attempt` builds the key from `config.input`,
      the whole authored configuration of the side.
    - The list at lines 17 to 22 leaves out the Vite part above.
    - The **Related** entry at line 48 says that on 2026-11-28 the key still
      holds `storybook.url`. Since #664, a `url` edit no longer moves the key,
      because the folder replaces the part's `storybook` setting.
    - The **Problem**, at line 27, and option F, at line 32, still name the
      whole authored configuration and `config.input`. The fields `review`,
      `watch`, and `schema` still enter the key.
  - `vite-replaced-settings-act-as-inputs.md:257-258` names four sites that
    "read `config.input` directly". The code pointers of this group hold on
    2026-12-08:
    - `side.rs:66` → the read is at `crates/mokly-render/src/side.rs:100`.
    - `stylesheets.rs:61` and `config_key.rs:10` → since #664,
      `crates/mokly-render/src/stylesheets.rs:66` and
      `crates/mokly-graph/src/config_key.rs:11` read
      `config.render_key_settings()`. Line 68 now appends the source root.
    - That copy of `config.input` keeps the settings that the Vite adapter
      replaces, so the point of the sentence holds. Its pointers and the word
      "directly" do not.
    - `base_dependency_selection.rs:16` holds: the read is at
      `crates/mokly-cli/src/base_dependency_selection.rs:17`, in the function
      that starts at line 16.
  - `validation-identity-holds-input-lock.md`, places that the **Location**
    leaves out. The body cites each of these places, and the **Location**, at
    lines 10 to 23, names none of them:
    - `crates/mokly-compare/src/comparison.rs:60`, at line 53. The call that
      passes no reuse collection is at line 59.
    - `crates/mokly-graph/src/closure_walk.rs:28-29` and `:73`, at line 66.
    - `crates/mokly-graph/src/policy.rs:237-246`, at line 80 and line 197.
      `FilePolicy::check` is at lines 245 to 254.
    - `crates/mokly-render/src/stylesheet_cache.rs:190-208`, at line 99, and
      `crates/mokly-css/src/delivery.rs:40-41`, at line 101.
    - `src/bundler.rs:476` of the `lightningcss` 1.0.0-alpha.72 crate, at
      line 103.
    - `crates/mokly-server/src/comparison_graph.rs:224-237`, at line 135.
    - `crates/mokly-compare/src/validation_head.rs:72-80` and
      `crates/mokly-compare/src/validation_pass.rs:21`, at lines 169 to 170.
    - `crates/mokly-compare/src/reuse_optional.rs`, at line 171. Its rule for
      borrowed arenas is the doc comment at line 1.
  - `empty-tmpdir-puts-scratch-in-checkout.md`, its grade. This entry came on
    2026-12-08, and its line numbers hold at the commit of the branch
    `calummoore/mokly-connect-472-475-c-and-476-g-opja` that deletes
    item 476. They also hold at the branch head above:
    - Line 3 grades the severity High. Its **Action** says that the severity
      is High since 2026-12-07, because the run folder of `connect` holds the
      credential file of each running turn.
    - Line 97 still says: "The grade is Medium, not the High of the source
      finding." That sentence predates the grade of 2026-12-07.
  - The rule for moved code lines, in three items:
    - `vite-items-stale-facts.md:296-298` and
      `base-sidecar-index-items-stale-facts.md:247-249`, in **Wider fix**,
      say that for code lines that move, the `documentation` skill is the
      rule in force.
    - `vite-items-stale-facts.md:294-295` and
      `base-sidecar-index-items-stale-facts.md:245-246`, in **Left out**,
      leave out code pointers with no line, because "no open item proposes
      that convention".
    - `closure-read-items-stale-facts.md:235-236`, in **Wider fix**, says
      "For line pointers into code, no open item proposes a rule".
    - The `documentation` skill searches `docs/`, `plans/`, and every
      `README.md` only for a name that a change removes or renames. No rule
      of the shared skills makes a branch find the code pointers that it
      moves.
    - Since 2026-12-09, `follow-up-code-pointer-symbols.md` asks the user
      for such a rule. Its option B puts a symbol beside each code pointer,
      and its option D drops the line. So each of these five texts is false.
    - The fix names that item in place of each false text, and it keeps each
      other fact of these fields.
- **Problem:** Seventeen items hold facts that the code, a merge, or another
  item contradicts, and line pointers that miss their targets. Some facts can
  mislead a fix. One item says that a sidecar page has no free line, and the
  page has 9. Two items describe a stylesheet key that #664 changed, and one
  item counts one render worker per core. Three items name a rule in force
  for moved code lines that does not exist, or say that no item proposes one.
- **Impact if no action:** A later branch can plan a page edit around a line
  limit that does not hold, build on a stylesheet key rule that no longer
  holds, use a wrong repository name, or open the wrong code.
- **Root question:** How do these items give true facts and pointers again, at
  the head of the branch that fixes them?
- **Options:**
  - **A.** Correct only the facts that can mislead a decision or a fix, and
    leave the line pointers. Cost: readers still open wrong lines. Effort:
    Small. The facts:
    - The thread count, the page length, and the limit term.
    - The stylesheet record key in two items.
    - The repository names and the condition number.
      Add `doc-splits-have-no-removal-audit.md` to the **Location**, the count,
      and option A of `skills-repository-name.md`. When that item is closed,
      change the name to `Firna-AI/skills` directly.
    - The false texts on a rule for code pointers, in three items.
  - **B.** Correct every problem that **Background** lists, at the head of the
    fixing branch. Read each target again, name its symbol or rule beside each
    pointer, and add each missing **Location** entry. Cost: lines can drift
    again. Effort: Medium.
- **Left out:**
  - Change nothing until a branch works on each item. The user decides the
    open items from their text, so it fails the goal.
  - A test or a lint over item text. The `testing` skill gives plans no test
    apart from the link check, and a new gate needs the user.
- **Wider fix:** None in this item. The open class fix is option C of
  `follow-up-checks-miss-claim-conditions.md`, in the shared skills. For line
  pointers into code, `follow-up-code-pointer-symbols.md` asks the user for a
  rule since 2026-12-09. The `documentation` skill asks only for a search of
  `plans/` when a change removes or renames a name.
- **Previous examples:**
  - [follow-up-text-errors-2026-11-26.md](./follow-up-text-errors-2026-11-26.md),
    [follow-up-text-errors-2026-12-01.md](./follow-up-text-errors-2026-12-01.md),
    and
    [follow-up-text-errors-2026-12-02.md](./follow-up-text-errors-2026-12-02.md)
    hold earlier sets of errors in follow-up items, as does the item of
    2026-11-22 under **Related**.
  - [base-sidecar-index-items-stale-facts.md](./base-sidecar-index-items-stale-facts.md)
    and [folder-evidence-line-pointers.md](./folder-evidence-line-pointers.md)
    hold stale facts and line pointers of other items.
- **Related:**
  - [closure-read-items-stale-facts.md](./closure-read-items-stale-facts.md):
    the same class and fix, for three other items that the same review and
    checks found. B here also corrects its sentence at lines 235 to 236 on a
    rule for code pointers. One branch can fix both, and neither item waits
    for the other.
  - [vite-items-stale-facts.md](./vite-items-stale-facts.md) and
    [base-sidecar-index-items-stale-facts.md](./base-sidecar-index-items-stale-facts.md):
    the same class and fix, for other items. B here corrects their **Left
    out** and **Wider fix** texts on a rule for code pointers, which their
    own options do not change. One branch can fix all three items, and no
    item waits for another.
  - [follow-up-checks-miss-claim-conditions.md](./follow-up-checks-miss-claim-conditions.md):
    the same cause. Its line 79 names the missing **Location** entry of
    `validation-identity-holds-input-lock.md` as a case for its option D.
  - [skills-repository-name.md](./skills-repository-name.md): the same fix. B
    here adds one item to its list. The change of 2026-12-10 fixed
    `follow-up-list-approval-state.md:30`: its `AGENTS.md` pointer and its
    repository name. Neither item waits for the other.
  - [follow-up-text-errors-2026-11-22.md](./follow-up-text-errors-2026-11-22.md):
    a weak link, the same file. Its option A corrects
    `prepare-only-describe.md:57`, and B here corrects line 10 of the same
    item. Neither item waits for the other.
  - [moved-code-pointers-have-no-report.md](./moved-code-pointers-have-no-report.md):
    the same class. Its option C lists the code pointers that a change moves
    at that change. Neither item waits for the other.
  - [follow-up-upkeep-rules.md](./follow-up-upkeep-rules.md): the same class.
    Its options add upkeep rules to the shared `plans` skill, so that fewer
    items need such a fix by hand. Neither item waits for the other.
  - [item-fields-after-added-facts.md](./item-fields-after-added-facts.md): a
    weaker link of the same class. Its option B adds a rule that keeps the
    fields of an item true when a change adds facts to it. Neither item waits
    for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    the same class and fix for other items, and both items edit
    `follow-up-list-hides-item-choices.md`, and that item also edits
    `follow-up-list-approval-state.md`, so one branch can fix both.
  - [follow-up-protocol-pointers-by-section.md](./follow-up-protocol-pointers-by-section.md):
    the same cause and fix, because it records stale line pointers of items,
    the pointer `entry.rs:77` of `restore-decoder-charge.md` here among them,
    and its option D keeps doc pointers as section links. It also decides the
    form of line pointers, a section link for a doc rule and a symbol for
    code, so the re-anchor pass here can use the form of its answer. On
    2026-12-09 the branch above corrected its sentence on the pointer of
    `configured-sidecar-storybook-term-unused.md`, at its lines 174 to 176,
    so B here no longer edits that item. Neither item waits for the other.
  - [folder-evidence-line-pointers.md](./folder-evidence-line-pointers.md):
    the same pointers. Its **Location** holds the pointers
    `render_runtime.rs:138-140` and `entry.rs:77`, at lines 72 and 73 here,
    which B here also corrects. One branch can fix both. Neither item waits
    for the other.
  - [sidecar-bundle-row-fields.md](./sidecar-bundle-row-fields.md): the same
    fact. On 2026-12-09 that item got the line count of `main` for
    `docs/protocol/mokly-sidecar.md`, so B here needs no fix of it, and this
    item no longer lists it.
  - [follow-up-code-pointer-symbols.md](./follow-up-code-pointer-symbols.md):
    the same false texts. That item asks the user for the rule for code
    pointers that three items here say already exists or that no item
    proposes. B here names that item in their place. Neither item waits for
    the other.
  - [follow-up-line-references-drift.md](./follow-up-line-references-drift.md):
    the same items. Both items hold pointers in
    `installed-module-watch-paths.md`, `storybook-preset-outside-roots.md`,
    `prepare-only-describe.md`, and `postcss-source-handoff.md`, at other
    lines than here. One branch can read each of these items once. Neither
    item waits for the other.
  - [vite-replaced-settings-act-as-inputs.md](./vite-replaced-settings-act-as-inputs.md): B here corrects the four sites that its **Wider fix** said "read `config.input` directly". On 2026-12-09 the branch of pull request #798 made that correction, so that entry is done. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-09-index-types.md](./follow-up-text-errors-2026-12-09-index-types.md): the same class, from a later item check. It records other text problems of some of the items that this item names, so one branch can fix both. Neither item waits for the other.
- **Recommendation:** B. One pass corrects each fact that a decision or a fix
  of these items reads, with no answer needed.
- **Action:** fix after merge, apply B, because the texts predate the branch
  that found them, or a merge before that branch made them wrong.
