# Nested ranges repeat the probe candidate search

- **Severity:** Medium. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from `calummoore/page-unresponsive-3p0k`, review finding 6.
- **Location:** `packages/frame/src/probe/geometry.ts:29`, `packages/frame/src/probe/geometry.ts:64`, `packages/frame/src/probe/geometry.ts:100`, `packages/frame/src/probe/inspection.ts:28`
- **Reason:** D needs probe bytes, and only a byte count at the time of the fix shows whether D fits under the cap.

- **Terms:**
  - **Frame probe:** the script in each published page, built from `packages/frame/src/probe/index.ts` into `packages/frame/dist/browser/frame-probe.js`.
  - **Probe cap:** the 13,312-byte limit of `docs/protocol/mokly-frame-probe.md:94`, checked by `packages/frame/tests/probe_budget.test.ts` and `tests/probe_inert.test.ts`.
  - **Range:** the part of a preview document between the start and end markers of one component instance, read by `packages/frame/src/probe/ranges.ts`.
  - **List:** one `list` request, which measures the boxes of every range.
  - **Viewport grid:** the 16 by 16 table in `geometry` that holds, for each cell of the viewport, the indices of the element rectangles that meet that cell, in document order.
- **Background:**
  - `inspection.__list` calls `geometry` once per list, then asks it for the boxes of one range at a time.
  - For each measured box of a range, `geometry.ts:100-104` collects the rectangle indices of every grid cell that the box meets into a set and sorts them.
  - Each candidate rectangle that overlaps the box and lies outside the range can cut the box into visible parts. A hit test with `elementFromPoint` decides whether it covers the box. The `hits` map at `geometry.ts:64-77` keeps each hit test for all ranges.
  - The measured boxes and the hit tests are shared across ranges, but the candidate search runs again for each range that contains the box.
  - A count from the code gives the work of `main` before #634, at `bfb41cfe8`. The count uses a page with 100 nested wrappers that each fill the viewport. On that page, `bfb41cfe8` did about 348,000 style reads, 348,000 rectangle reads, and 505,000 `intersectsNode` calls. Nobody has timed whether current `main` is slower than that work.
  - On 2026-12-01, #633 cut the probe from 12,285 to 12,251 bytes. That left 37 bytes under the 12,288-byte cap at the time. The contract fixture `crates/mkc-mokly-contract/fixtures/inventory.json` at `b267fde0e` records that size. The active frame change in #642 built a 12,580-byte probe on 2026-12-01. That left 732 bytes under the 13,312-byte cap.
- **Problem:** On a page with 100 nested wrappers that each fill the viewport, one list makes 129,280,000 `Set.add` calls from two repeats. First, each range visits the box of every wrapper inside it, so the boxes get 5,050 visits across ranges. Second, each visit makes 25,600 `Set.add` calls, one for each index in each of 256 cells, but adds only 100 new indices.
- **Impact if no action:** On pages with many nested full-size wrappers, a list or the first hover after a geometry event can take seconds.
- **Root question:** How can one list find the rectangles that can cover each measured box with work close to the real overlaps, also when ranges nest and rectangles fill many cells?
- **Options:**
  - **A.** Before a lookup, add up the lengths of the cells of the box. When the sum is larger than the full rectangle list, read the ordered list once, with no set and no sort. The output does not change. It removes the repeat inside each visit. On the 100-wrapper page, a visit sums 256 cell lengths and reads the full list of 100 rectangles once, in place of 25,600 `Set.add` calls. The 5,050 visits across nested ranges stay. The estimated cost is 55 probe bytes. Effort: Small.
  - **B.** Measure first, and merge no code. Build the 100-wrapper page. Time one list on `bfb41cfe8`, before #634, and on current `main`. Beside the timing, draft D. Count its probe bytes with `wc -c packages/frame/dist/browser/frame-probe.js` after `npm run build`. Repeats stay until a fix lands. Effort: Small, plus the draft of D, which D then keeps.
  - **C.** Compute the ordered candidate list of each measured box once and keep it for all ranges. Each range still checks which candidates are outside it. It removes the repeat across ranges. On the 100-wrapper page, it makes 100 candidate searches, not 5,050, but each search still makes 25,600 `Set.add` calls. The lists stay in memory until the list ends, and the code adds probe bytes. Effort: Medium.
  - **D.** Do A and C together. Keep each candidate's cut and hit result in its entry, so the `hits` map goes away and pays back part of A's bytes. Count the built probe bytes to see whether D fits under the cap. Effort: Medium.
  - **E.** Measure all ranges in one document walk, with a stack of the open ranges. `inspection.__list` then gets all ranges at once, and the walk must repeat the marker checks of `ranges.ts`. The byte change is unknown. Effort: Large.
- **Left out:** Sharing the finished cuts across ranges gives wrong boxes, because a rectangle can be inside one range and outside another. A second list of wide rectangles beside the grid can make a small box read more entries than today.
- **Wider fix:** D. It removes both the repeats across ranges and the cost of wide boxes.
- **Previous examples:** #634, from `calummoore/page-unresponsive-3p0k`, already made `geometry` measure and clip each node once for all nested ranges, and read each element's rectangles once per list.
- **Related:**
  - `plans/follow-ups/probe-clip-reads-every-ancestor.md`: the same cost of one list, and the same `geometry` closure. Both need probe bytes.
  - `plans/follow-ups/canvas-touch-pinch-over-frames.md`: also needs probe bytes under the same cap.
  - `plans/follow-ups/probe-error-withholds-geometry.md`: its option A also changes the probe size under the same cap.
  - [viewer-hover-keeps-instance-after-error.md](./viewer-hover-keeps-instance-after-error.md): its option C needs probe bytes under the same cap.
  - `plans/follow-ups/probe-highlight-double-measurement.md`: its two full measurements of each geometry change double the list cost that this item cuts.
  - `plans/follow-ups/frame-probe-trusts-any-framing-origin.md`: a weak link. Its option C also needs probe bytes under the same cap.
  - [decision-test-waits-before-measuring.md](./decision-test-waits-before-measuring.md): an example. That item names this item in its **Background** as a question to the user before a byte count. Its option B puts the count first, as the **Recommendation** here does.
- **Recommendation:** D, after B. B shows whether current `main` is slower than `bfb41cfe8`, before #634, and how many probe bytes D needs. D then removes both repeated costs, where A keeps the repeats and C keeps the cost of wide boxes. Do the work in this order:
  1. Build the 100-wrapper page with `packages/viewer/tests/standalone_fixture.ts:23` (`crossOriginFixture`). Its `body` option sets the content of the `home` screen. Give `body` 100 nested `pane.Component` elements. Give its `paneRender` option a render function whose wrapper fills the viewport. `packages/viewer/tests/browser_sources.ts:2` (`BrowserSourceOptions`) defines both options. The fixture files are the same at `bfb41cfe8` and on current `main`. Run the fixture in a checkout of each commit after `npm run build`, so that each page carries the probe of its commit.
  2. Time one list in headless Chrome with Playwright. Send the probe messages from a script in the parent page, through `page.evaluate`. A sender in the parent page suits a slow list, because the frame adapter `postMessageAdapter` rejects a reply after 5,000 ms at `packages/frame/src/adapters/message_transport.ts:93` (`messageTransport`).
  3. Mount the frame as the section "Cross-Origin Mount And Handshake" of `docs/protocol/mokly-frame-probe-wire.md` says. The sender must be the parent page, on another origin than the frame. The fixture serves the parent page at `host.url` and the frame page at `frames.url`. Load the parent page at `host.url`. Set the `src` of its iframe `#frame` to `/static/mokly-generated/home/index.mobile.html` on `frames.url`. The frame URL must hold exactly one `mokly-host` parameter with the exact origin of the parent page. The probe ignores a message from any other window or origin, at `packages/frame/src/probe/index.ts:11` (`host`) and `packages/frame/src/probe/index.ts:31` (`receive`).
  4. Use the wire version of each checkout. The probe at `bfb41cfe8` uses version 4. The active frame change in #642 raises the wire version to 5 and keeps the `hello` and `list` messages. `docs/protocol/mokly-frame-probe-wire.md` defines both envelopes. Make each message string with `encodeMessage` from `packages/frame/src/probe/schema.ts` of that checkout and pass the strings to `page.evaluate`.
  5. After the frame loads, send `hello` with a nonce of 32 lowercase hex characters to the frame origin. Wait for the `ready` reply. Then send `list` with the same nonce and `requestId` 1. Time the list from the send to its `boundaries` reply.
  6. Compare the serialized `boundaries` arrays from the two replies. The arrays must be byte-identical.
  7. Draft D. Run `npm run build` on current `main` and on the draft of D. After each build, count the probe with `wc -c packages/frame/dist/browser/frame-probe.js`. `packages/frame/tests/probe_budget.test.ts` prints the size only when the test fails. Keep `npm test -- packages/frame/tests/probe_budget.test.ts` as the check that the result fits.
  8. Apply D when the probe with D stays within the 13,312-byte cap. Ask the user if D exceeds the cap, because a higher cap changes a protocol rule.
- **Action:** fix after merge, apply D, because a byte count at the time of the fix decides whether D fits under the probe cap.
