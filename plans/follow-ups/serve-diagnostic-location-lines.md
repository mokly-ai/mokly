# Watched Serve diagnostics flatten location lists

- **Severity:** Low. **Likelihood:** Common. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-20, while checking the post-push review of branch `calummoore/fu-base-diagnostic-location-lines-udeb`.
- **Location:** `crates/mokly-cli/src/watch_diagnostics.rs:14` (`diagnostics`) and `:30-52` (`issue_line`, which maps the message at `:50`), `crates/mokly-cli/src/watch_output.rs:105`, `crates/mokly-cli/src/serve_reporter.rs:118` and `:238`, `crates/mokly-cli/src/render_errors.rs:65-74` (`has_location_lines`) and `:80-112` (`issue_text`), and `crates/mokly-cli/src/_tests_/watch_diagnostics_tests.rs`.
- **Reason:** This watched printer predates the base location-list change and lies outside that change's diff.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Watched diagnostic:** A source error that Serve prints after a catalogue rebuild fails.
  - **List diagnostic:** A catalogue message with a heading followed by indented source locations.
- **Background:** `watch_diagnostics::diagnostics` formats catalogue issues with their source code and location. It maps the parts of each issue message with `Message::text`, the one-line layout `LineFeeds::Escape`, and redacts the line once with `Redactor::redact`. Since 2026-12-09, `Issue.message` is a `MessageText` of `mokly-model`: Mokly's words are fixed parts, and each value is an input part. `identity::list` at `crates/mokly-catalogue/src/identity.rs:252-258` gives the heading of a native list, a fixed line feed and indent before each location, and each location, in that order. `watch_output::failure` writes these bytes directly in plain mode. Rich mode indents each physical line by twelve spaces and bounds that line to the terminal width. Serve keeps the last good catalogue after the failure.
- **Problem:** The one-line layout prints each fixed line feed of the message as the fixed text `\u000a` through `Message::line_feed`, and `Redactor::redact` escapes each line feed of an input part. So every location separator still prints as literal `\u000a` text. The watched printer therefore flattens duplicate-path, case-collision, and other location-list diagnostics before the rich per-line formatter sees them.
- **Impact if no action:** Serve shows escaped separators instead of a location list. Rich truncation can hide later locations in the single line.
- **Root question:** How should watched Serve retain a list diagnostic's structural lines while keeping its existing location and code layout?
- **Options:**
  - **A.** Use the shared `render_errors::has_location_lines` classifier in the watched printer. Add a list message with `Message::text_with` and `LineFeeds::Keep`, and other text with `LineFeeds::Escape`. Preserve current watched prefixes and per-line bounds. Effort: Small.
  - **B.** Route watched catalogue issues through the existing build error-block presentation. This changes the watched outer code and rich layout, so it needs a user decision on that behavior. Effort: Small.
  - **C.** Centralize catalogue issue control escaping and line-kind selection in one CLI helper shared by build, base, and watched output. Today `render_errors::issue_text` holds that rule for build and base output only: it maps the parts of a list message with `Message::text_with` and `LineFeeds::Keep`, and other messages with `LineFeeds::Escape`. The helper is the one place that maps the parts of each issue message, so the watched output then maps a list with the block layout too. Keep each caller's current prefixes and width behavior. This removes the separate watched escaping rule. Effort: Medium.
- **Left out:** Preserve every message newline without classification. Ordinary authored newlines must stay escaped. Changing nothing leaves the location-list rule broken.
- **Wider fix:** C. One shared issue presentation rule prevents these printers from selecting different escaping modes.
- **Previous examples:** `build_output::failure_diagnostics` keeps list lines for the head. `changes_output::diagnostics` keeps the inner catalogue code and the list lines for the base. Both get the issue text from `render_errors::issue_text`, which applies the classifier.
- **Requirements:** `docs/protocol/mokly-terminal-errors.md:56-58` requires locations on following lines, with controls escaped per line. Existing watched prefixes stay unchanged. Each rich continuation keeps its own width bound.
- **Tests:** The current watched diagnostic unit test covers one ordinary `HtmlElement` issue in plain mode. It does not cover a list. Extend coverage through `watch_diagnostics::diagnostics` and `watch_output::failure` without removing that assertion.
- **Related:** [list-diagnostic-authored-line-feeds.md](./list-diagnostic-authored-line-feeds.md) covers raw authored line feeds inside the same list messages. Keep that distinction when this printer starts preserving structural separators. [rich-base-diagnostics-width.md](./rich-base-diagnostics-width.md) is a weak link: its option F removes the rich width bound that the Requirements here keep for each watched row. [serve-rescan-warning-untested.md](./serve-rescan-warning-untested.md) is a weak link: it adds a test of another `ServeLines` line in the same file, `crates/mokly-cli/src/serve_reporter.rs`.
- **Recommendation:** C. It keeps the watched layout while sharing the rule already used by head and base output.
- **Action:** fix after merge, apply C, because this separate watched printer is outside the base-detail follow-up's scope. No implementation starts in the branch that records this item.
