# Control characters in slot names stop the build

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 254, its option E, which the fix round split off, with the new problem of its check.
- **Location:** `packages/mokly/src/authoring/supplied-slots.ts:64-72`, the `markerName` function, and `:86-89`, where `slotRegion` writes the slot marker. `packages/mokly/src/sidecar/story-use-content.ts:44-49`, in the `elementSlot` function, which builds the slot name. `packages/mokly/src/sidecar/markup-records.ts:33-80`, the `add` method, which parses the sidecar's own marker at lines 34-44. `packages/mokly/src/sidecar/marker-ids.ts:4-57`, the `uniqueMarkerIds` function. `crates/mokly-html/src/marker_syntax.rs:15-67`, the `parse` and `attributes_of` functions. `crates/mokly-catalogue/src/html_tokens.rs:58`, in the `parse_attributes` function. `crates/mokly-html/src/marker_auth.rs:32-39`, the slot check. `crates/mokly-html/src/marker_regions.rs:45-53`. `crates/mokly-html/src/serialize.rs:217-228`, the published slot marker. `docs/protocol/mokly-sidecar-render-records.md:130-133`, the marker form.
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. The recommended option E changes the documented form of the sidecar's slot marker, and no recorded user decision covers that change.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Implicit slot:** each element that a screen supplies to a story
    component use in a prop value. Its slot region keeps the element in the
    screen's comparison.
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
    marker into a record, at `markup-records.ts:34-44`. `uniqueMarkerIds`
    reads the id of each marker with a regular expression, at
    `marker-ids.ts:4-57`. The core parses the attributes with html5gum,
    through `marker_syntax.rs:64-67` and `html_tokens.rs`.
  - The core takes the name of each slot region from the slot record, at
    `marker_regions.rs:45-53`. The name in the comment only feeds an
    equality check with the record, at `marker_auth.rs:35`.
  - The core writes the published slot marker of the composed document from
    the slot record, at `serialize.rs:217-228`.
  - On 2026-12-01 the branch applied option A below, in the commit
    `fix(sidecar): read Unicode slot name separators`. The sidecar's marker
    parser now reads U+2028 and U+2029 in a slot name.
- **Problem:**
  - html5gum reports `&#13;` as a `control-character-reference` error, at
    `html5gum-0.8.4/src/machine.rs:2089-2092`. It reports each raw control
    character other than tab, line feed, and form feed, and each Unicode
    noncharacter, as an input-stream error, at `src/char_validator.rs:95`
    and `:104`.
  - `parse_attributes` returns no attributes on any tokenizer error, at
    `html_tokens.rs:58`. So a slot name with a carriage return, another such
    control character, or a noncharacter passes the sidecar, but it stops the
    build in the core with `malformed fragment marker attributes`.
  - A realistic source is a key from `text.split("\n")` on text with Windows
    line endings.
  - This comes from a read of the code of both sides and of html5gum 0.8.4.
    Nobody ran it.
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
    `markup-records.ts` and `marker-ids.ts`. This changes the shared marker
    path of links, ignores, and output boundaries. Effort: Medium.
  - **D.** Do A, and let the core's attribute parse accept single-character
    errors such as `ControlCharacterReference`. It is fragile, because the
    errors reach the core only as debug text, and it weakens a strict check.
    Effort: Small.
  - **E.** Write no free text in the sidecar's slot marker:
    - Keep only `id` and `instance` in the marker.
    - The core takes the name from the authenticated slot record, and it
      drops the name check at `marker_auth.rs:35`. The core needs no rule for
      an old marker form, because the sidecar version must equal the CLI
      version, and the render store keeps no fragments.
    - The published marker keeps its name.
    - Update the marker form at `mokly-sidecar-render-records.md:130-133`,
      and each place that holds the sidecar's marker with its `name`:
      `crates/mokly-sidecar/tests/snapshots/smoke_tests__smoke_1.snap`, the
      check at `tests/sidecar_methods.test.ts:90`, and the test input at
      `crates/mokly-html/src/_tests_/fragment_tests.rs:195`. The fragment
      snapshots of `mokly-html` hold the published marker, which stays.
    - Add a case with U+2028, a carriage return, another control character,
      and a Unicode noncharacter to
      `tests/static_story_component_content.test.ts`.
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
    weak link. Its option E changes the slot name rule for a repeated
    element, and this item decides how the marker carries the name.
- **Recommendation:** E, changed from the review's split of A and C by its
  check. A and C keep the core's strict parse of the same text, and a
  carriage return already fails there.
- **Action:** ask the user, because E changes the documented form of the
  sidecar's slot marker in `docs/protocol/mokly-sidecar-render-records.md`,
  and no recorded user decision covers that change.
- **Done when:** A slot name with a carriage return, another control
  character, or a Unicode noncharacter renders and keeps its placement, and
  a test shows it. The status line of
  `docs/protocol/mokly-story-component-uses.md` then no longer names this
  case.
