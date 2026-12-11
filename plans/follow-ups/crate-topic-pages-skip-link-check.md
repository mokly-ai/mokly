# Topic pages skip the link check

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-24, from track D of the Storybook support plan, pull
  request #493, which split `crates/mokly-graph/README.md` into topic pages.
  Updated on 2026-12-04 from the branch
  `calummoore/element-inspection-core-answers-m25-g9kh`, where the split of
  `crates/mokly-html/README.md` into topic pages found the same gap, outside
  the scope of that work.
- **Location:** `tests/markdown_links.test.ts:23-31`,
  `crates/mokly-graph/cache.md`, `crates/mokly-graph/code.md`,
  `crates/mokly-graph/delivery.md`, `crates/mokly-graph/rendering.md`,
  `crates/mokly-graph/workers.md`, `crates/mokly-server/background.md`,
  `crates/mokly-server/code.md`, `crates/mokly-server/delivery.md`,
  `crates/mokly-html/prepared-roots.md`, `crates/mokly-html/serialization.md`,
  the package topic page
  `packages/viewer/code.md`, the package changelogs
  `packages/frame/CHANGELOG.md`, `packages/model/CHANGELOG.md`,
  `packages/ui/CHANGELOG.md`, and `packages/viewer/CHANGELOG.md`, which option
  B selects,
  and the fixture document
  `crates/mokly-graph/tests/fixtures/catalogue/specs/guide.md`.
- **Reason:** The fix adds files to a check, which is stricter validation,
  and the user approves each new check.

- **Source:** Implementation.
- **Category:** Test.
- **Terms:**
  - **Topic page:** a Markdown file beside the `README.md` of a crate or a
    package that holds one part of a long README, such as `crates/mokly-graph/rendering.md`.
  - **Link check:** the test `tests/markdown_links.test.ts`, which resolves
    each local link and anchor of the files that it selects.
- **Background:**
  - The link check selects `AGENTS.md`, every file under `docs/` and
    `plans/`, every file named `README.md`, and every Markdown file under
    the cloud license paths. Lines 23 to 31 hold this filter.
  - A crate README that passes 300 lines moves parts into topic pages beside
    it. `crates/mokly-graph` has `cache.md`, `code.md`, `delivery.md`,
    `rendering.md`, and `workers.md`. `crates/mokly-server` has
    `background.md`, `code.md`, and `delivery.md`. `crates/mokly-html` has
    `prepared-roots.md` and `serialization.md`, since 2026-12-04.
    `crates/mokly-model` had `element-maps.md` from 2026-12-04 until
    2026-12-11, when the change that replaced the element maps with the
    frame's element layers removed it.
  - Outside `crates/`, `packages/viewer/code.md` is the topic page that
    `packages/viewer/README.md` links for more entry points of the viewer. It holds links into
    `packages/viewer/src/shell/`, also one to an anchor of
    `packages/viewer/src/shell/README.md`.
  - None of these topic pages is named `README.md`, and none is under
    `docs/` or a cloud path. So the link check reads none of them.
  - On 2026-11-24, track D checked the 82 local links of the five
    `mokly-graph` pages by hand, and each one resolved. On 2026-12-04 a
    script checked the 156 local links of the eleven topic pages, with their
    anchors, and each one resolved.
  - Under `crates/`, one more Markdown file is outside the check: the fixture
    document `crates/mokly-graph/tests/fixtures/catalogue/specs/guide.md`.
    Its `mock:` links have a scheme, which the check skips, and its link
    `./assets/public.svg` resolves. The two Markdown documents under
    `crates/mkc-mokly-contract/fixtures/` are under a cloud path, so the check
    reads them already.
- **Problem:** A broken link or anchor in a topic page of a crate or a
  package passes every check.
- **Impact if no action:** A rename or a moved heading can break a link in a
  topic page, and no test reports it.
- **Root question:** How does the link check cover every Markdown page that
  documents a crate or a package?
- **Options:**
  - **A.** Change nothing. It costs no work, but a broken link or anchor in
    a topic page keeps passing the gate. Effort: Small.
  - **B.** Select every Markdown file under `crates/` and `packages/` in the
    link check. It costs one more path rule in the file filter of the test.
    It covers `packages/viewer/code.md`, whose 67 local links and one anchor
    all resolve today. It also selects the fixture document
    `crates/mokly-graph/tests/fixtures/catalogue/specs/guide.md` and the
    package changelogs `packages/frame/CHANGELOG.md`,
    `packages/model/CHANGELOG.md`, `packages/ui/CHANGELOG.md`, and
    `packages/viewer/CHANGELOG.md`, which hold no local link today, so a later
    fixture document or changelog must keep its local links resolvable.
    Effort: Small.
  - **C.** Select each Markdown file that a selected file links, so the
    check follows the links from each README to its topic pages. It also
    covers topic pages outside `crates/` and `packages/`. It costs a second pass that reads
    the linked pages, and a topic page that no selected file links stays
    unchecked. Effort: Medium.
- **Left out:** Fold the topic pages back into each README: the 300-line
  rule for READMEs splits them on purpose.
- **Wider fix:** B, because it covers each new topic page under `crates/`
  and `packages/` without a change to the test.
- **Previous examples:** The topic pages `crates/mokly-graph/cache.md` and
  `crates/mokly-server/background.md`, which predate this item.
- **Related:**
  - [sidecar-readme-split.md](./sidecar-readme-split.md): the same cause.
    Its option B adds pages beside `packages/mokly/src/sidecar/README.md`
    that are not named `README.md`, so the link check does not read them.
    Option B here selects every Markdown file under `crates/` and
    `packages/`, so it covers them. Neither item waits for the other.
  - [model-readme-passes-300-lines.md](./model-readme-passes-300-lines.md):
    the same cause. Its options A and C add sibling pages beside
    `crates/mokly-model/README.md` that the link test does not read. Option
    B here would select them. Neither item waits for the other.
  - [move-rules-miss-comments-and-pictures.md](./move-rules-miss-comments-and-pictures.md): the same page `packages/viewer/code.md`, which a move must also search. Neither answer depends on the other.
  - `example-readme-passes-300-lines.md`, which the one mockup catalogue change fixed,:
    its option C moves a section of `examples/basic/README.md` into a topic
    page beside it, which the link test reads only after the same kind of
    change. That option waits for the answer here.
  - [markdown-check-lacks-pr-39-rules.md](markdown-check-lacks-pr-39-rules.md): the same test file. Its options B, C, and D add stricter rules to `tests/markdown_links.test.ts`, and B here adds the files that those rules then read. Both items wait for the user, who can answer them together.
  - [shell-readme-length.md](shell-readme-length.md): the same cause. Its options split `packages/viewer/src/shell/README.md`, and the link check reads a split page only when the page is named `README.md`. B and C here both cover such a page.
  - [key-code-names-have-no-existence-check.md](key-code-names-have-no-existence-check.md): the same test file and the same pages. Its option B checks the Key Code lists of each `README.md`, and topic pages hold Key Code lists too, such as `crates/mokly-graph/rendering.md`. That check reaches them only when it reads the pages that B or C here selects.
- **Recommendation:** B. One path rule covers every topic page of a crate
  or a package, and the pages pass today.
- **Action:** decide after merge, because B adds files to the link check, a
  stricter validation that the always-on rules leave to the user.
