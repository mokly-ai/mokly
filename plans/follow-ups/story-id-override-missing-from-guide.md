# The guide omits the literal story id override

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-30, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 3. The
  finding check of finding 99 found it outside the scope. Narrowed on
  2026-12-02 to the guide, because the pull request that merges this item
  deletes `plans/storybook-support.md`, which held design calls G3 and G9.
- **Location:**
  - `docs/guides/authoring/storybook.md:217` to line 222, the id rule of the
    Storybook guide.
  - `docs/protocol/mokly-storybook-links.md:54`
    ([Storybook Ids](../../docs/protocol/mokly-storybook-links.md#storybook-ids):
    "A literal `parameters.__id` on the story supplies ..."), which states the
    override.
  - `docs/protocol/mokly-storybook-main.md`, the section "Failures", which
    gives the ids of a failed link-only read through the same id rules.
  - `packages/mokly/src/sidecar/story-ids.ts:95`, where Mokly takes each id
    from the `__id` of Storybook's index input.
- **Reason:** The guide text was older than the diff of review round 3 of
  the branch `calummoore/storybook-track-g-storybook-links-gkdf`, which found
  the omission, and the fix changes only wording.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Storybook id:** The id that Storybook gives a story in its index, such
    as `controls-button--disabled`. Mokly puts it in the story URL.
  - **`parameters.__id`:** A literal story parameter that sets the whole
    Storybook id of one story.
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
      entry gets no id, also with `__id`. See `story-ids.ts:91`, and lines 74
      to 76 of `docs/protocol/mokly-storybook-links.md`, at the end of the
      section "Storybook Ids".
    - A literal id with a part outside Storybook's sanitized form gives no
      link. See `story-ids.ts:96` to line 99, and lines 83 to 85 and 94 to
      96 of `docs/protocol/mokly-storybook-links.md`, in the section "Story
      URLs".
    - `tests/storybook_links.test.ts:86` to line 90 checks the second limit,
      with the ids `controls+compact--primary` and
      `controls_compact--primary`.
  - `tests/storybook_links.test.ts:84` and
    `tests/sidecar_storybook_ids.test.ts:82` check that a story with
    `parameters: { __id: "published--custom" }` gets the id
    `published--custom`.
  - Commit `67980bb79` of 2026-11-28 already gave a story with a literal
    `parameters.__id` its explicit id. Commit `857294b77` of 2026-11-29, a
    review fix of the Storybook links work, added the override to the
    protocol, and it made the code take each id from the `__id` of
    Storybook's index inputs. Neither commit changed the guide.
  - The guide ships with the npm package and describes the released
    product. Its id rule says: "Mokly follows Storybook's ID rules. It uses
    the first available value from the meta `id`, the meta `title`, and
    Storybook's auto title." It does not name the override.
  - Two design calls of 2026-11-28 on the branch
    `calummoore/storybook-track-g-storybook-links-gkdf` gave the id order
    without the override. The first took the id from the meta `id`, else the
    meta `title`, else the auto title of the first matching `stories` entry.
    The second gave a failed link-only read the ids of the meta `id` or the
    meta `title` alone.
  - The protocol pages hold the rules in force, with the override first. The
    section "Storybook Ids" of `docs/protocol/mokly-storybook-links.md` gives
    the order. The section "Failures" of
    `docs/protocol/mokly-storybook-main.md` gives the ids of a failed
    link-only read through those id rules.
- **Problem:** The guide leaves out the literal `parameters.__id` override,
  which comes first. A story with that parameter gets its explicit id, not
  the id from the meta.
- **Impact if no action:** An author who reads the guide expects a URL from
  the title, and the link opens the explicit id.
- **Root question:** How does the guide describe the Storybook id of a story
  with a literal `parameters.__id`?
- **Options:**
  - **A.** Add the override as the first rule of the id paragraph of the
    guide, with its two limits. Cost: the paragraph grows, and its limits
    must follow each later change of the id rules. Effort: Small.
  - **B.** Replace the id rules of the guide with one sentence and a link to
    the section "Storybook Ids" of the protocol page. Cost: an author can no
    longer predict a URL from the guide alone. Effort: Small.
- **Left out:**
  - Remove the override. It breaks the rule in force in the section
    "Storybook Ids", and the two tests.
  - Change nothing. The guide then keeps a rule that the code does not
    follow.
  - A fix of the two design calls. The pull request that merges this item
    deletes the plan that held them, and the protocol pages already state
    the override.
  - Only two approaches remain, because the fix is a wording change in one
    file.
- **Wider fix:** None. The `documentation` skill already requires each guide
  to match the code, and no test reads guide prose.
- **Previous examples:** On 2026-11-30, review round 3 of the same branch
  found the same omission in the section "Failures" of
  `docs/protocol/mokly-storybook-main.md`. That section gave the fallback ids
  from the meta fields alone. Its fix links the id rules now.
- **Related:**
  - `plans/follow-ups/unused-main-candidate-fails-reads.md` describes the
    design call of 2026-11-28 on a failed link-only read in its
    **Background**, and it notes that the call leaves out the override.
    Neither item waits for the other.
  - `plans/follow-ups/storybook-link-id-url-check.md`: the same ID rule. Its
    options A and D add to the limits of a literal ID. An empty ID, an ID
    with a tab, a line feed, or a carriage return, and an ID that ends in a
    control character from U+0000 to U+001F get no link. An ID with another
    control character inside keeps its link. The guide text of A here must
    use the rule that the answer there gives. Neither item waits for the
    other.
  - [storybook-guide-passes-300-lines.md](./storybook-guide-passes-300-lines.md): the same file. Its split moves the link section with the ID rule that this item cites to a new guide. The branch that lands second updates the path and the lines. Neither item waits for the other.
- **Recommendation:** A. Authors then get the whole order in the guide.
- **Action:** fix after merge, apply A, because the omission is older than
  the reviewed diff and the fix changes only wording.
