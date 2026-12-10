# Some Storybook links lose the story ID

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 306 and its check. The check added options C and D and the other control characters.
- **Location:** `packages/mokly/src/sidecar/story-ids.ts:71-109`, the `indexedIds` function, with the ID check at lines 96-100, `crates/mokly-catalogue/src/storybook_links.rs:100-103`, the `url` function, which builds the story URL, `tests/storybook_links.test.ts:21`, the test "Build links titled stories, explicit IDs, and the first matching auto title", `tests/fixtures/sidecar/story-links/titled.stories.tsx`, and `docs/protocol/mokly-storybook-links.md`, section "Story URLs".
- **Reason:** Only a story with a literal `parameters.__id` that is empty or holds a control character meets the bug, and the Mokly page of the story stays correct.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Storybook ID:** the published identifier with which the Storybook
    manager opens a story, such as `example-menu--collapsed`.
  - **Story URL:** the link of a page of a stories entry to the same story in
    the published Storybook of its root. The viewer shows it as **Open in
    Storybook**.
  - **Sanitized form:** the result of Storybook's `sanitize` function for one
    part of an ID, from `storybook/internal/csf`.
- **Background:**
  - The section "Story URLs" of `docs/protocol/mokly-storybook-links.md`
    gives a page a story URL when its root gives `url` and its story has an
    ID that the Storybook manager can open. Each part of the ID separated by
    `--` must match Storybook's sanitized form.
  - The story URL is the configured `url`, with a `/` added to its path when
    the path does not end with one, then `?path=/story/` and the Storybook
    ID. The Rust core builds it in `storybook_links.rs:100-103`.
  - The decision of that section says that a literal ID outside the
    sanitized form gives no link and no warning, because the link would open
    a missing story. Encoding the ID was rejected, because the manager passes
    the decoded ID to its preview unencoded.
  - A story can set its ID with a literal `parameters.__id`. The sidecar
    reads each ID with Storybook's own indexer, and it keeps an ID only when
    each `--` part equals `sanitize(part)`, at `story-ids.ts:96-100`.
- **Problem:**
  - `"".split("--")` gives `[""]`, and `sanitize("")` is `""`. So an empty ID
    passes, and its link `?path=/story/` opens no story.
  - Storybook 10.6.2 `sanitize` does not change tabs or other control
    characters. A probe with the URL parser of Node 24.22.1 and the installed
    router accepted `controls--primary\t`, but the browser URL and
    Storybook's router gave `controls--primary`.
  - The URL parser also removes a line feed and a carriage return anywhere in
    the ID, and it trims each C0 control at the end, U+0000 to U+001F. So
    each such ID loses characters on the way to the manager.
  - The existing test checks only `+` and `_` in a literal ID.
- **Screenshot:** None, because no story in the repository sets an empty ID
  or an ID with a control character, and the probe ran in memory. A picture
  would box **Open in Storybook** in Details, and the missing or different
  story in the destination tab.
- **Impact if no action:** The link can open a different story or a missing
  page.
- **Root question:** How can Mokly attach a link only when it opens the exact
  published story?
- **Options:**
  - **A.** Omit links for an empty ID and for an ID with a control character
    that URL parsing drops. Add these cases to the existing link test.
    Effort: Small.
  - **B.** Check the candidate with the sanitized-form rule, then pass the
    generated query through URL parsing and the installed Storybook router.
    Keep the link only when the router gives back the original ID. Loading
    `storybook/internal/router` imports React and the manager API, about
    125 ms on a cold start. Its failed import inside the shared `try` of
    `indexedIds` would drop every link with no warning. Effort: Small.
  - **C.** Check the link where the Rust core builds it. Parse the finished
    link with the `url` crate, which removes a tab, a line feed, and a
    carriage return and trims C0 controls at the ends. Return the link only
    when the ID is not empty and the `path` query value is `/story/` and the
    ID. Keep the sanitized-form rule in the sidecar. Add tests to
    `crates/mokly-catalogue/src/_tests_/storybook_links_tests.rs`, and add the
    condition to the section "Story URLs". Cost: the rule lives in two
    languages. Effort: Small.
  - **D.** Keep the whole rule in the sidecar, without Storybook's router:
    - Keep the sanitized-form check.
    - Require an ID that is not empty.
    - Keep the ID only when
      `new URL("?path=/story/" + id, placeholderBase).searchParams.get("path")`
      gives `/story/` and the ID. Use a fixed placeholder base URL.
    - Add an empty ID, a tab, a line feed, a carriage return, and an ID that
      ends in a C0 control to
      `tests/fixtures/sidecar/story-links/titled.stories.tsx` and
      `tests/storybook_links.test.ts`.
    - Add the condition to the section "Story URLs", because the section now
      names only the sanitized form.
    - Effort: Small.
- **Left out:**
  - Encode the ID. The manager writes the decoded ID into the preview URL
    unencoded, so it loses the same characters. The decision of the section
    "Story URLs" rejected it.
  - Check the ID against the index of the published Storybook. It needs the
    network, and it does not show what the manager opens.
  - A warning for a bad literal ID. It is a new `--strict` failure, which
    needs the user, and the decision of the section rejected a warning.
  - A check in the viewer or in the index readers. The link is wrong before
    it reaches them.
- **Wider fix:** B. It checks the destination with the same router that the
  manager uses.
- **Previous examples:** Commit `8d3aa7b1f` added the sanitized-form rule
  for other literal IDs that the manager cannot open. Commit `857294b77`
  moved the ID reading to Storybook's indexer.
- **Related:**
  - [story-id-override-missing-from-guide.md](./story-id-override-missing-from-guide.md):
    its option A copies the limits of the literal ID override into the
    Storybook guide. Its text must use the rule that D gives. Neither item
    waits for the other.
  - [story-parent-order-storybook-index.md](./story-parent-order-storybook-index.md):
    the same code. Its options D, E, F, and H read the index inputs of
    `loadCsf` in `story-ids.ts`, where D here changes the ID check. Use one
    parse and one cache for both. Its option G takes the order from
    `buildIndex` in place of that parse.
  - [index-readers-accept-any-story-url.md](./index-readers-accept-any-story-url.md)
    and
    [storybook-url-schema-host-rule.md](./storybook-url-schema-host-rule.md):
    weak links, the same file. Both change
    `crates/mokly-catalogue/src/storybook_links.rs`, which option C here also
    changes. D here does not touch that file.
  - [config-keys-hash-written-values.md](./config-keys-hash-written-values.md):
    a weak link, the same file. Its **Location** names `render_key_settings`
    at `crates/mokly-catalogue/src/storybook_links.rs:57`, which option C here
    does not change. Neither item waits for the other.
  - [storybook-guide-passes-300-lines.md](./storybook-guide-passes-300-lines.md): a weak link, the same page, `docs/guides/authoring/storybook.md`. That item splits the guide, and it moves the link section where option A of `story-id-override-missing-from-guide.md` adds the ID override. Neither item waits for the other.
- **Recommendation:** D. It rejects every confirmed case with the URL parser
  that browsers use, and it keeps the rule in one place. B best protects the
  codebase, but its router import can drop every link of a file.
- **Action:** fix after merge, apply D, because it is a Medium and Rare
  product bug, and the Mokly page of the story stays correct.
- **Done when:** A page gets a story URL only when the URL parser gives back
  its ID unchanged, and the status line of
  `docs/protocol/mokly-storybook-links.md` no longer names this item.
