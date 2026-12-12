# Related links between items lack return entries

- **Severity:** Low. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from round 1 of the review of the branch `calummoore/element-inspection-answered-follow-ups-b9o4`: the older one-way links that the scan of its finding 1 found. Updated on 2026-12-02 on the same branch: the counts include the four one-way links that its merge of the primary branch brought. Updated on 2026-12-11 from the branch `calummoore/agents-panel-m22-first-pull-request-into-m898`, review round 2, finding 4159: the 80 one-way links that the earlier commits of that branch added, with the scan command. Updated later on 2026-12-11 by fix round 2 of the same branch: the counts of the scan at the end of that round, the examples, and the size and the effort of option A.
- **Location:** The **Related** fields of the 379 items under `plans/follow-ups/` that lack at least one return entry on 2026-12-11, for example `plans/follow-ups/preview-sample-project-needs-log-access.md`, `plans/follow-ups/private-catalogues-lose-changes-and-blocked-cookie-access.md`, and `plans/follow-ups/private-frames-break-after-cookie-expiry.md`. They include the **Related** fields of 59 items that 25 items of the agents panel branch name one way, for example `plans/follow-ups/superseding-build-request-can-answer-500.md`, `plans/follow-ups/api-operations-share-one-blocking-pool.md` and `plans/follow-ups/doc-splits-have-no-removal-audit.md`.
- **Reason:** Each of these links was one-way before the branch that found it: 132 on the primary branch `calummoore/json-data-views-mm0d` at commit `63caf05e2`, 4 at commit `4ac47c7d0`, which that branch merged, 75 of the 80 that the milestone commits of the agents panel branch added, which each had their own review, and the others in changes from 2026-12-02 to 2026-12-11 that the scan does not attribute.

- **Source:** Review.
- **Category:** Process.
- **Terms:**
  - **Related field:** the slot of a follow-up item that names each linked item, the kind of link, and what it means. It is a bullet that starts with `- **Related:**`, with its nested lines, or a paragraph that starts with `**Related:**`.
  - **Return entry:** the entry in the **Related** field of the named item that names back the item that holds the link.
  - **One-way link:** a link whose named item has no return entry.
- **Background:**
  - "Writing an item" in `references/follow-up-items.md` of the shared `plans` skill says: "When two linked items stay apart, give each a **Related** line. Name the other file, and say what the link means."
  - On 2026-12-02 the review of the branch `calummoore/element-inspection-answered-follow-ups-b9o4` found seven **Related** links that the branch had added with no return entry. The branch then added the return entries.
  - The method of the scan, so that a reader can repeat it:
    - Read the **Related** field of each item under `plans/follow-ups/`. Read a bullet field with its nested lines, and a paragraph field up to the next blank line. Skip fenced code.
    - Take each item that the field names, in one of these forms:
      - a code span with the path `plans/follow-ups/{name}.md`, with or without a line suffix
      - a relative Markdown link, `[{name}.md](./{name}.md)` or `[{name}.md]({name}.md)`
      - a code span with the bare file name `{name}.md`
    - Leave out a GitHub permalink, which names an old version of a file. Keep only names of items that exist.
    - For each named item, check whether its own **Related** field names back the item that holds the link, in one of those forms. A link without such a name is one-way.
  - At commit `1990fd180` of that branch, on 2026-12-02, the scan found 1,396 links between the 798 open items. 136 of them were one-way. They involve 157 items: 82 items name an item that does not name them back, and 99 items lack at least one return entry. That commit merged the primary branch, which brought 4 of the 136: `plans/follow-ups/screens-read-fails-on-old-index.md` and `plans/follow-ups/search-misses-lone-index-folder-title.md`, which #646 added, each name two items that do not name them back. `screens-read-fails-on-old-index.md` has since closed.
  - On 2026-12-08 a scan by the same method at commit `798503991` found 279 one-way links in 191 items.
  - A scan that read only the code-span paths reported 119 one-way links at the same point. It counted 47 links whose return entry is a relative Markdown link or a bare file name. It did not see 64 one-way links that use a relative Markdown link or a bare file name.
  - Examples:
    - `plans/follow-ups/app-policy-blocks-comparison-media.md` names `plans/follow-ups/preview-sample-project-needs-log-access.md`, `plans/follow-ups/private-catalogues-lose-changes-and-blocked-cookie-access.md`, and `plans/follow-ups/private-frames-break-after-cookie-expiry.md`. On 2026-12-02 none of the three named it back. Since 2026-12-10 `private-catalogues-lose-changes-and-blocked-cookie-access.md` names it back, as the third example says. The other two still do not.
    - On 2026-12-02 `plans/follow-ups/input-changes-from-view-comparison.md` named eight items, and six of them did not name it back. On 2026-12-11 it names 33 items, and the scan finds no one-way link from it.
    - `plans/follow-ups/private-reads-renew-twice-after-a-late-401.md` names `plans/follow-ups/private-catalogues-lose-changes-and-blocked-cookie-access.md` and `plans/follow-ups/private-frames-break-after-cookie-expiry.md`. On 2026-12-02 neither named it back. Option A of `plans/follow-ups/private-comparison-overlay-leftovers.md` adds both return entries. On 2026-12-10 the branch `calummoore/agents-panel-m12-session-screens-nx6b` gave `private-catalogues-lose-changes-and-blocked-cookie-access.md` its return entries to `private-reads-renew-twice-after-a-late-401.md` and to `app-policy-blocks-comparison-media.md`.
  - On 2026-12-11 review round 2 of the branch `calummoore/agents-panel-m22-first-pull-request-into-m898` found 80 one-way links that the commits of that branch before `0e8697dbd` added, from 27 items to 62 items. For example, `store-retry-reads-only-the-returned-error.md` names `superseding-build-request-can-answer-500.md` and three other items, `gateway-buffers-parallel-large-bodies.md` names `api-operations-share-one-blocking-pool.md` and six other items, and `cloud-development-guide-passes-300-lines.md` names eight items. None of these items names its item back. The fix of that review added the return entries of the links that its own fix commits added, and of 5 of these 80 that its fresh item check reported, such as the return entry of `own-endpoint-destination-rule.md` for `gateway-buffers-parallel-large-bodies.md`. So a later branch adds the return entries of the other 75, from 25 items to 59 items.
  - The command below repeats the scan by the method above. It also reads a bare file name with a line suffix, as the scan of 2026-12-11 did. Run it from the repository root with a base and a head revision. It prints each **Related** link that the head has and the base lacks, whose named item does not name back the item that holds the link, and then the count. With one revision, it prints every one-way link at that revision. It reads committed revisions only, so commit a change before you scan it. On 2026-12-11, with the revisions `03b35577c 0e8697dbd`, it printed the 80 links and "80 one-way links, from 27 items to 62 items". Later that day, the same method on the files at the end of fix round 2 of that branch printed "560 one-way links, from 260 items to 379 items" for every one-way link.

    ````sh
    python3 - 03b35577c 0e8697dbd <<'EOF'
    import re, subprocess, sys

    def git(*args):
        return subprocess.run(["git", *args], capture_output=True, text=True, check=True).stdout

    def items(rev):
        paths = git("ls-tree", "--name-only", rev, "plans/follow-ups/").split("\n")
        return {p[17:-3]: git("show", f"{rev}:{p}") for p in paths if p.endswith(".md")}

    def fields(text):
        lines, out, i, fence = text.split("\n"), [], 0, False
        while i < len(lines):
            line, i = lines[i], i + 1
            if line.lstrip().startswith("```"):
                fence = not fence
            elif not fence and line.startswith("- **Related:**"):
                out.append(line)
                while i < len(lines) and (not lines[i].strip() or lines[i][0].isspace()):
                    out.append(lines[i])
                    i += 1
            elif not fence and line.startswith("**Related:**"):
                out.append(line)
                while i < len(lines) and lines[i].strip():
                    out.append(lines[i])
                    i += 1
        return re.sub(r"\[[^\]]*\]\(https?://[^)]*\)", "", "\n".join(out))

    NAME = re.compile(r"`plans/follow-ups/([\w.-]+?)\.md(?::[\d-]+)?`"
                      r"|\]\((?:\./)?([\w.-]+?)\.md(?:#[^)]*)?\)|`([\w.-]+?)\.md(?::[\d-]+)?`")

    def links(rev):
        found = items(rev)
        return {y: {n for m in NAME.finditer(fields(t)) for n in m.groups() if n in found} - {y}
                for y, t in found.items()}

    head = links(sys.argv[-1] if len(sys.argv) > 1 else "HEAD")
    base = links(sys.argv[1]) if len(sys.argv) > 2 else {}
    rows = sorted((y, x) for y, xs in head.items() for x in xs
                  if y not in head[x] and x not in base.get(y, ()))
    for y, x in rows:
        print(f"{y}.md -> {x}.md")
    print(len(rows), "one-way links, from", len({r[0] for r in rows}), "items to",
          len({r[1] for r in rows}), "items")
    EOF
    ````

- **Problem:** On 2026-12-11, 560 **Related** links between open items have no return entry, which the pairing rule of the `plans` skill requires. They go from 260 items to 379 items, and 75 of them come from the agents panel branch.
- **Impact if no action:** A reader of the named item does not learn of the linked item. A fix of one item can then miss the work, the answer, or the shared fix that the other item holds.
- **Root question:** How does each **Related** link between open items get its return entry?
- **Options:**
  - **A.** Read both items of each one-way link, and add the return entry with its kind of link and what it means. When the meaning of a link no longer holds, remove the link instead, and say so in the commit message. Cost: about 560 entries in 379 items, 75 of them in 59 items for the links of the agents panel branch. Effort: Large.
- **Left out:**
  - Change nothing. It fails the goal, because the links stay one-way.
  - A script that writes the return entries. It fails the goal, because each entry needs the kind and the meaning of its own link, which only a reader of both items can write.
  - A repository check that fails on a one-way link. It breaks a rule that stays: the `testing` skill gives plans no test apart from a link check. A return entry is item content, not a path that resolves.
- **Wider fix:** None. The shared wider fix was a writer rule and a step of the item check that reports each one-way link. On 2026-12-03 Cal chose to change nothing in the shared skills for it, so the pairing rule of the `plans` skill stays the only rule for this class. `one-way-related-links-recur.md` holds the open options that reopen that choice.
- **Previous examples:** `plans/follow-ups/experiment-records-related-lines.md` records four experiment records that do not link the item that decides their kind. On 2026-12-02 the branch `calummoore/element-inspection-answered-follow-ups-b9o4` added seven one-way links and fixed them after its review.
- **Related:**
  - `plans/follow-ups/follow-up-fact-and-link-errors-2026-12-02.md`: the same check. It holds the other problems that the check of 2026-12-02 found in the items of the same branch, and it leaves their one-way links to this item.
  - `plans/follow-ups/experiment-records-related-lines.md`: the same files. Both fixes change the **Related** fields of two of its four experiment records.
  - `plans/follow-ups/private-comparison-overlay-leftovers.md`: a shared fix. Its option A adds the return entry of one of the one-way links here, as the third example above says. The other one exists since 2026-12-10.
  - [one-way-related-links-recur.md](./one-way-related-links-recur.md): the same class and the same answer of 2026-12-03. Its option F reports the links that A here pairs by hand, and its other options keep new links from going one way. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-09-index-types.md](./follow-up-text-errors-2026-12-09-index-types.md): the same fix. That item lists one-way links in other items, and this item adds their return entries one by one. Neither item waits for the other.
  - `plans/follow-ups/follow-up-text-errors-2026-12-02.md`: the same fix. Its option A adds the return entry of one one-way link, the link of the basic stylesheet chain item that its **Location** names, which A here pairs too. Neither item waits for the other.
- **Recommendation:** A. It applies a rule that is in force, one link at a time.
- **Action:** fix after merge, apply A, because the links were one-way before this branch and the fix edits 379 items outside its purpose, and the pairing rule of the `plans` skill is in force, so the fix needs no decision.
