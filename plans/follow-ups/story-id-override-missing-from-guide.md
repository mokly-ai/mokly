# The guide omits the literal story id override

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-30, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 3. The
  finding check of finding 99 found it outside the scope.
- **Location:**
  - `docs/guides/authoring/storybook.md:166` to line 171, the id rule of the
    Storybook guide.
  - `plans/storybook-support.md:2323`, design call G3, and line 2352, design
    call G9, while that plan exists.
  - `docs/protocol/mokly-storybook-links.md:52`, in the section "Storybook
    Ids", which states the override.
  - `packages/mokly/src/sidecar/story-ids.ts:95`, where Mokly takes each id
    from the `__id` of Storybook's index input.
- **Reason:** The guide text and the two design calls are older than the
  reviewed diff, and the fix changes only wording.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Storybook id:** The id that Storybook gives a story in its index, such
    as `controls-button--disabled`. Mokly puts it in the story URL.
  - **`parameters.__id`:** A literal story parameter that sets the whole
    Storybook id of one story.
  - **Design call:** A choice that the working agent made and recorded in the
    plan, with its reason and its date.
  - **Link-only read:** A read of `main.*` for a root with `dir` and
    `storybook.url`. It supplies only the titles of the Storybook ids.
- **Background:**
  - The section "Storybook Ids" of `docs/protocol/mokly-storybook-links.md`
    gives the order. A literal `parameters.__id` on the story supplies the
    full id. Otherwise, the first part comes from the meta `id`, else from the
    title of the file. The second part comes from the export name.
  - `story-ids.ts` reads the ids with Storybook's own indexer, `loadCsf` from
    `storybook/internal/csf-tools`. It keeps each valid `__id` of the index
    inputs.
  - The override has two limits, which the guide must keep:
    - A file with no meta `id`, no meta `title`, and no matching `stories`
      entry gets no id, also with `__id`. See `story-ids.ts:91` and lines 72
      to 74 of `docs/protocol/mokly-storybook-links.md`.
    - A literal id with a part outside Storybook's sanitized form gives no
      link. See `story-ids.ts:96` to line 99, and lines 81 to 83 and 92 to
      94 of `docs/protocol/mokly-storybook-links.md`.
    - `tests/storybook_links.test.ts:86` to line 90 checks the second limit,
      with the ids `controls+compact--primary` and
      `controls_compact--primary`.
  - `tests/storybook_links.test.ts:84` and
    `tests/sidecar_storybook_ids.test.ts:82` check that a story with
    `parameters: { __id: "published--custom" }` gets the id
    `published--custom`.
  - Commit `857294b77` of 2026-11-29, a review fix of the Storybook links
    work, added the override to the protocol and to the code. It did not
    change the guide or the plan.
  - The guide ships with the npm package and describes the released
    product. Its lines 166 to 171 say: "Mokly follows Storybook's ID rules.
    It uses the first available value from the meta `id`, the meta `title`,
    and Storybook's auto title." They do not name the override.
  - Design call G3 of `plans/storybook-support.md` gives the source of the
    story id. It names the meta `id`, then the meta `title`, then the auto
    title of the first matching `stories` entry.
  - Design call G9 says that a failed link-only read gives ids from the meta
    `id` or the meta `title` alone. Neither design call names the override.
  - The plan records the Storybook support work. Its pull requests into
    `main` land in slices. Each earlier one keeps the plan, and the last one
    deletes it.
- **Problem:** The guide and the two design calls leave out the literal
  `parameters.__id` override, which comes first. A story with that parameter
  gets its explicit id, not the id from the meta.
- **Impact if no action:** An author who reads the guide expects a URL from
  the title, and the link opens the explicit id. An agent who reads G3 or G9
  can take the override for a defect.
- **Root question:** How do the guide and the plan describe the Storybook id
  of a story with a literal `parameters.__id`?
- **Options:**
  - **A.** Add the override as the first rule of the id paragraph of the
    guide, with its two limits. Add it to G3 and G9 while the plan exists,
    with the date of the change. Effort: Small.
  - **B.** Replace the id rules of the guide with one sentence and a link to
    the section "Storybook Ids" of the protocol page. Cost: an author can no
    longer predict a URL from the guide alone. Effort: Small.
- **Left out:**
  - Remove the override. It breaks the rule in force in the section
    "Storybook Ids", and the two tests.
  - Change nothing. The guide then keeps a rule that the code does not
    follow.
  - Only two approaches remain, because the fix is a wording change in two
    files.
- **Wider fix:** None. The `documentation` skill already requires each guide
  to match the code, and no test reads guide prose.
- **Previous examples:** On 2026-11-30, review round 3 of the same branch
  found the same omission in the section "Failures" of
  `docs/protocol/mokly-storybook-main.md`. That section gave the fallback ids
  from the meta fields alone. Its fix links the id rules now.
- **Related:**
  - `plans/follow-ups/unused-main-candidate-fails-reads.md` describes design
    call G9 in its **Background**, and it notes that G9 leaves out the
    override. Neither item waits for the other.
  - `plans/follow-ups/storybook-link-id-url-check.md`: the same ID rule. Its
    option D adds to the limits of a literal ID: an empty ID and an ID with a
    control character get no link. The guide text of A here must use that
    rule. Neither item waits for the other.
- **Recommendation:** A. Authors then get the whole order in the guide, and
  the design calls match the protocol while the plan exists.
- **Action:** fix after merge, apply A, because the omission is older than
  the reviewed diff and the fix changes only wording.
