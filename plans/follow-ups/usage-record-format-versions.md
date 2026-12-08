# Released readers reject same-version usage records

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, review finding 86, with option E as its wider fix. Updated on 2026-11-30 from the re-check of finding 86 in review round 2.
- **Location:** `crates/mokly-model/src/usage_context.rs:106-119` and `:130-132`, `crates/mokly-model/src/usage_references.rs:100`, `docs/protocol/mokly-catalogue-serialization.md`, section "Versions", `docs/protocol/mokly-format-versions.md`, section "Version Inventory", `docs/protocol/mokly-component-usage-records.md`, section "Validation", and `crates/mkc-mokly-contract/src/index.rs:28-43`, the `CatalogueIndex::parse` function.
- **Reason:** On 2026-11-30 the user deferred the open Storybook items until after that branch merged. On 2026-12-03, the merge put the existing Storybook usage rules in index 11 and entry detail 5. That addresses the version change proposed in A for those rules. The proposal for a compatibility gate in E still needs a user decision.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Entry detail:** the versioned JSON record that carries the views and
    the usage evidence of one catalogue entry.
  - **Catalogue index:** the versioned JSON record that lists the entries of
    a catalogue. Readers and receivers check its version first.
  - **Contextual reader:** the check of an entry detail against its index,
    `detail_context::validate`. It checks the usage records against the
    component records of the index.
  - **Implicit slot:** each element that a screen supplies to a use of a
    story component. Its name comes from its prop and its key or position.
- **Background:**
  - Before this merge, `main` used catalogue index 10 and entry detail 4.
    Release v0.22.0 of 2026-11-27 reads index 9 and detail 4.
    The [format inventory](../../docs/protocol/mokly-format-versions.md#version-inventory)
    now gives index 11 and entry detail 5.
  - The section "Versions" of `docs/protocol/mokly-catalogue-serialization.md`
    says that optional fields are additive. A removal, a required addition, a
    changed meaning, a new union discriminant, or an incompatible path
    requires a new number.
  - The contextual reader of v0.22.0 rejects three things that the track I
    branch writes in detail 4:
    - A slot whose receiving component does not declare its name. The track I
      branch writes the implicit slots of story component uses. See
      `usage_references.rs:100`.
    - Props that fail the prop schema of the component. The track I branch
      skips the schema check for the instances of a stories entry. See
      `usage_context.rs:130-132`.
    - An id other than the path segment or a lowercase kebab-case id. The
      track I branch writes ids such as `Button-save` and `Button-2` for
      every component. See `usage_context.rs:106-119`.
  - No public record has a `fromStories` field. Track I added one during its
    review and removed it before the merge. Only the private catalogue model
    keeps the flag, at `crates/mokly-model/src/catalogue.rs:125-132`.
  - The public `story` field is the only sign of a stories entry. The readers
    use it to skip the schema check and to accept implicit slots, at
    `usage_references.rs:100` and `usage_context.rs:130-132`. The v0.22.0 reader
    ignores the `story` field.
  - On 2026-11-26 the user chose answer E to track I decision 2: every prop
    value of a story component use records without a failure. The section
    "Value Forms" of `docs/protocol/mokly-story-component-recorded-props.md`
    states it. Since that answer, the current readers parse JSON up to 256
    levels, at `crates/mokly-model/src/bounded_json.rs:5`. The v0.22.0 reader
    parses up to 128 levels, before it checks the version.
  - No production caller of the released contextual reader exists yet.
    Mokly Cloud will be one:
    [receiver-read-model-validation.md](./receiver-read-model-validation.md)
    plans a receiver check with `readers::detail_lenient`,
    `FamilyValidation::new` and `validate_family`, in its step 3, at
    `receiver-read-model-validation.md:221-231`.
  - The cloud receiver gates only the upload envelope and the index version,
    at `crates/mkc-mokly-contract/src/index.rs:28-43`.
- **Problem:**
  - Before the merge, the Storybook writer put implicit slots, story props
    without the schema check, and the new ids into detail 4. The v0.22.0
    reader rejected index 10 at the version check. Given a detail alone, it
    could pass its version check and then reject the usage data. A detail 5
    file fails the old format check when the reader can parse the JSON.
  - The re-check of 2026-11-30 built a stories catalogue from the current
    tree. Its detail held the ids `Badge-save` and `Badge-save-2`, the props
    `tone`, `children`, and `label: 7`, and two slots named `children-0`. The
    v0.22.0 rules reject each of them, and the current rules accept them.
  - A story use with a prop of 63 levels writes a detail of 197 levels, as in
    `tests/static_changes_story_usage.test.ts:78`. The v0.22.0 reader rejects
    it at its parse of 128 levels, before its version check. So a raise under
    A or D cannot give that reader a version error for such a detail. The
    v0.22.0 reader already failed in this way on its deepest props.
- **Impact if no action:** A reader that uses the released validation rules
  can reject new usage data after it passes the version check.
- **Root question:** How does a reader that knows only the v0.22.0 usage rules
  learn that the usage records of a catalogue follow newer rules?
- **Options:**
  - **A.** Advance the affected version, and update its readers, generated
    types, fixtures, and version documentation together. Effort: Medium.
  - **B.** Keep the current versions, and carry story-specific usage in a
    separate optional extension. The existing fields must then stay valid
    under the rules of the released reader. The ids and the story props also
    break those rules, so B is larger than its first text said. Effort:
    Large.
  - **C.** Keep the numbers, and change the Versions rule. Effort: Small.
  - **D.** Raise the numbers, and let new readers accept the old and the new
    numbers with one rule set. Effort: Medium.
  - **E.** Add an `xtask` check that reads the example output with the readers
    of the last release. This adds a gate. The example catalogue under
    `examples/basic` has no stories file and no uppercase segment, so E needs
    a stories fixture. Effort: Large.
- **Left out:**
  - Use one optional field as the sign, as the branch now does with `story`.
    The v0.22.0 reader ignores that field, and the incompatible data stays in
    the existing slots, props, and ids.
  - Gate the receiver on the Mokly version of the upload. It serves only the
    receiver. Every other reader still gates on the format numbers.
  - Add the names of implicit slots to the declared slots of the component.
    The names come from the content of each use, so no component record can
    list them all.
  - Add a list of required features to the records. The v0.22.0 reader
    ignores unknown fields, so it never reads the list.
- **Wider fix:** E. A check against the readers of the last release catches
  every such change before a release. It adds a gate, which the user
  reserves.
- **Previous examples:** Commit `f93afceaa` advanced the entry detail version
  when the shape of the detail changed.
- **Related:**
  - [renderer-story-uses-on-component-pages.md](./renderer-story-uses-on-component-pages.md)
    shares the fix, and its options B, C, and D wait for this answer. They
    place ranges outside `r-0`, which the v0.22.0 reader rejects. The raise
    of A here carries them.
  - [receiver-read-model-validation.md](./receiver-read-model-validation.md)
    is the planned caller of the contextual reader. Option A raises the index
    number that the cloud receiver gates.
  - [story-element-type-identity.md](./story-element-type-identity.md)
    shares the raise with its option C only. That option adds a sign to the
    usage record of a use whose supplied type has no name.
  - [story-recorded-props-value-kinds.md](./story-recorded-props-value-kinds.md):
    work that waits for this answer. Option C of that item adds kinds to the
    published value, which needs a new format number.
- **Recommendation:** Before the merge, A proposed to raise both numbers
  once and include any approved changes to renderer story uses. The merge
  raises both numbers for the existing usage rules. Use the format rules
  for any later change in the linked items.
- **Action:** The original version change in A is complete for the existing
  Storybook usage rules. E remains a proposal because it adds a gate.
