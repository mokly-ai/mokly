# Watched Serve diagnostics flatten location lists

- **Severity:** Low. **Likelihood:** Common. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-20, while checking the post-push review of branch `calummoore/fu-base-diagnostic-location-lines-udeb`.
- **Location:** `crates/mokly-cli/src/watch_diagnostics.rs:13`, `crates/mokly-cli/src/watch_output.rs:95`, `crates/mokly-cli/src/serve_reporter.rs:226`, and `crates/mokly-cli/src/_tests_/watch_diagnostics_tests.rs`.
- **Reason:** This watched printer predates the base location-list change and lies outside that change's diff.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Watched diagnostic:** A source error that Serve prints after a catalogue rebuild fails.
  - **List diagnostic:** A catalogue message with a heading followed by indented source locations.
- **Background:** `watch_diagnostics::diagnostics` formats catalogue issues with their source code and location. It adds each issue message as one input part of a `Message` and redacts the line once with `Redactor::redact`. `watch_output::failure` writes these bytes directly in plain mode. Rich mode indents each physical line by twelve spaces and bounds that line to the terminal width. Serve keeps the last good catalogue after the failure.
- **Problem:** `Redactor::redact` escapes each line feed of an input part, so it turns every location separator into literal `\u000a` text. The watched printer therefore flattens duplicate-path, case-collision, and other location-list diagnostics before the rich per-line formatter sees them.
- **Impact if no action:** Serve shows escaped separators instead of a location list. Rich truncation can hide later locations in the single line.
- **Root question:** How should watched Serve retain a list diagnostic's structural lines while keeping its existing location and code layout?
- **Options:**
  - **A.** Use the shared `render_errors::has_location_lines` classifier in the watched printer. Add a list message with `Message::input_with` and `LineFeeds::Keep`, and other text with `LineFeeds::Escape`. Preserve current watched prefixes and per-line bounds. Effort: Small.
  - **B.** Route watched catalogue issues through the existing build error-block presentation. This changes the watched outer code and rich layout, so it needs a user decision on that behavior. Effort: Small.
  - **C.** Centralize catalogue issue control escaping and line-kind selection in one CLI helper shared by build, base, and watched output. Today `render_errors::issue_text` holds that rule for build and base output only. Keep each caller's current prefixes and width behavior. This removes the separate watched escaping rule. Effort: Medium.
- **Left out:** Preserve every message newline without classification. Ordinary authored newlines must stay escaped. Changing nothing leaves the location-list rule broken.
- **Wider fix:** C. One shared issue presentation rule prevents these printers from selecting different escaping modes.
- **Previous examples:** `build_output::failure_diagnostics` keeps list lines for the head. `changes_output::diagnostics` keeps the inner catalogue code and the list lines for the base. Both get the issue text from `render_errors::issue_text`, which applies the classifier.
- **Requirements:** `docs/protocol/mokly-terminal-errors.md:58-60` requires locations on following lines, with controls escaped per line. Existing watched prefixes stay unchanged. Each rich continuation keeps its own width bound.
- **Tests:** The current watched diagnostic unit test covers one ordinary `HtmlElement` issue in plain mode. It does not cover a list. Extend coverage through `watch_diagnostics::diagnostics` and `watch_output::failure` without removing that assertion.
- **Related:** [list-diagnostic-authored-line-feeds.md](./list-diagnostic-authored-line-feeds.md) covers raw authored line feeds inside the same flat list messages. Keep that distinction when this printer starts preserving structural separators. [library-diagnostics-reach-terminal-as-flat-text.md](./library-diagnostics-reach-terminal-as-flat-text.md) holds the same class: one flat message hides which text is Mokly's own. Its wider fix, structured message parts from the producing crates, pairs with option C. The `Message` type of `crates/mokly-cli/src/redaction/` exists and can carry this split. [serve-rescan-warning-untested.md](./serve-rescan-warning-untested.md) is a weak link: it adds a test of another `ServeLines` line in the same file, `crates/mokly-cli/src/serve_reporter.rs`. [catalogue-diagnostics-print-location-twice.md](./catalogue-diagnostics-print-location-twice.md) works on the same printers. Its options A and D change which catalogue issues get a location prefix in `issue_text` and in the watched `issue_line`, its option B changes the message when it prints, and its options C and E change the builders and the pages. Option C here shares the control escaping and the line-kind selection of the printers in one helper, and it keeps each caller's current prefixes. The branch that lands second keeps the rule of the first. [serve-hides-base-diagnostics.md](./serve-hides-base-diagnostics.md) has the same class: Serve escapes line feeds that `build` keeps. That item covers the line of a failed base, and this item covers the watched catalogue printer. No option of either item depends on the other.
- **Recommendation:** C. It keeps the watched layout while sharing the rule already used by head and base output.
- **Action:** fix after merge, apply C, because this separate watched printer is outside the base-detail follow-up's scope. No implementation starts in the branch that records this item.
