# The phone's entry bar clips the title beside its tags

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-11, from branch `calummoore/agents-panel-m13-agents-panel-aae3`, an open question of the drawings of part 4 of Milestone 13 of the agents panel plan.
- **Location:**
  - `packages/ui/src/entry-bar/entry-bar.css` and `entry-bar.tsx`: the phone's entry bar, one row with the title, the change status, the host's `statusEnd` content and the frame picker.
  - `docs/mockups/src/entries/product/viewer/standalone/agent/build-failed.mockup.tsx`: the drawing whose title clips.
  - `docs/protocol/mokly-shell-device-chrome.md` ("Compact Layout"): the entry bar's rule, on `origin/main`.
- **Reason:** The clip shows only next to a long tag on a narrow phone, and the wider fix changes the shipped entry bar of `@mokly/ui` for every host.

- **Terms:**
  - **Entry bar:** the bar over the canvas of the viewer's compact layout on a phone, which names the shown entry: its title tag, its change status and, for a host that gives it, the host's tag, then a frame picker.
  - **Host's tag:** the content of the optional `statusEnd` slot of `@mokly/viewer`, which the cloud fills with Live or "Build failed" on an agent branch.
- **Background:**
  - Since 2026-12-10, the cloud puts Live in the stage's tag row through `statusEnd`, and since 2026-12-11 "Build failed" in its place while serve's newest rebuild failed.
  - On a phone, the entry bar is one row. When the row is full, the title shrinks first.
  - "Build failed" is 73 px wide, and Live is 47 px.
- **Problem:** In the drawing `agent/build-failed` on a phone, the title "Home" gets 40 of its 52 px, and its last letter clips. A title wider than about 67 px already clips the same way beside Live.
- **Screenshot:** On a phone, the entry bar shows "Hom" cut off before "Changed" and "Build failed".
- **Impact if no action:** A phone reader sees a clipped entry name beside a long tag. The frame label under the bar still shows the name.
- **Root question:** How does the phone's entry bar keep the entry name readable beside a long tag row?
- **Options:**
  - **A.** Change nothing, and accept the clip, because the frame label still shows the name. Effort: Small.
  - **B.** Move the tags to a second row of the entry bar when the row is full. It makes the bar taller on every host when the row fills, and it changes the rule of `mokly-shell-device-chrome.md`. Effort: Medium.
- **Left out:** Shorter words for the tags, because they lose their meaning beside "Changed". A glyph alone, because a phone shows no tooltip.
- **Wider fix:** B. Every title keeps its width beside any tag.
- **Previous examples:** None found.
- **Recommendation:** A. The clip is about 12 px, and the frame label under the bar still names the entry.
- **Action:** decide after merge, because A accepts a clipped name and B changes the shipped entry bar for every host, so no option is clearly best.
