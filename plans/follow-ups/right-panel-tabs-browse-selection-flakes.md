# Right panel tab test flakes on its Browse selection

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-11, from pull request #839, branch `calummoore/determining-mock-path-mfid`, CI run 48699411767, attempt 1.
- **Location:** `tests/browser/right_panel_tabs.spec.ts:72-75` (the steps after "An unchanged screen has no Changes"), and `expectTabs` at lines 26-34.
- **Reason:** The pull request that found it changes no file of the Mokly viewer, its tests, or the `mokly-*` crates, and the test passed on the rerun, so the fix belongs to its own branch.

- **Source:** Implementation.
- **Category:** Test.
- **Terms:**
  - **Panel tabs:** the tab strip named "Panel" in the viewer's right panel, with the tabs Browse, Inspect and Changes.
- **Background:**
  - The test "a full page load opens Browse, the selected tab survives in-shell navigation to an entry that has it, and Browse returns where an entry lacks it" opens Changes on a changed screen, then opens an unchanged screen, which has no Changes, and expects Browse to be selected. It then opens the changed screen again and expects Browse to stay selected.
  - On CI run 48699411767 of commit `84f13d79c`, job "Browser (Node 22.15.0, shard 4/9)" failed at `right_panel_tabs.spec.ts:75` through `expectTabs` at line 33:

    ```text
    expect(locator).toHaveText(expected) failed
    Expected: "Browse"
    Received: "Changes"
    Expect "toHaveText" with timeout 10000ms
    ```

  - The rerun of the failed jobs, attempt 2, passed. The same shard passed on pull request #826, whose head `d04e46076` holds the same version of the test and of the viewer.
- **Problem:** After the reader returns from an unchanged screen to the changed screen, the selected tab is sometimes Changes, not Browse. Either the shell restores the earlier Changes selection when Changes reappears, or the test reads the strip before the shell applies the Browse fallback of the unchanged screen.
- **Impact if no action:** The browser gate fails now and then on code that the pull request did not change, and the author must rerun it.
- **Root question:** Which tab does the shell select when the reader returns to an entry that has Changes, after an entry without Changes made it fall back to Browse, and does the test wait for that state?
- **Options:**
  - **A.** Reproduce with a repeat run of this spec, record the pass count, and find which order of events gives Changes. Then make the test wait for the shell's own signal that the navigation settled, such as the entry's URL and its rendered panel, before it reads the tabs. Effort: Medium.
  - **B.** If the reproduction shows that the shell sometimes restores Changes, fix the selection rule in the viewer so the fallback to Browse is the stored selection, and add a unit test of the rule. Effort: Medium.
- **Left out:** A longer expect timeout, because the received value is a wrong tab, not a slow one, and a test fix must not raise a time limit.
- **Wider fix:** None found. The cause is not known yet.
- **Previous examples:** `plans/follow-ups/changes-click-on-gated-set-untested.md` and `plans/follow-ups/canvas-specs-copy-shared-steps.md` name the same spec for other reasons.
- **Recommendation:** A, then B if the reproduction shows a shell defect.
- **Action:** fix after merge, apply A, because the failure is in code that this pull request does not change.
