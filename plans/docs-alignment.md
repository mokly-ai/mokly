# Docs alignment with the documentation skill

Status: Active. On branch `calummoore/docs-alignment-plan-3965`, no pull
request yet. The pull request that completes the work deletes this plan, as
the `plans` skill says.

An audit on 2026-12-11 checked every Markdown page under `docs/` against the
`documentation` skill. The audit left out the source trees `docs/mockups/src`
and `docs/design/specs`, the READMEs outside `docs/`, and the completeness
rule of protocol docs. Of 406 protocol docs, 356 break at least one rule,
with about 1,500 hits in total. Most pages still state real requirements. The
hits are stray sentences, and a few page families read as implementation
guides. The ops pages act as dated evidence logs. The guides and the
architecture docs mostly follow the rules.

The hits by class, over all protocol docs:

| Class                                                                  | Pages | Hits |
| ---------------------------------------------------------------------- | ----: | ---: |
| Internal mechanics, benchmark numbers, implementation tips             |   243 |  560 |
| Facts stated twice, or two pages that contradict                       |   136 |  200 |
| Several requirements in one sentence, pages packed to the 250-line cap |   120 |  140 |
| Names of source files, functions, crates, or private tokens            |   111 |  177 |
| Content in the wrong home: how-to guides, code entry points            |    59 |   82 |
| Dated decisions, decision logs, history                                |    59 |  142 |
| Decisions without a rejected option or a reason, plan-local numbers    |    58 |  102 |
| Case lists that the tests should hold                                  |    61 |   80 |
| Status lines that are vague, cross-branch, or missing                  |    24 |   25 |

The line-level hits are in `.context/docs-alignment/` of the workspace that
wrote this plan: one report per area, the scan script, and the options
checks. An implementor without those files reads each page of its milestone
in full against the rule of that milestone. The audit counts are a guide,
not a checklist.

This change moves each sentence to its home, as the table "The home of each
kind of content" in the `documentation` skill gives. It changes no
requirement. When a sentence mixes a requirement with mechanics, the
requirement stays, written as the observable rule. When two pages
contradict, the code decides which side is right. When the code does not
settle it, the case becomes a decision for the user. The change adds doc
comments to code, so it needs the complete gate.

User answer, 2026-12-11: Cal asked for this audit and a plan to align
`docs/`. The request chooses option B of
[the item for docs added after the audit](./follow-ups/docs-added-after-audit-keep-code-names.md):
one plan and pull request align every protocol doc. That item worried that
B deletes doc content. The mechanics design call below moves each passage
to a home instead, so no fact is lost.

This plan applies or overlaps these open follow-up items. The milestone that
applies each one deletes it or narrows it:

- [Cloud build pages name code](./follow-ups/cloud-build-pages-name-code.md),
  option A, in Milestone 6.
- [CI timing mechanics](./follow-ups/ci-timing-protocol-mechanics.md),
  option B, in Milestone 11.
- [Retention protocol mechanics](./follow-ups/retention-protocol-restores-test-mechanics.md),
  option C, in Milestone 10.
- [Connect decisions without a rejected option](./follow-ups/connect-page-decisions-name-no-rejected-alternative.md),
  option A, in Milestone 3.
- [Pages that pass caps through long lines](./follow-ups/protocol-pages-pass-caps-through-long-lines.md),
  option B, in Milestone 12.
- [Operator docs past 300 lines](./follow-ups/operator-docs-pass-300-lines.md),
  option A for the pages under `docs/ops`, in Milestone 13.
- [Repository cutover after the merge](./follow-ups/repository-cutover-after-merge.md),
  its third task only, in Milestone 13.
- The three items of decisions 1 to 3, after the user answers.

Contract owners:

- The `documentation` skill of the shared skills.
- The [protocol index](../docs/protocol/README.md) and the
  [repository rules](../AGENTS.md#repository-rules).

## Decisions

Each decision is an open follow-up item of the kind Needs decision. The item
holds the full record: background, options, left-out approaches, and related
items. This section gives the root question, the options in one line each,
and the recommendation. The letters are the letters of the item.

### 1. Who decided and when, on a decision in force

- **Item:** [dated decisions](./follow-ups/dated-decisions-in-protocol-pages.md).
  **Severity:** Low. **Effort:** Medium.
- **Root question:** What does a decision in force on a protocol page give
  about who decided and when, and in which one shape?
- **Options:**
  - **A.** Give neither a date nor a decider.
  - **B.** Give the decider and no date, as "Decision by Cal:".
  - **C.** Give both, as "Decision by Cal on {date}:".
  - **D.** Added by the options check: give neither, and end each decision
    with a link to its merged pull request, such as "(#732)".
- **Scale:** The item counts 29 dated decisions on 14 pages. On `main` at
  `03b35577c` the options check counts about 124 on 37 pages. 63 of them
  name an orchestrator agent whose plan is not on `main`.
- **Recommendation:** A, not the item's B. Under the decision test every
  merged decision binds an agent in the same way, whoever made it. The
  plan and then the pull request description already keep the decider and
  the date.
- **Action:** ask the user, because Milestone 3 waits for the answer, and
  each option changes the shared `documentation` skill, which Cal reserved
  for himself on 2026-12-06.

### 2. The shape of a decision with several rejected options

- **Item:** [several rejected alternatives](./follow-ups/decisions-with-several-rejected-alternatives.md).
  **Severity:** Low. **Effort:** Small.
- **Root question:** Where, and in which form, does a decision keep its
  rejected alternatives, so that an agent meets each reason and pages stay
  short? The options check widened the item's question, which assumed the
  protocol page.
- **Options:**
  - **A.** One sentence for the choice and its reason, then one "Rejected:"
    sentence that names each alternative with a short reason.
  - **B.** Allow one short sentence for each rejected alternative.
  - **C.** Keep only the one or two likeliest alternatives on the page.
  - **D.** Added by the options check: B, and move each decision about
    mechanics, with its rejected alternatives, to the doc comment of the
    code that makes the choice.
- **Scale:** The item counts 51 paragraphs on 18 pages. On `main` the
  options check counts 61 on 28 pages, and 191 paragraphs on 100 pages
  with two or more alternatives in either form.
- **Recommendation:** D, not the item's A. D keeps the form that most pages
  use, and the form of A saves only about 10 lines over all pages. It
  moves the longest decisions to the code, as the mechanics design call
  already does.
- **Action:** ask the user, because Milestone 3 waits for the answer, and
  each option changes the shared `documentation` skill, which Cal reserved
  for himself on 2026-12-06.

### 3. How the mockups README gets short

- **Item:** [mockups README](./follow-ups/mockups-readme-passes-300-lines.md).
  **Severity:** Low. **Effort:** Medium.
- **Root question:** How does the mockups README stay short enough to read,
  and keep each fact in its home?
- **Options:**
  - **A.** Applied on 2026-11-03: the authoring steps moved to their own
    page.
  - **B.** Cut Key Code to the first entry points, one sentence each. Move
    the mechanics into doc comments.
  - **C.** A and B. A is done, so C is now the same as B.
  - **D.** B, and move the steps for a registered component and the test
    harness paragraphs to their homes.
  - **E.** B, and split Key Code into one README for each large area.
  - **F.** Added by the options check: D, and generate Key Code from the
    first sentence of the doc comment of each entry point, with a drift
    check. The drift check is a new gate.
- **Recommendation:** D. It brings the README to about 270 lines with
  moves only. F protects the codebase best, because it stops the growth
  inside one line that a line count misses.
- **Action:** ask the user, because Milestone 14 waits for the answer, and
  Cal kept options B and C for himself on 2026-11-03.

## Design calls

- My call, 2026-12-11, after the options check: give each kind of mechanics
  text the home that the `documentation` skill names. The first draft of
  this plan asked the user to approve deletions. The options check found an
  approach that loses no fact, so no deletion needs approval. In detail:
  - Rewrite each sentence with a visible effect as the observable rule.
    Write no new limit from an effect on speed only.
  - Keep a decision that protects a requirement next to that requirement.
  - Move internal decisions, with their rejected options and reasons, and
    other explanations to a doc comment at the code. Put a measured number
    that justifies a constant at that constant.
  - Move component roles to the existing architecture docs. Move rules for
    work to the README next to the code. Move advice for outside
    implementers to the guide that serves them.
  - Record measurement logs, run evidence, and external quotes under
    "Removed history" below.
  - Drop a sentence that a doc comment, a README, or a development page
    already holds. Correct or drop a sentence that the code contradicts.
  - Rejected: a move of everything into doc comments and `### Key Code`,
    because the skill keeps Key Code to entry points. Rejected: a deletion
    without a move, because it loses facts that no other place holds.
- My call, 2026-12-11, after the options check: keep the current state and
  the live steps of the ops pages, and move their history to the change:
  - Replace the "Live Evidence" section of `docs/ops/build-template.md` with
    a short release table. It gives the release of each environment and the
    releases that a rollback can use. Point the promotion and rollback steps
    at it.
  - Remove the dated narrative, the deploy rollout log, the 0.18 cutover
    section, and the dated records of `preview-verification.md`,
    `production.md`, `secrets.md`, `publish-smoke.md`, and `foundation.md`.
    Keep "Clean Checkout" and each measured number that is the reason for a
    current setting.
  - Make each runbook step that writes a record into a page write it into
    the deployment change, as `build-template.md` already says.
  - Rejected: a deletion of "Live Evidence" as a whole, because the
    promotion and rollback steps read it.
- My call, 2026-12-11: drop plan-local decision numbers, such as "track I
  decision 11, option B". Only four plans are on `main`, so the numbers
  cannot be looked up. Record each removed number under "Removed history".
  When a decision has no reason, take the reason from the merged pull
  request. When none exists, keep the decision and list it in the pull
  request description. Do not invent a reason.
- My call, 2026-12-11: keep the status lines that link the agents panel
  plan on the branch `calummoore/adding-agents-panel-plan-brrd`. The branch
  exists, and the skill asks for a link to the milestone heading. The
  pages are `mokly-connect.md`, `mokly-connect-agents.md`,
  `cloud/connected-machines.md`, `architecture/cloud.md`, and
  `architecture/cloud-branch-sandboxes.md`.
- My call, 2026-12-11: give the draft contracts `cloud/approvals.md` and
  `cloud/screen-comments.md` a status line. It links one new follow-up item
  of the kind Needs decision for the review phase. Their 503 routes stay as
  requirements.
- My call, 2026-12-11: replace the hand-written route and field blocks of
  `cloud/rest-api.md` and `docs/api/README.md` with links to the generated
  OpenAPI document. Keep the table of error reasons, because the gate reads
  it. The prose keeps only the semantics that the generator cannot express.
- My call, 2026-12-11: keep the token tables of `cloud/design-tokens*.md`.
  They state design requirements, and the token source implements them.
- My call, 2026-12-11: keep `docs/product-direction.md` as a direction page.
  Fix its stale facts and its "Open Decisions" section, which the move into
  this repository answered.
- My call, 2026-12-11: add no lint for dates, decision numbers, or code
  paths in protocol docs. A new lint needs your approval, and the `testing`
  skill keeps checks off doc prose.
- My call, 2026-12-11: split a guide that passes 300 lines. The
  [guides contract](../docs/protocol/mokly-guides.md) already asks for
  about 200 lines per guide. Keep the removed export names in
  `docs/guides/start/upgrade.md`, because the gate reads them there.
- My call, 2026-12-11: do not split a protocol page that the site publishes
  under the fixed list of [site docs](../docs/protocol/cloud/site-docs.md),
  such as `mokly-upload.md`. A split changes that requirement. Record a
  follow-up item for such a page when it stays over its cap.

## Removed history

One line for each page that loses history, dated decisions, decision
numbers, or evidence: the page and its permalink at the base commit
`03b35577c`. The pull request description copies this list.

## Milestone 1: Documentation and protocol: contradictions, facts, indexes

Depends on: none

Settle each contradiction against the code, fix the wrong facts, and fix the
indexes. Each later milestone then works from one consistent set of
requirements.

- [ ] Settle each contradiction. Read the code, change the wrong side, and
      raise a decision when the code does not settle it:
  - [ ] The browser shard count: 9 in `ci-workflow.md` and the shard file,
        14 in `ci-verification.md` and `remote-verification-testbox.md`.
  - [ ] The three reasons for the missing `stale-generated-output` cause in
        `cloud/changes-check-builds.md`, `cloud/cloud-build-api.md`, and
        `cloud/cloud-build-lifecycle.md`.
  - [ ] The rows for `plans/`, `packages/app/`, and `apps/mockups/` in the
        two repository layout pages.
  - [ ] The cache kinds of `mokly-base-cache.md`, lines 11 and 171.
  - [ ] The identity exclusions of `mokly-export.md` lines 89 and 171, and
        `mokly-export-browser.md`.
  - [ ] The Windows base rule of `mokly-paths.md` lines 198 to 216.
  - [ ] The wrapper elements of `mokly-comparison-tree.md` lines 65 and 88.
  - [ ] "Decision 4, option A" names two decisions: `cloud/site-design.md`
        and `cloud/shared-controls.md`.
- [ ] Fix the wrong facts: the TypeScript project count in
      `docs/development/README.md`, the crate prefix sentence in
      `docs/architecture/cloud.md`, and the released version in
      `docs/product-direction.md`.
- [ ] Fix the contradiction between the upgrade steps at lines 434 and 495
      of `docs/guides/start/upgrade.md`.
- [ ] Repoint the `#wire-protocol-v3` links of the frame pages to the
      current wire section.
- [ ] Link `cloud/README.md` from the protocol index and
      `development/cloud.md` from the docs index.

## Milestone 2: Status lines and plan links

Depends on: none

Make each status line say which behaviour is missing and link its owner.

- [ ] Rewrite each status line that only says "Follow-up work remains":
      `ci-test-timing.md`, `dependency-maintenance-choices.md`,
      `mokly-base-install-processes.md`, `mokly-documents.md`,
      `mokly-publication.md`, `mokly-runtime.md`, `mokly-shell-delivery.md`,
      and `mokly-model-package.md`.
- [ ] Check `cloud/desktop-app.md`, `cloud/viewer.md`, and
      `cloud/viewer-read-model.md` for unbuilt behaviour. Add a follow-up
      item and a status line for each gap.
- [ ] Add the status lines and the follow-up items for the draft contracts,
      as the design calls say.
- [ ] Add each page with a status line to the **Done when** field of its
      follow-up item, such as `receiver-read-model-validation.md`.
- [ ] Move each plan or follow-up link outside a status line into the
      status line, or drop it: `mokly-shell-canvas-stage.md`,
      `mokly-story-component-uses.md`, `mokly-documents.md`,
      `repository-layout.md`, `cloud/repository-layout.md`, and
      `cloud/repository-verification.md`.

## Milestone 3: Dated decisions, history, and decision numbers

Depends on: 1, decisions 1 and 2

Apply the answers of decisions 1 and 2 and the decision number call on
every protocol page. The heaviest pages are the viewer selection, layers,
and instance copy pages, the component explorer and inspector pages, and
`cloud/cloud-build-template.md`.

- [ ] Change the `documentation` skill to the answers of decisions 1 and 2
      in one pull request to `Firna-AI/skills`. Branch: a sub-workspace of
      the skills repository.
- [ ] Give each dated decision the shape of the answer to decision 1.
      Add each page to "Removed history".
- [ ] Give each decision with several rejected options the shape of the
      answer to decision 2.
- [ ] Remove the plan-local decision numbers. Add the missing rejected
      option and reason from the merged pull request.
- [ ] Apply option A of the connect decisions item.
- [ ] Remove the history sentences: what the code did before, migration
      narrative, and finished rollouts.
- [ ] Remove the dated decisions of `docs/ops/build-template.md` and
      `docs/ops/preview.md`.

## Milestone 4: One home for each fact

Depends on: 1

Keep each fact in one page and link to it from the others.

- [ ] Make `docs/protocol/repository-layout.md` the owner of the directory
      rows and the toolchain pins. Link to it from the cloud page.
- [ ] Apply the REST design call to `cloud/rest-api.md` and
      `docs/api/README.md`. Move the lint rules and the `packages/app` rule
      of the API README to the README of their code.
- [ ] Keep the `<base href>` rule only in `mokly-logical-links.md`. Link to
      it from the four other pages.
- [ ] Keep the GitHub environment variable rule only in
      `cloud/github-app.md`.
- [ ] Replace the copy of the skill's home table in `docs/README.md` with a
      link to the `documentation` skill.
- [ ] Merge each other duplicated fact that the audit lists, page family by
      page family.

## Milestone 5: Wrong-home pages

Depends on: 4, decision 3

Move the how-to guides and the code entry points out of the protocol docs.
The requirements of each page stay.

- [ ] Move the entry points in the code lists of
      `cloud/product-mockups-viewer-builds.md`, `cloud/mockups.md`,
      `cloud/product-mockups.md`, and `cloud/mockup-verification.md` to
      the Key Code of `docs/mockups/README.md`, in the shape that the
      answer of decision 3 gives. Drop the file lists that the code tree
      already shows.
- [ ] Move the prop guide of `cloud/shared-control-registrations.md` to the
      README of the shared controls.
- [ ] Move the developer steps of `remote-verification-testbox.md`,
      `developer-test-commands.md`, and `verification-ratchets.md` to
      `docs/development`.
- [ ] Move the artboard lists of the design inventory pages to
      `docs/design/README.md`. Keep each rule about what a user sees.
- [ ] Move each other wrong-home passage that the audit lists.

## Milestone 6: Code names

Depends on: 3, 4, 5

Remove the names of source files, functions, types, crates as code units,
and private tokens. A name that is itself the boundary stays, such as a
configuration file, a command, a flag, or a wire field.

- [ ] Replace the links to generated `.ts` files and the "model crate's
      types" phrases with links to the protocol page of each shape.
- [ ] Apply option A of the cloud build pages item. Move each entry point
      to the `### Key Code` section of its crate README.
- [ ] Remove the private `--mbk-*` and `--chrome-*` tokens of the viewer
      palette pages.
- [ ] Remove each other code name that the audit lists.

## Milestone 7: Mechanics in Mokly pages a to f

Depends on: 6

- [ ] Apply the mechanics design call to `docs/protocol/mokly-[a-f]*.md`.
      Start with the base cache, build pass, comparison capture, and
      comparison reuse pages.

## Milestone 8: Mechanics in Mokly pages g to r

Depends on: 6

- [ ] Apply the mechanics design call to `docs/protocol/mokly-[g-r]*.md`.
      Start with `mokly-git.md`, `mokly-on-demand-background.md`, and the
      imported styles pages.

## Milestone 9: Mechanics in Mokly pages s to z

Depends on: 6

- [ ] Apply the mechanics design call to `docs/protocol/mokly-[s-z]*.md`.
      Start with the sidecar, render store, runtime, and timing pages.

## Milestone 10: Mechanics in cloud pages

Depends on: 6

- [ ] Apply the mechanics design call to `docs/protocol/cloud/*.md`. Start
      with the cloud build, live channel, and connected machines pages.
- [ ] Apply option C of the retention protocol item.

## Milestone 11: Mechanics in repository pages

Depends on: 6

- [ ] Apply the mechanics design call to the protocol pages whose names do
      not start with `mokly-`, such as the CI, verification, and release
      pages.
- [ ] Apply option B of the CI timing item.

## Milestone 12: Case lists, packed sentences, and page splits

Depends on: 7, 8, 9, 10, 11

- [ ] Replace each case list with one rule. Check that a test holds the
      cases, and keep the list when no test does.
- [ ] Split each sentence that holds more than one requirement, and apply
      option B of the long lines item.
- [ ] Split each page that still has more than 245 lines into linked pages,
      except the pages that the site publishes. Add each new page to the
      protocol index.

## Milestone 13: Ops and development pages

Depends on: 2

- [ ] Apply the ops history design call.
- [ ] Apply the third task of the repository cutover item. Move "Prepare
      Conductor" to the page that owns the Conductor setup. Narrow the item
      to its other two tasks, and update the items that cite the old lines.
- [ ] Record a follow-up item for the proofs that `deploy.md` and
      `production.md` say were not repeated for the new host names.
- [ ] Remove the old milestone names from `docs/ops/publish-smoke.md` and
      the branch and pull request names from `docs/ops/foundation.md`.
- [ ] Move each requirement in an ops or development page to its protocol
      doc, and link to it.
- [ ] Move each plan or follow-up link of an ops page into a status line,
      or drop it.
- [ ] Split each ops and development page that still passes 300 lines.

## Milestone 14: Guides and other pages

Depends on: 1, decision 3

- [ ] Say which release each step of `docs/guides/start/upgrade.md` is
      for. Move its notes for the Mokly Cloud operator to `docs/ops`.
- [ ] Split each guide that passes 300 lines, as the guide design call says.
- [ ] Apply the answer of decision 3 to `docs/mockups/README.md`, and
      update the counts of its item.
- [ ] Apply the product direction design call.
- [ ] Bring `docs/architecture/rust-core.md` under 250 lines.

## Milestone 15: Verification, commit, review, and pull request

Depends on: every other milestone

- [ ] Delete or narrow each follow-up item that this plan applied, as the
      list at the top says.
- [ ] Run `npm run format:check` and
      `npm test -- tests/markdown_links.test.ts`. Run
      `cargo xtask check --suite repository` for the file length caps.
- [ ] Run the complete gate, because the change adds doc comments to code.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request as the `finish-work` skill says. Its
      description into `main` starts with the section
      `Needs an answer before merge`. It also gives the decisions and the
      design calls of this plan with their dates, the list under "Removed
      history", a permalink to this plan, and the follow-up items that the
      change adds or removes.
