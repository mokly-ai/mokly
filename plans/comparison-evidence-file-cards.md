# Comparison evidence file cards

Status: Active. On branch `calummoore/expandable-file-cards-in-comparison-ngb7`,
no pull request yet. The pull request that completes the work deletes this
plan, as the `plans` skill says.

The comparison details of the viewer's right panel list the files that may
affect an entry. `@mokly/ui` draws each file as a bullet with its full path,
then each outcome sentence, then a nested bullet list of selector chips. In
the 312px panel the path wraps inside folder names, two indents take about
70px, and the chip's `word-break: break-all` breaks selectors inside words.

This change draws each file as a card. A file with outcomes is a card that
opens and closes: its header names the file and counts its changed styles,
and its body holds the outcome sentences and the selectors. An excluded file,
and a file without outcomes, is a static card. The copy, the data types, and
the viewer containers do not change. The Canvas mockups render the shipped
`ComparisonEvidence`, so the mockup milestone changes the package component
and its stylesheet.

## Decisions

Cal chose these on 2026-12-03, after the study in `mokly-ai/mokly-site-redesign`
pull request #2, folder `claude/evidence-details/`, row "Chosen · Expandable
file cards".

1. **Design:** file cards that open and close. Rejected: today's nested
   bullets, sections with hairlines, static file cards, a tree, an editor
   block, and collapsible rows without cards.
2. **Open state:** when only one stylesheet is listed, its card starts open.
   When several are listed, every card starts closed. Cal approved that the
   evidence of several files stays hidden until the reader opens a card.
3. **Count:** the card header shows the number of selectors across the file's
   outcomes. A file without selectors shows no count.

## Design

- The lead sentence stays above the cards. Every sentence keeps its copy.
- Each card has a full 1px `--chrome-border` border, a 10px radius and a
  `--chrome-bg` fill. Cards stand 10px apart. No card has an accent edge.
- The whole header is the toggle, a native `details` and `summary`. It holds
  a chevron that turns 90° when open, the file name in 600 weight over its
  folder in 11px mono, and the count in a `--chrome-count-bg` pill with
  tabular numbers. The header has a `--chrome-hover` fill and the inset focus
  glow of the package.
- The body holds each outcome sentence in 12.5px `--chrome-muted` below a
  hairline, then one code block with one selector on each line, in 11.5px
  mono with a hanging indent.
- A folder wraps only after a `/`. A selector wraps only before `.`, `:`,
  `[`, `>`, `~` or `+`, or after `(` or a space.
- The excluded list keeps its sentence and its "Examined and excluded:"
  paragraph. Each excluded file is a static card with a file icon, the name
  and the folder.

Design calls, each mine, on 2026-12-03:

- **Count words:** the pill shows the number to the eye and hides it from
  assistive technology. A visually hidden text, "N changed style" or "N
  changed styles", names it. Reason: Chromium ignores `aria-label` on a plain
  `span`, so the study's markup reads only the number. The probe is in
  `.context/comparison-evidence-file-cards/aria-probe-output.txt`.
- **Long parts:** each part of a folder is an inline block that wraps only
  where it alone is wider than the line. Each part of a selector after its
  first is one too. Reason: a nowrap part wider than the card would be cut off
  by the card's rounded edge. The first part of a selector is inline text, so
  the row's hanging indent sets every wrapped line. An oversized first part
  still wraps inside the card (review finding 8, 2026-12-04).
- **Whole tokens:** an escaped character, an attribute selector with its
  value, and the `::` of a pseudo-element stay in one part. Reason: a break
  there splits one name, which the design forbids.
- **Files without outcomes:** a changed font or image has no evidence to
  open, so it is a static card like an excluded file. The open rule counts
  the stylesheets with outcomes. Reason: Cal's rule names stylesheets, and a
  toggle that opens nothing is a broken control.
- **Code block fill:** `--cv-surface-muted`, the product role with the
  study's light code fill. The brief names no fill.
- **Icons:** the Canvas `chevron` and `document` glyphs, as `InspectFold`
  draws its chevron. Reason: the right panel draws the Canvas family.
- **Open state over time:** each card takes the open rule when it renders.
  When the list changes between one stylesheet and several, the rule applies
  again. Otherwise a reader's toggle holds while the card stays mounted. The
  viewer remounts the evidence for each screen and each component, but not
  between two whole-document pages, which review finding 1 brings to Cal.
  It does not remount it on a move inside one variant set either, because
  the pages of a set share one workspace. Such a move goes between a
  component's own page and a variant's page, or between two variants (review
  finding 7, 2026-12-04).
- **Host rules:** the package sheet alone spaces the evidence's own
  paragraphs and lists, and its rules reach only those direct children, so
  the cards keep their own spacing and type. The Changes tab and the design
  sheets keep only the type of the evidence's own text and the frame of its
  section. Reason: the old descendant rules set the card's sentences to the
  panel's paragraph margin, and the host copies of the spacing rules repeated
  the package's values (review finding 4, 2026-12-04).
- **Design sheets:** `design-canvas-changes.css` imports the package
  stylesheet of the evidence, as `AGENTS.md` asks for a package component.
  `design-canvas-evidence.css` held only the bullet rules, so it goes, with
  its entries in the configuration and in the sheet lists of the design
  checks, the Rust design matrix included.

Design calls of Milestone 1, made by the `ui implementor` and accepted by me
on 2026-12-04:

- **Modules:** `file-card.tsx` draws the cards and `wrap-parts.ts` splits a
  folder or a selector into its parts, so each file stays near 200 lines.
- **More whole tokens:** a quoted string, a hex escape with its one trailing
  space, and an escaped bracket also stay in one part. Reason: each is part
  of one CSS name.
- **Header corners:** the header takes a 9px radius, with square bottom
  corners while the card is open, so the hover fill and the focus glow
  follow the card's corners.
- **Spoken folder:** Chromium reads each folder part as its own word, such as
  "static/ mokly-generated/ styles/". No change. Reason: the words and the
  slashes stay the same, and each other fix adds duplicate text.
- **Count test:** the test reads a header's name from its content without
  the parts hidden from assistive technology. Reason: Testing Library gives
  a `summary` no role, and its name rules accept the `aria-label` markup that
  Chromium ignores.
- **Canvas outcome lines:** the Canvas sheet keeps the outcome lines at 12px
  with a 1.5 line height, which the deleted sheet gave them.

Design calls of review fix round 1, on 2026-12-04, made by the implementors
and accepted by me:

- **List role:** the files list, the excluded list and each selector list
  render through one `EvidenceList`, which gives the `ul` the role `list`
  and owns the one rule that removes the markers. Reason: WebKit exposes a
  list without markers and without a role as a group (review finding 2).
- **List kinds:** `EvidenceList` takes a typed kind, `files`, `excluded` or
  `selectors`, through a fixed class map, and each caller keeps its items.
- **Dead class:** the Inspect evidence of the Canvas mockups drops the class
  `cv-ev-inspect`, because the deleted spacing copies were its only rules.

Design calls of review fix round 2, on 2026-12-04, each mine:

- **Distinct selectors:** the count of a card is the number of distinct
  selectors across the file's outcomes, so a selector that two outcomes list
  counts once. The shell presentation contract states the rule. Reason: the
  label says "changed styles", and a selector that two outcomes list is one
  changed style. Cal's decision 3 left the repeated case open, because the
  study never repeats a selector inside one file (review finding 6).

Contract owners:

- [CSS evidence in the shell](../docs/protocol/mokly-css-evidence-shell.md).
- [CSS evidence presentation](../docs/protocol/mokly-css-evidence-presentation.md).
- [Canvas loading, search and evidence inventory](../docs/protocol/mokly-shell-canvas-inventory-states.md).
- The [`@mokly/ui` README](../packages/ui/README.md) and the
  [design library stylesheets README](../examples/basic/design-library/README.md).

## Milestone 1: File cards in the package and the Canvas mockups

Tags: mockup

Depends on: none

The `@mokly/ui` evidence draws the cards, and the Canvas evidence mockups show
them.

- [x] Draw the changed files and the excluded files as cards in
      `packages/ui/src/comparison-evidence/`.
- [x] Style the cards in `comparison-evidence.css`, and scope the host rules
      of `changes-panel.css` to the direct paragraphs and lists.
- [x] Update `packages/ui/tests/comparison-evidence.test.tsx`, with a test of
      the open rule and a test of the count's accessible name.
- [x] Import the package stylesheet in `design-canvas-changes.css`, scope its
      evidence rules, and delete `design-canvas-evidence.css` with its
      references.
- [x] Update the descriptions of the Canvas evidence mockups.
- [x] Run the mockup check named in `AGENTS.md`. Smoke-test the evidence pages
      in light and dark at the panel width.
- [x] Update the design and the TODOs of this plan for each problem that the
      mockups show.

Report: `.context/comparison-evidence-file-cards/reports/m1-ui-implementor.md`.

## Milestone 2: Documentation and protocol

Depends on: 1

- [x] State the cards, the open rule with Cal's decision, the count, the
      wrapping and the card spacing in the shell presentation contract.
- [x] Align the presentation contract and the Canvas inventory with the cards.
- [x] Update the `@mokly/ui` README and the design library stylesheets README.

Report: `.context/comparison-evidence-file-cards/reports/m2-docs-implementor.md`.

## Milestone 3: Tests outside the UI package

Depends on: 1

- [x] Move the viewer and tooling tests that assert the old markup to the
      cards, with every assertion kept.
- [x] Open the card first in each browser spec that checks a selector of a
      case with several files.
- [x] Run each changed browser spec 10 times.

Report: `.context/comparison-evidence-file-cards/reports/m3-non-ui-implementor.md`.

## Milestone 4: Verification, commit, review, and pull request

Depends on: 1, 2, 3

- [x] Check the cloud contract fixtures for drift with the `cloud-fixtures`
      suite. Since #699 the fixtures embed a frozen viewer client, so this
      viewer change needs no regeneration.
- [x] Check the Details panel in a browser in light and dark at 320px. Save
      the screenshots under `.context/comparison-evidence-file-cards/`.
- [x] Run the targeted tests and the complete gate named in `AGENTS.md`.
- [x] Commit with Conventional Commits and push the branch.
- [x] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record follow-up
      items under `plans/follow-ups/` for the rest, re-review once, and
      report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.

Review summary: two rounds found nine findings. Findings 2, 3 and 4 are
fixed in `5f30008e5`, and findings 6, 7, 8 and 9 in `6cc57ed9a`. Findings 1
and 5 wait for a later branch, in
`plans/follow-ups/evidence-cards-keep-state-across-pages.md` and
`plans/follow-ups/hidden-labels-copy-clipping-rule.md`.

Gate: `.context/comparison-evidence-file-cards/gate-summary.md`. Screenshots:
`.context/comparison-evidence-file-cards/shots/report/`. Review:
`.context/reviews/calummoore/expandable-file-cards-in-comparison-ngb7/findings.md`.
