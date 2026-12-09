# Slot names that the core rejects stop builds

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 254, its option E, which the fix round split off, with the new problem of its check. Narrowed on 2026-12-01 by Milestone 38 review round 2 of the same plan: finding 556, its option B, limits the title, the test case of option E, and **Done when** to the characters that the core's attribute parse rejects.
- **Location:** `packages/mokly/src/authoring/supplied-slots.ts:64-72`, the `markerName` function, and `:86-89`, where `slotRegion` writes the slot marker. `packages/mokly/src/sidecar/story-use-content.ts:44-49`, in the `elementSlot` function, which builds the slot name. `packages/mokly/src/sidecar/markup-records.ts:33-39`, where `add` matches the marker and calls `markerAttributes` at `packages/mokly/src/sidecar/marker-attributes.ts:25-27`. `packages/mokly/src/sidecar/marker-ids.ts:4-57`, the `uniqueMarkerIds` function. `crates/mokly-html/src/marker_syntax.rs:15-67`, the `parse` and `attributes_of` functions. `crates/mokly-catalogue/src/html_tokens.rs:58`, in the `parse_attributes` function. `crates/mokly-html/src/marker_auth.rs:32-39`, the slot check. `crates/mokly-html/src/marker_regions.rs:45-53`. `crates/mokly-html/src/serialize.rs:233-245`, the published slot marker, the slot arm of `marker`. `docs/protocol/mokly-sidecar-render-records.md:131-134` ([Slot Drafts And Inputs](../../docs/protocol/mokly-sidecar-render-records.md#slot-drafts-and-inputs): "Each slot placement has its own region ..."), the marker form, and `docs/protocol/mokly-comparison.md:15-18` and `:31`, the marker table.
- **Reason:** The recommended option E changes the documented form of the sidecar's slot marker, which no recorded user decision covers, and on 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Slot marker:** the HTML comment that the sidecar writes around each
    placement of a slot, such as
    `<!--mokly-slot:start id="r-4" instance="r-3" name="children"-->`.
  - **Marker token:** the private random text that the sidecar puts in each
    marker of a render. The session maps each token to its marker comment,
    in `RenderSession.markers` of `packages/mokly/src/authoring/runtime.ts`.
  - **Slot record:** the JSON record of a slot that the sidecar sends with
    the fragment. It holds the slot's key, its name, and its owner.
  - **html5gum:** the HTML tokenizer that the Rust core uses, version 0.8.4.
- **Background:**
  - The slot name is the prop name, a hyphen, and the element's `key`, or
    its position for an element without a key, under the section "Content"
    of `docs/protocol/mokly-story-component-uses.md`. So a React key becomes
    part of a slot name.
  - `elementSlot` makes the name well formed and replaces NUL, at
    `story-use-content.ts:44-49`. `markerName` then escapes `&`, `"`, `<`,
    `>`, the carriage return as `&#13;`, and the line feed as `&#10;`, at
    `supplied-slots.ts:64-72`.
  - Three places read the marker text. The sidecar turns each authenticated
    marker into a record, at `markup-records.ts:33-76`. It uses the strict
    attribute reader in `marker-attributes.ts:25-27`, with parse5 for
    numeric entities and characters outside printable ASCII. `uniqueMarkerIds`
    reads the id of each marker with a regular expression, at
    `marker-ids.ts:4-57`. The core parses the attributes with html5gum,
    through `marker_syntax.rs:64-67` and `html_tokens.rs`.
  - The core takes the name of each slot region from the slot record, at
    `marker_regions.rs:45-53`. The name in the comment only feeds an
    equality check with the record, at `marker_auth.rs:35`.
  - The core writes the published slot marker of the composed document from
    the slot record, at `serialize.rs:233-245`.
  - On 2026-12-01 the branch applied option A below, in the commit
    `fix(sidecar): read Unicode slot name separators`. The sidecar's marker
    parser now reads U+2028 and U+2029 in a slot name.
- **Problem:**
  - html5gum reports `&#13;`, the escaped carriage return, as a
    `control-character-reference` error, at
    `html5gum-0.8.4/src/machine.rs:2089-2092`. It reports each raw control
    character other than tab, line feed, and form feed, and each Unicode
    noncharacter, as an input-stream error, at `src/char_validator.rs:95`
    and `:104`. These raw control characters are U+0001 to U+0008, U+000B,
    U+000E to U+001F, DEL, and the C1 controls from U+0080 to U+009F.
  - The core's attribute parse accepts a raw tab, a raw form feed, and the
    escaped line feed `&#10;`. NUL never reaches it, because `elementSlot`
    replaces NUL with U+FFFD.
  - `parse_attributes` returns no attributes on any tokenizer error, at
    `html_tokens.rs:58`. So a slot name with a carriage return, one of the
    other rejected control characters, or a noncharacter passes the sidecar,
    but it stops the build in the core with
    `malformed fragment marker attributes`.
  - A realistic source is a key from `text.split("\n")` on text with Windows
    line endings.
  - The core side comes from a read of the code and of html5gum 0.8.4.
    Nobody ran it. An in-memory probe of 2026-12-01 showed that the
    sidecar's own marker parser accepts each of these characters.
- **Impact if no action:** A valid React key can stop the catalogue build.
- **Root question:** How does each marker reader get the exact slot name for
  any text in a key, a prop name, or a field name?
- **Options:**
  - **A.** Let the sidecar's marker parser read line separators. Add a
    regression that checks the slot name and its placement. Cost: the
    core's parse still fails on a carriage return. The branch applied A on
    2026-12-01. Effort: Small.
  - **B.** Escape every JavaScript line separator in the marker name. This
    keeps the dependence of the parser on the encoder. Effort: Small.
  - **C.** Keep a typed payload of each marker, its kind, id, and fields,
    with its marker token in the session. Write the comment from that
    payload, and remove the sidecar's parse of its own comment in
    `markup-records.ts`, `marker-attributes.ts`, and `marker-ids.ts`.
    This changes the shared marker path of links, ignores, and output
    boundaries. Effort: Medium.
  - **D.** Do A, and let the core's attribute parse accept single-character
    errors such as `ControlCharacterReference`. It is fragile, because the
    errors reach the core only as debug text, and it weakens a strict check.
    Effort: Small.
  - **E.** Write no free text in the sidecar's slot marker:
    - Keep only `id` and `instance` in the marker.
    - The core takes the name from the authenticated slot record, and it
      drops the name check at `marker_auth.rs:35`. It also drops `name` from
      the allowed attributes of a slot marker, at `marker_syntax.rs:36`. The
      core needs no rule for an old marker form, because the sidecar version
      must equal the CLI version, and the render store keeps no fragments.
    - The published marker keeps its name.
    - Update the marker form at `mokly-sidecar-render-records.md:131-134`
      ([Slot Drafts And Inputs](../../docs/protocol/mokly-sidecar-render-records.md#slot-drafts-and-inputs):
      "Each slot placement has its own region ...").
      Update the marker table of `docs/protocol/mokly-comparison.md`, whose
      text at lines 13-16 says that a sidecar fragment carries these markers,
      and whose slot row at line 29 holds `name="children"`. Update each
      other place that holds the sidecar's marker with its `name`:
      `crates/mokly-sidecar/tests/snapshots/smoke_tests__smoke_1.snap`, the
      check at `tests/sidecar_methods.test.ts:90`, and the test input at
      `crates/mokly-html/src/_tests_/fragment_tests.rs:195`. The fragment
      snapshots of `mokly-html` hold the published marker, which stays.
    - Add a case to `tests/static_story_component_content.test.ts` with
      U+2028, a carriage return, one raw control character that the core's
      attribute parse rejects, such as U+000B, and a Unicode noncharacter.
      A tab, a line feed, or a form feed does not count, because the core's
      attribute parse accepts each of them today.
    - It changes a documented marker form.
    - Effort: Medium.
  - **F.** Encode the name with one reversible printable-ASCII encoding, such
    as percent-encoding, in the sidecar's marker, and decode it in the core.
    Cost: one more encoding that two languages must keep equal, and it
    changes the documented marker form too. Effort: Medium.
- **Left out:**
  - Remove the characters from the slot name. It changes slot identity, and
    it can join two distinct keys into one name.
  - Change the name rule in `elementSlot`. It changes slot identity in the
    same way.
  - Change the published marker. The failure is not there, because the core
    writes that marker from the slot record.
- **Wider fix:** E. No parser then reads the slot name from marker text, so
  no character of a key can break a marker. C keeps the core's strict parse
  of the same text.
- **Previous examples:**
  [encoded-marker-tokens.md](./encoded-marker-tokens.md): another marker
  problem that comes from a comparison of raw marker text with decoded
  content.
- **Related:**
  - [encoded-marker-tokens.md](./encoded-marker-tokens.md): the same marker
    path of the sidecar. Its fix and C here both change how the sidecar finds
    its markers in raw text. Neither waits for the other.
  - [sidecar-transport-rejects-lone-surrogates.md](./sidecar-transport-rejects-lone-surrogates.md):
    a weak link, the same class. One character in an authored string stops
    the whole build there too.
  - [story-content-identity-keys.md](./story-content-identity-keys.md): a
    weak link. Its options E and G change the slot name rule for a repeated
    element, where G is its option D together with E. This item decides how
    the marker carries the name.
  - [story-class-initialization-slots.md](./story-class-initialization-slots.md):
    the same code. Its fix changes how a class phase places the slots that
    `slotRegion` marks, and E here changes the marker that `slotRegion`
    writes. Neither waits for the other.
  - [story-slot-placements-with-different-inputs.md](./story-slot-placements-with-different-inputs.md):
    a weak link, the same function. It changes the set of used ids that
    `slotRegion` creates for each placement, at `supplied-slots.ts:84`.
- **Recommendation:** E, changed from the review's split of A and C by its
  check. A and C keep the core's strict parse of the same text, and a
  carriage return already fails there.
- **Action:** ask the user, because E changes the documented form of the
  sidecar's slot marker in `docs/protocol/mokly-sidecar-render-records.md`
  and `docs/protocol/mokly-comparison.md`, and no recorded user decision
  covers that change.
- **Done when:** A slot name with a character that the core's attribute
  parse rejects today renders and keeps its placement: a carriage return, a
  raw control character such as U+000B, and a Unicode noncharacter. A test
  shows each of the three, with U+000B or another raw control character
  that the parse rejects. A test with a tab, a line feed, or a form feed
  does not show it, because the core's attribute parse accepts them today.
  The status line of `docs/protocol/mokly-story-component-uses.md` then no
  longer names this case.
