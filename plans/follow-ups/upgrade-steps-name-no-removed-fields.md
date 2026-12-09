# No check names removed fields in upgrade steps

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-09, from the branch calummoore/smaller-json-milestone-10-large-inu5, the review of the large catalogue check: the blocked wider fixes of a fixed finding.
- **Location:** `docs/guides/start/upgrade.md:373-375`, the removed index fields of the section "Upgrade to index version 11 and entry detail version 5". `docs/protocol/mokly-guides.md:190-218`, the section "Writing And Verification Rules". `scripts/verification/ratchets/public-exports.mjs` and `docs/protocol/verification-ratchets.md:152-162`, the export ratchet and its rule for removed names. The generated types under `packages/model/src/generated/catalogue/`.
- **Reason:** The branch that found the gap named the two missing fields in the guide, and each option for the class adds a requirement or a gate that the user chooses.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Upgrade guide:** `docs/guides/start/upgrade.md`, the guide that ships with `@mokly/mokly` and gives the steps of each breaking release.
  - **Upgrade step:** the section of the upgrade guide for one breaking release, with the changes that a host or an author makes.
  - **Export ratchet:** the repository check in `scripts/verification/ratchets/public-exports.mjs` that compares the public exports with the newest release.
  - **Guides contract:** `docs/protocol/mokly-guides.md`, the protocol page with the rules for the guides that the package ships and the site publishes.
  - **Generated types:** the TypeScript types that `cargo xtask generate-types` writes from the Rust model, which `@mokly/model` exports.
- **Background:**
  - The export ratchet fails when an export of the newest release is gone and the upgrade guide has no single-backtick code span with its exact name. `docs/protocol/verification-ratchets.md:152-162` gives the rule. The ratchet reads only the upgrade guide, at `public-exports.mjs:12`.
  - No rule or check does the same for a field of an exported type. The section "Writing And Verification Rules" of the guides contract, at `docs/protocol/mokly-guides.md:190-218`, says "Put exact code identifiers in code spans", but no rule there asks an upgrade step to name each removed field.
  - In index version 10, on `origin/main` at `4eb670d7f`, `CatalogueView` and `CataloguePage` carry `documentKey`, and `CatalogueDocument` carries the list `documentKeys`. The generated index types at the branch head have none of the three fields. The detail file holds them in `DetailFileView.documentKey`, `DetailFileEntry.documentKey` and `DetailFileEntry.documentKeys`.
  - The index 11 step names the other removed index fields exactly: `propSchema`, `props`, `controls`, `details.description`, `details.rationale` and `details.relatedDocs`, at `docs/guides/start/upgrade.md:373-374`. For the key fields it said only "Views, pages, and documents in the index no longer carry a document key." The branch of the **Added** line replaced that sentence at `:375` with the exact names `documentKey` and `documentKeys`.
  - On 2026-12-09, a scan of the generated types at the tag `v0.26.0` and at the branch head finds no other removed index field that the guide leaves out. The scan expands each union type to its members.
  - At the branch head, `CatalogueScreen` and `CatalogueComponent` are unions of a parent type and a variant type, at `packages/model/src/generated/catalogue/CatalogueScreen.ts:7` and `CatalogueComponent.ts:7`. At `v0.26.0` each was one object type.
  - `docs/protocol/mokly-guides.md` has 223 lines, and `docs/protocol/verification-ratchets.md` has 236 lines. The gate caps a changed protocol page at 250 lines, as `AGENTS.md:151-155` says, and `xtask/protocol-document-caps.json` holds no exact cap for either page.
- **Problem:** No rule or check asks an upgrade step to name each field that a release removes. So a step can leave a removed field unnamed, as the index 11 step did for `documentKey` and `documentKeys` until the branch of the **Added** line.
- **Impact if no action:** A host that parses the index after a format release can get no field name to search for, and only a review finds the gap. The class can come back with each format release.
- **Root question:** How does each upgrade step name every field that a release removes, before the release ships?
- **Options:**
  - **A.** Add a writing rule for upgrade steps to the section "Writing And Verification Rules" of `docs/protocol/mokly-guides.md`: "An upgrade step names each field, export, and file that a release removes or renames, by its exact identifier in a code span." Effort: Small.
    - Cost: it is a rule only, and it catches no case. The export ratchet already checks the export names.
    - It adds a requirement to a protocol page, so the user decides. The page has 223 lines, under the cap of 250.
  - **B.** Add a field check beside the export ratchet in the repository suite. Effort: Medium.
    - For each generated type that `@mokly/model` exports at the newest release tag and at the head, the check lists each field that the head no longer has. It requires each such name in a single-backtick code span of `docs/guides/start/upgrade.md`, as `docs/protocol/verification-ratchets.md:152-162` requires each removed export name.
    - It compares the code with the guide, as the export ratchet does. It does not test the words of a step.
    - It must expand a union type to its members, such as `CatalogueScreen` and `CatalogueComponent` at the head. It needs a rule for a nested field, such as `details.description`.
    - `docs/protocol/verification-ratchets.md` has 236 lines, and the gate caps a changed protocol page at 250 lines. So the rule of the check needs a page of its own or a reviewed cap.
    - The tests can use the git fixtures of `tests/public_export_ratchet_git.test.ts`.
    - It would have stopped the index 11 case before the merge. It adds a gate, so the user decides.
  - **C.** Generate the list of removed fields into the guide. Effort: Large.
    - A generator compares the fields as B does. It writes the removed names in code spans between comment markers in the section of each release.
    - A drift check fails until its output is committed, as `npm run palette:check` does, under `AGENTS.md:123-126`.
    - Each section needs the release pair of its list, kept outside the guide, because `docs/protocol/mokly-guides.md:160-161` allows no version literal in a guide other than the package version. Each release must fix the pair of its section.
    - Write the list as code spans, not as a table with the first header `Type`. `tests/guides_reference.test.ts:230-239` requires each first-column name of a `Type` table to be a root export of `@mokly/mokly`.
    - Cost: the work of B, plus a generator, a release step, and generated text inside the authored steps. It changes the guides contract and the release steps, so the user decides.
- **Left out:**
  - Change nothing. It fails the goal, because no rule or check asks for the names, and the index 11 step left two fields unnamed until a review found them.
  - A guide test of the words of each step. It is a test of doc prose. A check that compares the removed fields of the code with the code spans of the guide is B.
  - A fix of one step only, such as a table of the removed fields of index 11. The branch of the **Added** line already named the fields, and a fix of one step does not reach the next release.
- **Wider fix:** B. It catches each removed field before the merge. A is the rule-only fix and catches no case. C also writes the names, but its guarantee still rests on its drift check, and it adds a generator and a release step.
- **Previous examples:**
  - The index 11 case at `docs/guides/start/upgrade.md:373-375`, fixed in the branch of the **Added** line. The class has no other case.
  - On 2026-12-08 the review of the branch `calummoore/json-optimisation-plan-4bg8` listed two texts that put `documentKey` in the index: the doc comment at `crates/mokly-graph/src/types.rs:41`, and the term "Document key" of `plans/follow-ups/config-keys-hash-written-values.md`. Since a change of the same day, both name the entry detail files: the doc comment at that line, and the term of the item at its lines 49-50. The **Background** of the item says at its line 65 that the catalogue index reader rejects that field. They were stale facts, another class.
- **Related:**
  - [test-index-edits-keep-unknown-fields.md](./test-index-edits-keep-unknown-fields.md):
    a weak link, the same remedy. Its option C checks test inputs with field
    lists that follow the generated index types, as B here compares the
    fields of the generated types. Neither item waits for the other.
  - [index-types-allow-mixed-records.md](./index-types-allow-mixed-records.md):
    a weak link, the same generated types. Its option C adds an
    always-absent marker field to each member of the unions that B here
    expands. A marker such as `detailId?: never` keeps the name of a removed
    field, so B must not count a marker as a field. Neither item waits for
    the other.
  - [upgrade-guide-passes-300-lines.md](./upgrade-guide-passes-300-lines.md): the same file. B here reads only `docs/guides/start/upgrade.md`, as the export ratchet does. Options B and F there keep the catalogue format sections on that page, and F there moves the four frame sections to a third guide. So under F, B here must still find each removed field of a frame release on `start/upgrade.md`. Options D, E and F there retire or move sections, and C here writes a list into the section of each release. The branch that lands second moves the lists with their sections. Neither item waits for the other.
  - [model-frame-public-export-baselines.md](./model-frame-public-export-baselines.md): the same code. That item asks whether the export ratchet audits the exports of `@mokly/model`, and B here reads the generated types that `@mokly/model` exports at the same release tags. The branch that lands second keeps one list of audited packages for both checks. Neither item waits for the other.
  - [public-export-ratchet-history.md](./public-export-ratchet-history.md): the same cause. B here compares with the newest release tag, so a clone without the newest tags gets false findings, as that item records for the export ratchet. Its answer applies to B too. Neither item waits for the other.
  - [connect-members-guide.md](./connect-members-guide.md): a weak link, the same section "Writing And Verification Rules" of `docs/protocol/mokly-guides.md`. A here and options A and B there each add a rule to it. The branch that lands second updates the line numbers that it cites. Neither item waits for the other.
  - [upgrade-guide-calls-every-story-a-variant.md](./upgrade-guide-calls-every-story-a-variant.md), [upgrade-guide-overstates-component-providers.md](./upgrade-guide-overstates-component-providers.md) and [upgrade-guide-frame-wire-version-mismatch.md](./upgrade-guide-frame-wire-version-mismatch.md): a weak link, the same file. Each records another sentence of the upgrade guide that needs a correction. Neither item waits for the other.
  - [detail-position-error-not-exported.md](./detail-position-error-not-exported.md): the same section of the upgrade guide. That item cites `docs/guides/start/upgrade.md:379-380`, in the index 11 section, and C here writes a list of removed fields into that section, which moves those lines. The branch that lands second updates them. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md): a weak link, the same file. Its entry from the review of #785 records another sentence of the upgrade guide that needs a correction, at `docs/guides/start/upgrade.md:340`. Neither item waits for the other.
  - [config-keys-hash-written-values.md](./config-keys-hash-written-values.md): the same text. **Previous examples** here cites its term "Document key", which once put `documentKey` in the index and now says that each detail file carries the key. That item names this one in its **Related** slot. Neither item waits for the other.
  - [oversized-family-loses-size-warning.md](./oversized-family-loses-size-warning.md): a weak link, the same section of the upgrade guide. Its option C changes the sentence at `docs/guides/start/upgrade.md:527-528`, in the size bullet of the index 11 section, and C here writes a list of removed fields into that section. Neither item waits for the other.
  - [guides-cannot-link-protocol-rules.md](./guides-cannot-link-protocol-rules.md): a weak link, the same section and the same contract page. Its options add a link to the size bullet of the index 11 section, into which C here writes a list of removed fields. Its option D changes `docs/protocol/mokly-guides.md`, the page that A here measures against the cap of 250 lines. Neither item waits for the other.
- **Recommendation:** B. It is the cheapest option that catches each removed field before the merge, because A catches no case and C adds a generator and a release step for the same guarantee.
- **Action:** decide after merge, because each option is blocked: A and C add a requirement to a protocol page, and B adds a new gate.
