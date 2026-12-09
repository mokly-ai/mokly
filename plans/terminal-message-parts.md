# Terminal lines keep their fixed copy when they redact a secret

Status: Active. On branch `calummoore/mokly-connect-544-f-terminal-message-npqp`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says. It depends on [PR #750](https://github.com/mokly-ai/mokly/pull/750), the branch that it starts from.

The CLI hides each secret in each terminal line. Most lines pass their
whole text through `Redactor::safe`, so a short secret, such as the
one-letter code `e`, changes Mokly's own words, for example
`Th[redacted] host r[redacted]fus[redacted]d`. A later short secret also
changes the marker of an earlier one. No secret leaks, but the line is hard
to read. The follow-up item
`plans/follow-ups/short-secrets-garble-fixed-terminal-words.md` recorded the
problem and two options.

Cal answered on 2026-12-08 with option F: one message type with fixed parts
and input parts, for every terminal line of every command. Only input parts
are redacted. Fixed parts print unchanged. The rejected option E changed
only the lines of `connect` that exist today, by convention, and kept the
marker problem. Cal accepted that the output of `build`, `publish` and
`serve` changes where a short secret garbled fixed words.

Design calls, each made by the orchestrator of this branch on 2026-12-08:

- A number that Mokly formats is never input, whatever its source: a count,
  a size, a port, an HTTP status, a duration, a clock time. Reason: a
  number cannot carry the text of a secret, and a digit secret would
  otherwise garble ports and counts that print without redaction on
  `origin/main`.
- The redactor finds every occurrence of every secret in the joined text of
  a message in one pass over the original text, overlapping occurrences
  included. It replaces each occurrence that overlaps an input part, also
  one that starts in fixed text. Overlapping occurrences become one marker.
  Reason: no secret can print across the edge of an input part, and a
  marker is never scanned again. Rejected: the leftmost match of each
  secret only, because a match inside fixed text could then hide a later
  match that reaches into input.
- Control escaping applies to input parts only. Fixed parts print their
  intended line feeds and ANSI sequences unchanged.
- The terminal writers accept only `SafeText`. Only the redactor, fixed
  text and computed values make one, so no code can print an unredacted
  input part. Rejected: a convention that each caller picks a redacting or
  a fixed method, because each new call site could pick wrong.
- `Computed` is an explicit trait for Mokly's own values. Each
  implementation states why its text holds no input.
- The message of a source diagnostic or a library error reaches the CLI as
  one string, so it stays one input part. Reason: option F, as the item
  described it, covers the call sites of the CLI. The follow-up item
  `plans/follow-ups/library-diagnostics-reach-terminal-as-flat-text.md`
  asks Cal about structured parts from the producing crates.
- A fixed part is a `&'static str` compiled into the binary: Mokly's copy,
  and a constant such as `CLAUDE_VERSION` of the pinned agent runner,
  because no runtime text reaches it.
- Two `connect` lines keep input that holds Mokly's own text until their
  follow-up items land: the accept warning `Connect could not accept a
local serve request`, which the warning layer prints as one input part
  (`plans/follow-ups/connect-accept-warning-not-in-list.md`), and the
  bundled `serve` line, which adds Mokly's own version as input (finding
  201 of the review, which has its own follow-up item).
- The printed warning subject has one source in `mokly-catalogue`, and the
  CLI's own texts have one constant each. The CLI's copies of
  `mokly-static` sentences stay in the follow-up item about library
  messages.
- The help text counts as fixed copy, because the help contract fixes its
  bytes. A shipped escaped `\u000a` between graph diagnostics keeps its
  bytes.
- The review compares against `205ef13e7`, the plan-branch commit that this
  branch starts from, because PR #750 reviews its own diff.
- The first-pass review runs on Opus 5.5 at max effort, as the `models`
  skill names it. The task message first named Sonnet 5.5; the plan
  orchestrator withdrew that on 2026-12-08.

Contract owners:

- [Token exposure](../docs/protocol/mokly-upload.md#token-exposure).
- [Mokly Connect secrets](../docs/protocol/mokly-connect.md#secrets).
- [Terminal errors](../docs/protocol/mokly-terminal-errors.md#rich-errors).
- The [mokly-cli README](../crates/mokly-cli/README.md) and the
  [mokly-publish README](../crates/mokly-publish/README.md).

Replaced ways:

- Whole-line `Redactor::safe` and `Redactor::safe_lines` →
  `Redactor::redact` of a `Message`. Consumers: every terminal writer of
  `crates/mokly-cli`. Moved in Milestones 3, 4 and 5. Deleted in
  Milestone 6.
- `SecretMatcher::redact` → `SecretMatcher::occurrences`. Consumer: the
  CLI redactor. Moved and deleted in Milestone 2.
- `Terminal` and the `connect` `Output` trait with `&str` → `&SafeText`.
  Consumers: every writer. Moved in Milestones 4 and 5.
- `Style::error_lines` → `Style::error` with input-lines parts. Moved and
  deleted in Milestone 3.

The design for the implementors is in `.context/544/design.md`. The line
inventory is in `.context/544/inventory.md`.

## Milestone 1: Documentation and protocol

Depends on: none

State the split of fixed copy and input in the token exposure rule and the
pages that apply it.

- [x] Update the token exposure rule of `docs/protocol/mokly-upload.md`.
- [x] Update the secrets rules of `docs/protocol/mokly-connect.md` and the
      redaction sentence of `docs/protocol/mokly-terminal-errors.md`.
- [x] Record Cal's answer and its date in the item
      `plans/follow-ups/short-secrets-garble-fixed-terminal-words.md`.

## Milestone 2: Message type and one-pass redactor

Depends on: none

- [x] Add `SecretMatcher::occurrences` and move the tests of
      `SecretMatcher::redact` to it. Delete `SecretMatcher::redact`.
- [x] Add `Message`, `Computed`, `SafeText` and `Redactor::redact` in the
      `redaction` module tree, with the unit tests of the design.

## Milestone 3: Error and warning lines

Depends on: 2

- [x] Move `Style::failure`, `Style::error`, `Style::error_with_recovery`
      and `warning_line` to `Message` and `SafeText`, and merge
      `Style::error_lines` into `Style::error`.
- [x] Move every caller, in `build`, `publish`, `serve` and `connect`.
- [x] Add the one-letter secret tests of error and warning lines.

## Milestone 4: Connect lines

Depends on: 3

- [x] Move the `connect` `Output` trait, its status lines, its warnings and
      the relay of serve lines to `Message` and `SafeText`.
- [x] Add the one-letter secret tests of `connect` status lines.

## Milestone 5: Terminal boundary

Depends on: 4

- [x] Make `Terminal` accept only `SafeText`, and move every other writer
      of `build`, `publish`, `serve`, help, version and the helpers.
- [x] Add the one-letter secret tests of the status lines of `build`,
      `publish` and `serve`.

## Milestone 6: Old way and references

Depends on: 5

- [x] Delete `Redactor::safe` and `Redactor::safe_lines`.
- [x] Delete `mokly_compare::locations::plain_line`,
      `build_output::summary` and `changes_output::summary`, which the
      change left without a caller, and move the width truncation into
      `SafeText::bounded`.
- [x] Update the `mokly-cli`, `mokly-publish` and `mokly-compare` READMEs.
- [x] Delete the item `short-secrets-garble-fixed-terminal-words.md` and
      update each reference to it and each item whose facts changed.

## Milestone 7: Verification, commit, review, and pull request

Depends on: every other milestone

- [ ] Run the targeted tests and the repository check named in
      `AGENTS.md`.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      the changed output lines, and the follow-up items that the change
      adds.
