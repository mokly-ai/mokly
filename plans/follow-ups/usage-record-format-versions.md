# Released readers reject same-version usage records

- **Severity:** Medium. **Effort:** Large. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, review finding 86, with option E as its wider fix. Updated on 2026-11-30 from the re-check of finding 86 in review round 2.
- **Location:** `crates/mokly-model/src/usage_context.rs:106-119` and `:130-132`, `crates/mokly-model/src/usage_references.rs:100`, `docs/protocol/mokly-catalogue-serialization.md`, section "Versions", `docs/protocol/mokly-format-versions.md`, section "Version Inventory", `docs/protocol/mokly-component-usage-records.md`, section "Validation", and `crates/mkc-mokly-contract/src/index.rs:31-46`, the `CatalogueIndex::parse` function.
- **Reason:** On 2026-12-03 the primary branch `calummoore/json-optimisation-plan-4bg8` raised the versions for the existing Storybook usage rules, so only a check for the next such change remains.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Entry detail:** the versioned JSON file that carries the views and
    the usage evidence of one entry family, or of one removed entry, since
    entry detail 5.
  - **Catalogue index:** the versioned JSON record that lists the entries of
    a catalogue. Readers and receivers check its version first.
  - **Contextual reader:** the check of an entry detail against its index,
    `detail_context::validate`. It checks the usage records against the
    component records of the index.
  - **Implicit slot:** each element that a screen supplies to a use of a
    story component. Its name comes from its prop and its key or position.
  - **Release window:** the changes between two Mokly releases. Before
    1.0.0, a format takes at most one new number in one window, as
    `docs/protocol/mokly-format-versions.md:30-34` says.
- **Background:**
  - On 2026-11-30 the user deferred the open Storybook items until after
    the Storybook branch merged. It merged into `main` on 2026-12-03 as
    `e7631becf` (#664), with index 10 and entry detail 4. The same day, the
    merge `961edac69` of `main` into the primary branch
    `calummoore/json-optimisation-plan-4bg8` put the existing Storybook
    usage rules under index 11 and entry detail 5. They reach `main` when
    that branch merges.
  - `main` at `0a83e6a0a` uses catalogue index 10 and entry detail 4, at
    `crates/mokly-model/src/versions.rs:4` and `:8`. The Storybook merge
    #664 kept those numbers. Release v0.22.0 of 2026-11-27 reads index 9 and
    detail 4.
  - Release v0.26.0 of 2026-12-06 contains #664, so it writes the Storybook
    usage rules under detail 4. Release v0.25.1 and earlier do not contain
    #664, and their readers reject those rules.
  - On the primary branch `calummoore/json-optimisation-plan-4bg8`, the
    [format inventory](../../docs/protocol/mokly-format-versions.md#version-inventory)
    gives index 11 and entry detail 5.
  - The section "Versions" of `docs/protocol/mokly-catalogue-serialization.md`
    says that optional fields are additive. A removal, a required addition, a
    changed meaning, a new union discriminant, or an incompatible path
    requires a new number.
  - The story component usage branch of the **Added** line merged into the
    Storybook branch `calummoore/mokly-storybook-integration`, so its rules
    reached `main` with #664. The contextual reader of v0.22.0 rejects three
    things that the story component usage branch writes in detail 4:
    - A slot whose receiving component does not declare its name. The branch
      writes the implicit slots of story component uses. See
      `usage_references.rs:100`.
    - Props that fail the prop schema of the component. The branch skips the
      schema check for the instances of a stories entry. See
      `usage_context.rs:130-132`.
    - An id other than the path segment or a lowercase kebab-case id. The
      branch writes ids such as `Button-save` and `Button-2` for every
      component. See `usage_context.rs:106-119`.
  - No public record has a `fromStories` field. The story component usage
    branch added one during its review and removed it before the merge. Only the private catalogue model
    keeps the flag, at `crates/mokly-model/src/catalogue.rs:125-132`.
  - The public `story` field is the only sign of a stories entry. The readers
    use it to skip the schema check and to accept implicit slots, at
    `usage_references.rs:100` and `usage_context.rs:130-132`. The lenient
    readers of v0.22.0 ignore the `story` field. Its strict readers reject
    an unknown field with `UnknownField`, at
    `v0.22.0:crates/mokly-model/src/readers.rs:156-159`.
  - On 2026-11-26 the user chose that every prop value of a story component
    use records without a failure. The section
    "Value Forms" of `docs/protocol/mokly-story-component-recorded-props.md`
    states it. Since that answer, the current readers parse JSON up to 256
    levels, at `crates/mokly-model/src/bounded_json.rs:5`. The v0.22.0 reader
    parses up to 128 levels, before it checks the version.
  - No production caller of the released contextual reader exists yet.
    Mokly Cloud will be one:
    [receiver-read-model-validation.md](./receiver-read-model-validation.md)
    plans a receiver check with `readers::detail_lenient`,
    `FamilyValidation::new` and `validate_family`, in its step 3, at
    `receiver-read-model-validation.md:232-242`.
  - The cloud receiver gates the upload envelope version, at
    `crates/mkc-mokly-contract/src/manifest.rs:14` and `:69`, the ownership
    marker version, at `crates/mkc-mokly-contract/src/inventory.rs:16` and
    `:64`, and the index version, in `CatalogueIndex::parse` at
    `crates/mkc-mokly-contract/src/index.rs:31-46`. It gates no usage rule.
- **Problem:**
  - Since #664, `main` at `0a83e6a0a` and release v0.26.0 write the
    Storybook usage rules under index 10 and detail 4. Releases v0.25.0 and
    v0.25.1 read index 10 and detail 4, so they pass both version gates and
    then can reject that data. v0.25.1 checks the schema of every recorded
    instance, at `crates/mokly-model/src/usage_context.rs:75` of that tag.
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
    types, fixtures, and version documentation together. Released readers
    then refuse the new catalogues at the version check. Cost: each later
    change of a usage rule needs the same raise in its release window, and a
    detail deeper than 128 levels still fails the v0.22.0 parse before its
    version check, as **Problem** says. On 2026-12-03 the branch
    `calummoore/json-optimisation-plan-4bg8` applied A for the existing
    Storybook usage rules, with index 11 and entry detail 5. Effort: Medium.
  - **B.** Keep the current versions, and carry story-specific usage in a
    separate optional extension. The existing fields must then stay valid
    under the rules of the released reader. The ids and the story props also
    break those rules, so B is larger than its first text said. Effort:
    Large.
  - **C.** Keep the numbers, and change the Versions rule. Cost: it changes a
    requirement of `docs/protocol/mokly-catalogue-serialization.md`, and a
    released reader still rejects the new usage data after it passes the
    version check. So C names the problem as allowed and does not remove it.
    Effort: Small.
  - **D.** Raise the numbers, and let new readers accept the old and the new
    numbers with one rule set. Cost: each reader of
    `docs/protocol/mokly-format-versions.md` requires one number, so D
    changes that requirement. Old-number data must also pass the new rules,
    and released readers refuse the new number as in A. Effort: Medium.
  - **E.** Add an `xtask` check that reads the example output with the readers
    of the last release. The check builds the `mokly-model` readers at the
    tag of the last release, for example in a `git worktree` of that tag,
    and runs them on the output. This adds a gate. The example catalogue
    under `examples/basic` has no stories file and no uppercase segment, so
    E needs a stories fixture. Cost: the gate builds a second copy of the
    crate, and a change that raises a format number on purpose must tell the
    check to expect the version error. Effort: Large.
    - The suite commands of `cargo xtask check` live in
      `xtask/src/check/commands.rs`, so the new check goes there.
    - The Vite fixture of `tests/static_changes_story_usage.test.ts` already
      writes a stories file, `usage/Badge_Story.stories.tsx`, so E can build
      its fixture from it.
    - The repository has more than one tag family. On 2026-12-09 the newest
      tags are `v0.26.0` and `viewer-v0.26.0`. The last release of the
      readers is the newest tag of the form `v{version}`, not a `viewer-v` or
      `desktop-v` tag.
- **Left out:**
  - Use one optional field as the sign, as the code now does with `story`.
    The v0.22.0 reader ignores that field, and the incompatible data stays in
    the existing slots, props, and ids.
  - Gate the receiver on the Mokly version of the upload. It serves only the
    receiver. Every other reader still gates on the format numbers.
  - Add the names of implicit slots to the declared slots of the component.
    The names come from the content of each use, so no component record can
    list them all.
  - Add a list of required features to the records. The lenient readers of
    v0.22.0 ignore unknown fields, so they never read the list.
- **Wider fix:** E. A check against the readers of the last release catches
  every such change before a release. It adds a gate, which the user
  reserves.
- **Previous examples:** Commit `f93afceaa` advanced the entry detail version
  when the shape of the detail changed.
- **Related:**
  - [usage-slot-name-check-scans-declared-slots.md](./usage-slot-name-check-scans-declared-slots.md):
    the same line, `usage_references.rs:100`. Its options A and C change or
    move the slot name check and its `story` skip, which this item cites.
    The branch that lands second keeps the skip and updates the citation.
    Neither item waits for the other.
  - [renderer-story-uses-on-component-pages.md](./renderer-story-uses-on-component-pages.md)
    shares the fix. Its options B, C, and D place ranges outside `r-0`, which
    the v0.22.0 reader rejects. Each follows the format rules of the release
    window in which the user chooses it.
  - [receiver-read-model-validation.md](./receiver-read-model-validation.md)
    is the planned caller of the contextual reader. Option A raises the index
    number that the cloud receiver gates.
  - [story-element-type-identity.md](./story-element-type-identity.md)
    shares the raise with its option C only. That option adds a sign to the
    usage record of a use whose supplied type has no name.
  - [story-recorded-props-value-kinds.md](./story-recorded-props-value-kinds.md):
    the same format rules. Option C of that item adds kinds to the published
    value, which needs a new format number under the format rules of its own
    release window.
  - [related-docs-viewer-compatibility.md](./related-docs-viewer-compatibility.md):
    the same format change. Its option C waits for the raise of the
    catalogue index to version 11 on the branch `calummoore/json-optimisation-plan-4bg8`, which
    also carries the usage rules that option A here asked to raise. No option there
    raises the number itself. Neither item waits for the other.
  - [base-sidecar-index-items-stale-facts.md](./base-sidecar-index-items-stale-facts.md):
    a weak link. Its **Background** names this item,
    `related-docs-viewer-compatibility.md` and
    `upload-plan-index-version-status.md` as items that missed only a link to
    a deleted item, and it says that they have no problem left. Its options
    change nothing here. Neither item waits for the other.
  - [generation-layout-requirement.md](./generation-layout-requirement.md):
    the same class. It asks what an earlier viewer must show after a later
    layout change, and its option B states that rule in
    `docs/protocol/mokly-format-versions.md`, the page whose rules this item
    applies. Neither item waits for the other.
  - [record-position-text-rule.md](./record-position-text-rule.md): the same section. Its option D rewords the receiver and viewer sentences at lines 129-132 and 139-142 of the section "Validation" of `docs/protocol/mokly-component-usage-records.md`, which the **Location** here names. The branch that lands second keeps the words of the first. Neither item waits for the other.
  - [generation-rule-keeps-unread-files.md](./generation-rule-keeps-unread-files.md):
    the same format rules. Its option C changes what `comparison.eligible`
    means, and after a release that writes index 11 it needs index 12,
    because the index 11 readers reject the new values. E here would catch
    such a change before a release. Neither item waits for the other.
  - [unsupported-version-message-blames-service.md](./unsupported-version-message-blames-service.md)
    and
    [upload-plan-index-version-status.md](./upload-plan-index-version-status.md):
    weak links, the same gate. Both cover the 426 answer of the cloud index
    version gate in `crates/mkc-mokly-contract/src/index.rs`, which the
    **Location** here names. A here raised the index number that the gate
    reads, so a released CLI gets that answer. Neither side waits for the
    other.
  - [rust-readers-accept-position-cycles.md](./rust-readers-accept-position-cycles.md):
    the same section. Its option G narrows the viewer sentence at lines
    139-142 of the section "Validation" of
    `docs/protocol/mokly-component-usage-records.md`, the lines for which
    this item links `record-position-text-rule.md`. The branch that lands
    second keeps the words of the first. Neither item waits for the other.
  - [usage-record-names-two-things.md](./usage-record-names-two-things.md):
    a weak link, the same section. Its option A rewords lines 124-126 of the
    section "Validation" that the **Location** here names. Neither item waits
    for the other.
  - [index-readers-accept-misplaced-story.md](./index-readers-accept-misplaced-story.md):
    a weak link, the same readers. Its option A adds rejections to the
    current index readers, and E here would run the readers of the last release on
    new output. Neither item waits for the other.
- **Recommendation:** E. A is already applied for the existing Storybook
  usage rules, and only E catches the next such change before a release.
- **Action:** decide after merge, because the recommended option E is blocked: it adds a new gate, a check with the readers of the last release.
