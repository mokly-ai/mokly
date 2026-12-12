# Joined lines pass the protocol length cap

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-12-08, from `calummoore/agents-panel-m19-usage-pools-and-overage-s8ao`, the wider fix of round 4 review finding 654.
- **Location:** `scripts/verification/ratchets/length-policy.mjs:105-109` (`lengthFinding`, which counts with `countPhysicalLines` from `scripts/verification/ratchets/lines.mjs`), `scripts/verification/source-file-length.mjs:22` (the protocol page pattern), `tests/source_file_length.test.ts:183-235` (the protocol cap tests), the "Length Audits" section of `docs/protocol/ci-verification-repository.md`, and the protocol cap rule under "Repository rules" in `AGENTS.md`.
- **Reason:** The fix changes how a gate check counts, and a gate change needs the user's approval. Re-triaged on 2026-12-12: it changes a shared skill, a gate, a test policy, or behaviour that `origin/main` ships, so Cal decides it after the first merge of the agents work into `main`.

- **Terms:**
  - **Changed-file length audit:** the Repository suite check that `cargo xtask source-file-length-lint` also runs alone. It fails a changed page under `docs/protocol/` of more than 250 lines unless `xtask/protocol-document-caps.json` names it.
  - **Protocol cap ratchet:** `scripts/verification/ratchets/protocol-caps.mjs`. It audits every protocol page on every run, also by physical lines, and refuses a new cap for a page that had none at the comparison commit.
  - **Wrapped count:** the number of lines that a page would have if each prose line wrapped at spaces at 80 columns. A word longer than 80 columns stays on one line.
- **Background:**
  - The changed-file length audit counts physical lines. The cap table `xtask/protocol-document-caps.json` is empty, so every protocol page has the limit of 250 lines.
  - Prettier keeps the line breaks that the author types, because `.prettierrc.json` sets no `proseWrap`. So an author can join two prose lines into one and save a line.
  - Commit `ebccb151c` did this: it joined the last two lines of `docs/protocol/cloud/billing-catalogue.md` into one line of 152 characters, to keep the page at 250 lines. The review of that branch found it, and the branch then moved overage rules to their owner pages to make room.
  - At commit `ebccb151c`, 297 of the 362 protocol pages have at least one prose line over 80 columns, outside fenced code blocks and table rows.
- **Problem:** The audit measures line breaks, not text. At `ebccb151c` no protocol page passes 250 physical lines, but 46 pages pass 250 by the wrapped count. Examples: `docs/protocol/cloud/folio-viewer.md` with 250 physical and 284 wrapped lines, and `docs/protocol/mokly-runtime.md` with 250 and 283.
- **Impact if no action:** Pages hold more text than the cap allows, and the gate rewards packed lines. Each review must find the packed lines by eye.
- **Root question:** How does the protocol length cap measure the text of a page, not its line breaks?
- **Options:**
  - **A.** Change nothing. Reviews keep finding packed lines. Effort: Small.
  - **B.** Make the changed-file length audit count a protocol page by its wrapped count. Fenced code blocks and table rows count one line each. Source modules keep the physical count. The protocol cap ratchet keeps the physical count, because it audits every page on every run and would fail all 46 pages at once. The 46 pages then fail at their next edit and need a split in that change. Such a page cannot take a cap instead: the ratchet refuses a cap for a page at or below 250 physical lines, and the cap table cannot grant a cap to a page that had none. Update `tests/source_file_length.test.ts`, the "Length Audits" section of `docs/protocol/ci-verification-repository.md`, and the cap rule in `AGENTS.md`. Cost: a stricter gate rule, and a split at the next edit of each of those pages. Effort: Medium.
  - **C.** Let the formatter own the line breaks: set Prettier `proseWrap` to `always`, as option B of `plans/follow-ups/prettier-does-not-wrap-prose.md` proposes. Physical lines then equal the wrapped count, and the current audit measures text. Cost: the reformat raises many pages above 250 physical lines in the same change, so that change must split them, and it rewrites every Markdown file. The exact number is known only after the reformat, because Prettier then also joins short lines inside a paragraph. The wrapped count gives 46 as an estimate. Effort: Large.
- **Left out:** A lint that fails each prose line over 80 columns. A link or a code span with no space cannot wrap, so the lint fails lines that no author can fix, and B measures the same text without that cost.
- **Wider fix:** C. A formatter that owns every line break removes the class, while B detects it. C costs more, because its change must split each page that the reformat pushes past 250 at once.
- **Previous examples:** Commit `ebccb151c`, which joined the last two lines of `docs/protocol/cloud/billing-catalogue.md`.
- **Related:**
  - `plans/follow-ups/prettier-does-not-wrap-prose.md`: options that conflict. Its option B is option C here. If the user chooses it, this item needs only the splits.
  - `plans/follow-ups/changed-files-have-no-length-check.md`: the same audit script. Its option B extends the changed-file length audit to other Markdown. If both items land, the other Markdown should use the same count as protocol pages.
- **Recommendation:** B. It makes the cap measure text with one change to the audit, and each long page splits when someone next edits it. C best protects the codebase, but it rewrites every Markdown file and splits about 46 pages in one change.
- **Action:** decide after merge, because B makes a gate check on `origin/main` stricter, C changes the formatter rules, and the always-on rules leave each stricter gate to the user.

The counts come from this script, run from the repository root as `python3 -I {script} ebccb151c`. A line in a fenced code block, a table row, and a line of 80 columns or fewer count as one line each. Each other line counts as a greedy wrap at spaces at 80 columns, with its indent kept.

````python
import subprocess, sys, textwrap

rev = sys.argv[1]
git = lambda *a: subprocess.run(["git", *a], capture_output=True, text=True, check=True).stdout
pages = [f for f in git("ls-tree", "-r", "--name-only", rev, "docs/protocol/").split() if f.endswith(".md")]
long_pages = over = 0
for page in pages:
    lines = git("show", f"{rev}:{page}").rstrip("\n").split("\n")
    fence, count, has_long = False, 0, False
    for line in lines:
        text = line.lstrip()
        if text.startswith(("```", "~~~")):
            fence = not fence
        if fence or text.startswith(("```", "~~~", "|")) or len(line) <= 80:
            count += 1
            continue
        has_long = True
        width = 80 - (len(line) - len(text))
        count += max(1, len(textwrap.wrap(text, width, break_long_words=False, break_on_hyphens=False)))
    long_pages += has_long
    over += count > 250
print(len(pages), "pages,", long_pages, "with a long prose line,", over, "over 250 wrapped")
````
