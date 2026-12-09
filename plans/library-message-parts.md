# Library messages keep their fixed words

Status: Active. On branch `calummoore/mokly-connect-580-a-structured-7nau`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says. PR #750, PR #783 and PR #790 (544 F) are squash-merged into `main`, and this branch has merged `main`, so it depends on no open pull request.

The CLI builds each terminal line as a `Message` of fixed parts, computed
parts and input parts, and redacts only the input parts. The text of a
diagnostic or an error that another Mokly crate writes still reaches the CLI
as one `String` or one `Display` value, so the CLI adds it as one input part.
A short secret, such as the one-letter code `e`, then changes Mokly's own
words inside it: `prop "color" is not r[redacted]ad by th[redacted] body`.
No secret leaks. The follow-up item
`plans/follow-ups/library-diagnostics-reach-terminal-as-flat-text.md`
recorded the problem.

Cal answered that item on 2026-12-09 with option A: the producing crates
give their diagnostics and errors as structured parts, through a small shared
type in a lower crate. Each part is fixed text or an input value. The CLI maps
the parts to its fixed and input parts, and the token exposure rule then calls
only the values input. Rejected: option B, change nothing, because a short
secret keeps garbling each library message; option C, CLI copies of each
producer sentence, because each copy must follow each change of the producer
text and it covers no flat `String` message. Cal accepted that shipped output
changes where a short secret garbled Mokly's words, with item 544 option F
(2026-12-08) and this answer. Rule 185 of the agents-panel plan (Cal,
2026-12-08) applies: Cal answers a new gate, a rejection of shipped behaviour,
a change of a stored format on `origin/main`, a change of the shared skills, a
reversal of his decisions, and a change of shipped output beyond 544 F and
580 A. The orchestrator settles the other edge cases.

Design calls, each made by the orchestrator of this branch on 2026-12-09:

- The shared type is `MessageText` in `mokly_model::message_text`, with
  `MessagePart::Fixed(Fixed)` and `MessagePart::Input(String)`. Reason:
  Cal's answer names `mokly-model` as the example, and every producing crate
  of his list depends on it. Rejected: a new crate without dependencies,
  which would also serve `mokly-git`, `mokly-source-interface` and
  `mokly-platform`, because those crates are outside Cal's list; the
  follow-up item of the remaining texts keeps that option.
- The name is `MessageText`, not `Text`, because `Text` already names HTML
  node variants in `mokly-compare` and `mokly-catalogue`.
- `Fixed` and `fixed!` move from `mokly-cli` to `mokly_model::fixed`, and a
  fixed part of a `MessageText` is a `Fixed`. Reason: Cal chose item 582
  option B on 2026-12-09, so only a string literal becomes a fixed part of a
  terminal message, and item 580 option A names this move. The CLI imports
  `Fixed` and `fixed!` from `mokly_model::fixed` and has no re-export.
  Rejected: a computed newtype in the CLI for each library word, because a
  `&'static str` can hold leaked runtime text, which is the case that 582 B
  removes. Rejected: a re-export in the CLI, which the Milestone 2b TODO
  planned, because the `rust` skill forbids a re-export that keeps old call
  sites.
- A number that a producer inserts into its sentence is an input value, as
  Cal's two kinds of part say. Its bytes and its redaction stay as on
  `origin/main`. Literal digits inside a `fixed!` sentence, such as `1 GiB`,
  are fixed. The CLI's own numbers stay computed.
- `MessageText` has no `Display`. A caller joins it on purpose with
  `joined()`, or maps its parts. So `Message::input` cannot take it, and no
  consumer flattens the parts by accident.
- Two `MessageText` values are equal, and sort, by their joined text. Reason:
  warnings sort and deduplicate by their text (`normalize_warnings`, the
  Serve `seen` set), and one text can come from two producers or from the
  render store with other parts. Rejected: equality by parts, which would
  change the order of warnings and print a warning twice.
- `From<Fixed>` gives one fixed part. A helper that takes a message takes
  `impl Into<MessageText>`, so `fixed!("…")` fits, and a `String` or a
  `&str` does not compile.
- The CLI maps a fixed part to fixed copy and splits it at each line feed
  with `Message::line_feed`, and maps an input part with the layout that the
  whole text had on `origin/main`. So each line without a secret keeps its
  bytes. Rejected: a third part kind for line feeds, because Cal's answer
  names two kinds.
- Each error type that the CLI prints gets `text()`, whose joined text is its
  `Display` text. Its `Display` prints `text().joined()`, so each sentence and
  each crate tag has one copy. A crate tag is always its own fixed part, so
  the CLI's tag rules `without_prefixes` and `without_leading_tag` work on
  the parts.
- An error behind `Box{dyn Error}`, and the text of `mokly-git`,
  `mokly-source-interface` (also `SourceError::code`),
  `mokly-content-types` (the extension hint `stylesheet_extensions`),
  `mokly-platform`, `mokly-server`, the CLI's `BuildError` and the
  `MOKLY_DIAGNOSTIC=1` cause chain, stay one input part. Reason: they are
  outside Cal's list, in a crate without `mokly-model`, or behind an erased
  type. A follow-up item records them.
- The output format failure (`FormatError` of `mokly-model`, inside the
  internal error of `mokly-static`) and the words "PostCSS context worker"
  of `mokly-sidecar`, which `Error::Unavailable` carries in its `String`
  field, also stay one input part for now. Reason: review round 1 of
  2026-12-09 (findings 651 and 652) deferred their code fixes, because each
  is a Rare bug of Low severity. The follow-up item of the remaining texts
  records the fixes.
- A CLI sentence that differs from the producer's text, such as
  `Error::Reserved` without its path or "Source changed during delivery: ",
  is the CLI's own presentation and stays. A CLI copy that gives the same
  bytes as the producer's text goes.
- Milestone 3 keeps the stored warning record of the render store. A
  restored warning holds its message as one input part, as on `origin/main`.
  Reason: this needs no change of a stored format on `origin/main`, which
  Rule 185 gives to Cal. Whether the store keeps the parts is question 590.
- The library warnings that `connect` reads from tracing stay one input
  part, through `Reporter::library_warning`. Reason: a tracing event carries
  formatted text, not parts, and item 584 option C (2026-12-09) gave the
  warnings that `connect` writes itself their fixed words.

Design calls of the fix round of review round 1, each made on 2026-12-09:

- `fixed!` takes one or more string literals and joins them at compile
  time. A typed check rejects a number. Reason: finding 622, option E. A
  local macro of `mokly-html` then writes each code word once and builds
  `Code::as_fixed` and `Code::tag` from it, so each code word has one copy
  and each crate tag stays one fixed part. Rejected: a crate tag of three
  fixed parts, because it changes the CLI's tag rules; a test that compares
  two copies, because the two copies stay.
- Each Mokly crate gives each word that it picks from a closed set, such as
  a diagnostic code or the kind word of a warning subject, as a `Fixed`
  from its own `fixed!` call: `Code::as_fixed` of `mokly-catalogue` and of
  `mokly-html`, `DiagnosticCode::as_fixed`, `EntryKind::as_fixed`, and
  `WarningSubject::text`, which gives the kind word as fixed text and the
  path as input. The CLI adds a code with `Message::fixed` and a subject
  with `Message::text`, so the CLI's computed labels are gone. A computed
  newtype of the CLI is only for a value that no Mokly crate writes as a
  literal, such as the version that `env!` gives. Reason: finding 591,
  option F: one mechanism prints the labels of other crates, and the rule
  is in the module doc of `mokly_model::fixed` and the mokly-model README,
  where the next author reads it.
- "build cancelled" has one `Fixed` constant,
  `mokly_model::runtime_diagnostic::BUILD_CANCELLED`, and one builder,
  `RuntimeDiagnostic::build_cancelled`, which the graph checks, the sidecar
  and the CLI's cancelled work use. The identical `Error::Cancelled` arm of
  `static_errors::detail` is gone, because the producer's text gives the
  same bytes. Reason: finding 592, option D: five literals in four crates
  held the sentence, equal only by hand.
- A memory weight of a message reads `heap_bytes`, and `MessageText` has no
  `len` and no `is_empty`. Reason: finding 653, option D: with `len`, a
  weight that counted a `String` still compiled when its field became a
  `MessageText`, and it then counted the joined text, not the heap. A
  reader that needs the text length calls `joined().len()`.

## Open decisions

### 590. Restored warnings lose their fixed words

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Medium.
- **Source:** Implementation.
- **Category:** Product bug.
- **Location:** `crates/mokly-graph/src/document_store_metadata.rs:70-125`
  (`StoredWarning`, `encode`, `restore`, `warning_code`).
- **Terms:**
  - **Render store:** the disk cache of composed documents that Serve keeps
    in the repository cache. Only Serve reads and writes it
    (`docs/protocol/mokly-render-store.md`). `mokly-compare` writes its
    segment files (`render_segment_buffer.rs:112`) and reads them
    (`render_store_read.rs:81`).
  - **Composition warning:** a warning that the render of one document
    writes. Only these reach a stored document. There are 8 codes:
    `html-foster-parented`, `html-ignore-attribute`, `instance-numbered`,
    `link-control-ancestor`, `link-control-descendant`,
    `marker-in-raw-text`, `props-unsafe-integer` and `story-render-failed`.
    `warning_code` lists 14 codes; the other 6 are catalogue warnings, which
    Serve prepares again in each process.
- **Background:**
  - The render store keeps each warning of a stored document as
    `StoredWarning { code, subject, message }`, in the JSON metadata of an
    `MKDOC001` record inside an `MKSEG001` segment. `message` is the flat
    text.
  - The store key covers the native build: the version, the platform, the
    build nonce, and on Linux the bytes of the executable. So a binary reads
    only records that its own build wrote. A segment of another version is
    foreign and is removed.
  - This branch builds each warning as a `MessageText` of fixed parts
    (each a `Fixed` that `fixed!` builds from a literal of Mokly's source)
    and input parts. A string read from disk cannot become a `Fixed`, so the
    restore cannot give back fixed parts from the stored text alone.
  - Milestone 3 keeps the record. A restored warning then holds its message
    as one input part, as on `origin/main`. Cal's message of 2026-12-09 asks
    to keep every stored format unless a field only carried the flat text;
    `message` only carried the flat text, so it may change. Rule 185 still
    gives Cal a change of a stored format on `origin/main`.
- **Problem:** After a Serve restart, or when Serve reads an evicted document
  back from the store, a short secret such as `e` garbles the words of a
  restored warning: `mark[redacted]r in raw t[redacted]xt <script> is
ignor[redacted]d`. A fresh render of the same document prints
  `marker in raw text <script> is ignored`. Views of one entry merge equal
  warnings, so when some views come from the store, the render order decides
  which copy prints.
- **Impact if no action:** A user with a short or placeholder token or code
  sees clean warnings from a fresh render and garbled ones from the store.
- **Root question:** How does a warning that Serve restores from the render
  store keep Mokly's fixed words, as a fresh render does?
- **Options:**
  - **A.** Keep the record. A restored warning holds its message as one
    input part. Cost: the garbling of the Problem stays, and the status line
    of `docs/protocol/mokly-upload.md` keeps it. Effort: Small, built in
    Milestone 3.
  - **B.** Store the parts, for example the byte ranges of the fixed parts
    beside the flat text. On restore, a stored fixed part becomes fixed
    text again only when it equals a word of a table of the fixed words of
    the composition warnings; any other part restores as input. Cost: the
    table is a second copy of the words; a producer change that the table
    misses quietly falls back to input. Effort: Medium.
  - **C.** Store each composition warning as its code and its input values.
    Each code gets one builder that the producer also calls, and the restore
    calls it with the stored values. Cost: the record needs the typed values
    that choose fixed words, such as the hint of `instance-numbered`, and the
    `Warning` holds no such values. Effort: Medium.
  - **D.** Make the warning typed: `Warning` holds a `WarningKind` enum with
    one variant for each code, its values as typed fields, and its words from
    closed sets. One function builds the `MessageText` of each variant, and
    the store serializes the variant, so `warning_code` and the mapping for
    each code go away. This also applies option C of
    `plans/follow-ups/warning-codes-need-store-entries.md`. Cost: it replaces
    the warning work of Milestone 3, about 25 producers in four crates, each
    reader of `code`, and each test that builds a warning; it changes the
    stored record. Effort: Large.
  - **E.** Keep the record, and rebuild the parts on restore. Each of the 8
    composition codes gets one sentence template for each form: fixed
    pieces, each a `Fixed`, and value slots. The producer fills the template.
    The restore matches the stored text against the templates of its code
    and gives back each piece as a fixed part; a text that fits no template
    restores as one input part. A wrong match can only mark Mokly's own
    template words as fixed, so it cannot hide a value from the redactor.
    Cost: a small matcher and about 15 templates. The stored format does not
    change. Effort: Medium.
  - **F.** B with one copy of the words. The producers of the 8 composition
    codes take each fixed word from one list of constants for each code. The
    record stores each part with its kind, and the restore turns each stored
    fixed word back into the `Fixed` from that list; a word that is
    not on the list restores as input. Cost: the producers must use the
    lists, and a literal outside a list loses its fixed kind on restore with
    no warning. The record changes, so the render store entry gets a new
    format number; no migration is needed, because a binary reads only its
    own records. Effort: Medium.
- **Left out:**
  - Restore a stored fixed part as fixed text without a check: it needs a
    fixed part that holds text from disk, which Cal's two kinds of part and
    the design call of item 544 F exclude. E and F give the same output
    without it.
  - Leak each restored word into a `&'static str`: the design forbids it,
    a leaked string cannot become a `Fixed`, which only `fixed!` builds from
    literals, and E and F get each `Fixed` from Mokly's literals.
  - Render each stored document that has a warning again: it breaks the
    reuse rule of the store, and `instance-numbered` fires on most screens
    that render a component twice.
  - Compute the warnings again from the restored tree: `html-foster-parented`
    needs data from the HTML parse and `story-render-failed` needs the
    sidecar's reason, and the store keeps neither.
  - A registry of every fixed literal, built by a macro at link time: for the
    only stored message, D gives the same result with no new dependency and
    no new build error.
- **Shared assumptions:**
  - A fixed part is a `Fixed`, a string literal compiled into the binary
    that only `fixed!` builds: the design call of item 544 F (the
    orchestrator, 2026-12-08), which Cal's two kinds of part support, and
    Cal's answer to item 582 with option B (2026-12-09). It holds. No option
    drops it.
  - The record keeps its `MKDOC001` envelope: the code. It limits nothing.
- **Wider fix:** D. The typed kind is then the only source of each warning's
  text, so no producer can bypass its sentence, and the store needs no list
  of codes, builders or words.
- **Previous examples:** None found.
- **Related:** `plans/follow-ups/warning-codes-need-store-entries.md` owns
  the same `warning_code` list. Its option C, one shared warning-code type,
  is a part of D here.
- **Recommendation:** F. It keeps one copy of each word with a plain lookup,
  and the record change needs no migration. The first recommendation was A;
  the options check of 2026-12-09 changed it, because A is "change nothing"
  for restored warnings, which Cal rejected for the same garbling in item 580. E is the choice when the stored format must stay. D best protects the
  codebase.
- **Action:** ask the user, because F and D change a stored format on
  `origin/main`, which Rule 185 gives to Cal, and E keeps it at the cost of a
  matcher, so no option is clearly best.

Contract owners:

- [Token exposure](../docs/protocol/mokly-upload.md#token-exposure).
- The [mokly-model README](../crates/mokly-model/README.md) and the
  [mokly-cli README](../crates/mokly-cli/README.md).

Replaced ways:

- `String` messages → `MessageText`: `Issue.message`, `Warning.message`,
  `RuntimeDiagnostic.message`, the props and schema `Diagnostic.message`,
  `CssError::Asset` and `CssError::Transform`, `HtmlError::Invalid`,
  `GraphError::Invalid` and `GraphError::ResourceUnavailable`, and
  `Pairing::diagnostics`. Consumers: each producer and each reader. Moved and
  deleted in Milestones 3 to 9.
- `Diagnostics::emit(&str)` → `emit(&MessageText)`. Consumers: the sidecar
  host, the four CLI sinks, the test sinks and mocks. Moved in Milestone 9.
- One input part of a library text in the CLI → `Message::text` and
  `Message::text_with`. Consumers: the CLI sites of the item. Moved in
  Milestones 3 to 9.
- CLI copies of producer sentences that give the same bytes → the producer's
  `text()`: `css` in `render_errors.rs`, `FragmentUnavailable`,
  `ConfigMissing`, and the identical sentences of `static_errors::detail`.
  Deleted in Milestones 6 to 8.
- The CLI's computed labels `CatalogueCode`, `HtmlCode`, `ModelCode` and
  `SubjectKind` of `crates/mokly-cli/src/computed_labels.rs`, and
  `WarningSubject::printed_kind` and `printed_path` → the `as_fixed()` of
  each crate's code and `WarningSubject::text`. The HTML `Code::as_str` and
  `Display` → `Code::as_fixed` and `Code::tag`. Consumers: the code and
  subject sites of `render_errors.rs`, `watch_diagnostics.rs` and
  `build_output.rs`. Deleted in the fix round of review round 1.
- `BUILD_CANCELLED` of `crates/mokly-cli/src/build.rs` and the producer
  literals of "build cancelled" in `mokly-static`, `mokly-graph` and
  `mokly-sidecar` → `mokly_model::runtime_diagnostic::BUILD_CANCELLED` and
  `RuntimeDiagnostic::build_cancelled`. The `Error::Cancelled` arm of
  `static_errors::detail` → the producer's text. Moved and deleted in the
  fix round of review round 1.

The design for the implementors is in `.context/library-message-parts/design.md`.
The inventories are in `.context/library-message-parts/inventory/`.

## Milestone 1: Documentation and protocol

Depends on: none

- [x] Update the section "Token Exposure" of `docs/protocol/mokly-upload.md`:
      only the values of a message that Mokly writes are input. Keep the page
      within 250 lines. Give it a status line that links Milestone 9.

## Milestone 2: Message text type and CLI mapping

Depends on: none

- [x] Add `MessageText` and `MessagePart` in `mokly_model::message_text`, with
      the unit tests of joined-text equality and order.
- [x] Add `Message::text` and `Message::text_with` in the CLI, with the
      redactor tests of a short secret, an input secret, and the line feeds of
      each layout.
- [x] Update the `mokly-model` README.

## Milestone 2b: Shared fixed type

Depends on: 2, and the merge of the 544 F branch head `a44f6c7ac` (item 582
option B).

- [x] Move `Fixed` and `fixed!` from `crates/mokly-cli/src/redaction/fixed.rs`
      to `mokly_model::fixed`, with its `compile_fail` doc test, and re-export
      both from the CLI so that its call sites stay.
- [x] Make the fixed part of `MessageText` a `Fixed`, replace
      `From<&'static str>` with `From<Fixed>`, and move the CLI mapping and
      the tests of Milestone 2.

## Milestone 3: Warnings

Depends on: 2b

- [x] Make `Warning.message` a `MessageText`, and build each warning of each
      producer from fixed words and input values.
- [x] Move the readers: the CLI warning line, `normalize_warnings`, the
      render store record (unchanged format), the memory weights, the
      identity hashes and the tracing field.
- [x] Add the short-secret test of a warning that a producer writes.

## Milestone 4: Catalogue issues

Depends on: 3

- [x] Make `Issue.message` a `MessageText`, and build each issue of each
      producer from fixed words and input values. Add `CatalogueError::text`.
- [x] Move the CLI readers: `issue_text`, the watched diagnostics, and the
      catalogue error lines of `build_output.rs`.
- [x] Add the short-secret test of a catalogue issue.

## Milestone 5: Runtime and props diagnostics

Depends on: 4

- [x] Make `RuntimeDiagnostic.message` and the props and schema
      `Diagnostic.message` a `MessageText`, and move each producer. Add
      `ModelError::text`.
- [x] Move the CLI readers in `render_errors.rs` and
      `changes_diagnostics.rs`.
- [x] Add the short-secret test of a runtime diagnostic.

## Milestone 6: Stylesheet and HTML errors

Depends on: 5

- [x] Add `CssError::text` and `HtmlError::text`, and make their message
      fields a `MessageText`. Move each producer.
- [x] Move `css` and `html` of `render_errors.rs`, and delete the CLI copies
      of the `CssError` and `FragmentUnavailable` texts.
- [x] Add the short-secret tests of a stylesheet error and an HTML error.

## Milestone 7: Graph errors

Depends on: 6

- [x] Add `GraphError::text`, and make its message fields a `MessageText`.
      Move each producer.
- [x] Move `presentation` and `collect` of `render_errors.rs`.
- [x] Add the short-secret test of a graph error.

## Milestone 8: Static output and comparison errors

Depends on: 7

- [x] Add `text` to the error types of `mokly-static` and `mokly-compare`,
      and make `Pairing::diagnostics` a list of `MessageText`.
- [x] Move `static_errors.rs`, `changes_diagnostics.rs` and
      `changes_output.rs`, and delete the identical copies of
      `static_errors::detail`.
- [x] Add the short-secret tests of a static error and a comparison message.

## Milestone 9: Sidecar host sentences and errors

Depends on: 8. It needs only Milestone 5, but it completes the behaviour of
the status line, and the machine builds one milestone at a time.

- [x] Make `Diagnostics::emit` take a `MessageText`, give the host sentences
      as fixed words, and add `text` to the sidecar error type, with one copy
      of each sentence for its runtime diagnostic.
- [x] Move the CLI sinks and `serve_gate.rs`.
- [x] Add the short-secret tests of a host sentence and a sidecar error.
- [x] Narrow the status line of `docs/protocol/mokly-upload.md` to the texts
      that still print as input, and link the follow-up items that own them.

## Milestone 10: Follow-up items and READMEs

Depends on: 9

- [x] Delete the item `library-diagnostics-reach-terminal-as-flat-text.md`,
      and update each item that links it or that this change makes wrong:
      `list-diagnostic-authored-line-feeds.md`,
      `serve-diagnostic-location-lines.md`, `css-root-route-diagnostic.md`,
      `build-failure-detail-doc-claims-second-redaction.md`,
      `viewer-hint-has-three-copies.md`,
      `connect-bundled-serve-line-redacts-own-version.md` and
      `base-read-cause-unknown.md`.
- [x] Add the follow-up item of the texts that stay one input part. Add the
      item of question 590 while it waits for Cal.
- [x] Run the fresh check of the new and rewritten items.
- [x] Update the READMEs of the changed crates.

## Milestone 11: Verification, commit, review, and pull request

Depends on: every other milestone

- [x] Merge the newest head of the branch
      `calummoore/mokly-connect-544-f-terminal-message-npqp` (its final head
      `2b749f412`, the tree of the squash commit `3a7df65c5` on `main`).
- [x] Merge `origin/main` after PR #786 landed (merge `d24412877`).
- [ ] Merge `origin/main` again before the pull request when it moved.
- [ ] Run the targeted tests and `cargo xtask check --suite repository`.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Review the diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record follow-up
      items under `plans/follow-ups/` for the rest, re-review once only after
      a fix of a High finding, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request into `main`. Its description says that it
      depends on no open pull request. It starts with the section
      "Needs an answer before merge". It lists each changed line of
      shipped output with an example, and gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.
- [x] After #790 lands, merge `main` (merge `fbaf5ed4d`).
- [ ] Confirm CI of the pull request.
