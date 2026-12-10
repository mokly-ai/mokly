# Remove the entry rationale

Status: Active. On branch `calummoore/feature-purpose-rcvb`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says.

Every catalogue entry has an optional `rationale` field. The Browse tab of
the right panel shows it in a section named for the entry's kind, such as
"Why this screen". In practice the text repeats the description or logs
decision numbers and dates, which a catalogue reader cannot use. On
2026-12-09 the user chose to remove the field from Mokly and to move the
useful reasons into the description. The alternatives were a writing rule
for the field, with or without an immediate rewrite of every entry. The
user chose removal because the section adds little that the description
cannot hold.

The change removes the field from the authoring inputs, the model, the
snapshots, Changes, the viewer, `@mokly/ui`, the docs, the example
catalogue, and the cloud mockups. The Conductive catalogue in
`Firna-AI/conductive` pins `@mokly/mokly` 0.26.0. A nested workspace moves
its entries in its own pull request.

Design calls:

- 2026-12-09, my call: an entry that still declares `rationale` keeps
  building. Mokly ignores the value and reports one `removed-field` build
  warning for the entry or the variant. This covers HTML front matter,
  HTML screen variants, JavaScript definitions, and JavaScript screen
  variants. Mokly does not check the value, so a non-string value warns
  too. A component variant never accepted the field, so it still fails
  there as an unknown field (my call, 2026-12-09). Reason:
  the input is recoverable, and the rules prefer a warning to a new
  rejection. `--strict` fails on the warning, as on every warning.
- 2026-12-09, my call: the change snapshot format keeps its version. A
  snapshot that an earlier Mokly wrote with `rationale` still reads, and
  Mokly ignores the field. A new snapshot omits it. Reason: the field was
  optional, so a reader of either version accepts a snapshot of the other.
- 2026-12-09, my call: the TypeScript authoring types drop `rationale`.
  A typed author then sees the removal in the editor, and the warning
  covers untyped modules and HTML.
- 2026-12-09, my call. The JavaScript sidecar sends a presence flag for each
  declaration of the removed field. Rust uses the same warning producer for
  both authoring forms and names the final entry or variant path.
- 2026-12-09, my call: a reason moves into the description only when it
  explains a choice that the screen does not show and the description
  does not already say. Dates, decision numbers, option letters, and
  "the user asked" are history and go.

Contract owners:

- [Authoring](../docs/protocol/mokly-authoring.md).
- [Build warnings](../docs/protocol/mokly-build-warnings.md).
- [Component inspector design](../docs/protocol/mokly-component-inspector-design.md).

Replaced ways:

- The `rationale` field → the description. Consumers: the HTML and
  JavaScript authoring inputs, the model, the change snapshots, Changes,
  the render and sidecar definitions, the generated types, `InspectRationale`
  and its viewer container, the design mockups, the example entries, the
  cloud mockups, the docs, and the Conductive entries. Moved in Milestones
  1 to 4. Deleted in Milestone 4.

## Milestone 1: Mockups

Tags: mockup

Depends on: none

The Browse tab mockups lose the rationale section. The example entries and
the cloud mockups move their useful reasons into their descriptions.

- [x] Remove the rationale section from the Browse tab design mockups
      under `examples/basic/specs/design` and its design-library notes.
- [x] Move the useful reasons of each example entry under
      `examples/basic` into its description, and delete each `rationale`.
- [x] Update the cloud mockup text under `docs/mockups` that names the
      rationale.
- [x] Run the mockup check named in `AGENTS.md`. Smoke-test the changed
      pages.
- [x] Update the design and the TODOs of this plan for each problem that
      the mockups show.

## Milestone 2: Documentation and protocol

Depends on: none

- [x] Remove the rationale from the protocol docs and state the
      `removed-field` warning in the authoring and build-warning docs.
- [x] Remove the rationale from the guides under `docs/guides`.
- [x] Update the live follow-up items under `plans/follow-ups` that name
      the rationale.

## Milestone 3: Browse tab

Tags: ui

Depends on: 1

- [x] Remove `InspectRationale`, its style, and its tests from
      `@mokly/ui`, and update the `packages/ui` README.
- [x] Stop the viewer's Browse head from rendering the rationale.

## Milestone 4: Authoring, model, and Changes

Depends on: 3

- [x] Remove `rationale` from the Rust model, catalogue, compare, render,
      and sidecar crates, and regenerate the TypeScript types.
- [x] Remove `rationale` from the JavaScript authoring types and the
      sidecar field lists.
- [x] Report the `removed-field` warning for a leftover `rationale` in
      each authoring path, with tests.
- [x] Test that a snapshot with `rationale` still reads.
- [x] Regenerate the contract fixtures with `cargo xtask mokly-fixtures`.

`.context/remove-entry-rationale/milestone-4/` holds the verification logs.

## Milestone 5: Verification, commit, review, and pull request

Depends on: every other milestone

- [x] Run the targeted tests and the complete gate named in `AGENTS.md`.
- [x] Commit with Conventional Commits and push the branch.
- [x] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [x] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request as the `finish-work` skill says. Its
      description into `main` starts with the `Needs an answer before
merge` section. It also gives the decisions and the design calls of
      this plan with their dates, a permalink to this plan, and the
      follow-up items that the change adds.

## Post-merge follow-up (non-blocking)

- [ ] Merge the Conductive pull request that moves its entries, then
      upgrade Conductive to the Mokly release without the field.
