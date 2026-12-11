# Embedded preference lifetimes are not stated

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-11, from the branch `calummoore/resizer-right-panel-ab6b`, review round 1, finding 6 (check).
- **Location:** `docs/protocol/mokly-disclosure-persistence.md:30`, `docs/protocol/mokly-shell-design-navigation.md:15`, `packages/viewer/src/viewer/component.tsx:159`.
- **Reason:** The text and the code are on `origin/main`.

- **Problem:** The disclosure persistence contract has no embedded exception, but an embedded viewer never writes the disclosure map. The navigation design bounds the catalogue by half the viewport, but the code uses half the shell. Embedded widths and splits reset when the catalogue changes, while Scroll together survives, and no doc records the difference.
- **Task:** State the embedded rule and the half-the-shell bound in the protocol docs, and decide whether embedded widths survive a catalogue change.
