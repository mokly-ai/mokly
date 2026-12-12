# Serve test helpers hand-build view routes

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from branch `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`, found by the check of its review item 24.
- **Location:** The shared helpers `crates/mokly-server/src/_tests_/publication_support.rs:80`, `crates/mokly-server/src/_tests_/publication_sequence/support.rs:140`, `crates/mokly-server/src/_tests_/comparison_support.rs:105-106`, `crates/mokly-server/src/_tests_/overlap/support.rs:14`, and `crates/mokly-server/src/_tests_/background_batch/support.rs:20`; the builder `crates/mokly-model/src/routes.rs:8`.
- **Reason:** The helpers are older than the branch that found them, and many Serve tests share them.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **View route:** the path of a screen or component document inside the generated namespace, such as `checkout/index.mobile.html` or `checkout/index.desktop.dark.html`. `routes::view(path, viewport, scheme)` in `crates/mokly-model/src/routes.rs:8` builds it.
- **Background:** The Serve tests build publications and comparison results with shared helpers. The `testing` skill says that a test reads internal paths and URL patterns through the product's readers and builders, or through one test helper, and does not copy them into the test as literals.
- **Problem:** `publication_support.rs:80` writes the view route as `format!("{path}/index.mobile.html")`, `publication_sequence/support.rs:140` writes `format!("screen-{number}/index.mobile.html")`, and the three other helpers of Location write the same pattern. Tests that use these helpers must repeat the literal to request the route: 65 lines in 18 files under `crates/mokly-server/src/_tests_`, and 10 more files under `crates/mokly-server/tests`.
- **Impact if no action:** A change of the route pattern breaks these helpers in a way that the route builder's own tests do not show, and new tests copy the literal again.
- **Root question:** How do the shared Serve test helpers name a view route so that they follow the product's route rule?
- **Options:**
  - **A.** Build each route with `routes::view(path, Viewport::Mobile, ColorScheme::Light)` in the five helpers, and let the tests read the route from the helper instead of repeating the literal. The change touches the 28 files above. Effort: Medium.
- **Left out:** Fewer than three approaches are real: the product already owns one builder for the rule, and a second helper would copy it.
- **Wider fix:** None. The `testing` skill already holds the rule.
- **Previous examples:** The review of the same branch found the same literal in its new element map route tests and fixed it there, with `routes::view`. The map route tests went on 2026-12-11 with the element maps. The preview tests moved to `crates/mokly-server/src/_tests_/control_render/bundle_tests.rs`, which still uses `routes::view` at lines 30 and 73.
- **Recommendation:** A. It removes the copied pattern with no behaviour change.
- **Action:** fix after merge, apply A, because the helpers are older than the branch and serve many tests outside its change.
