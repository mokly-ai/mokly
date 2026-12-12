# Reason catalogue rows split on escaped pipes

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-11, from the branch `calummoore/agents-panel-m22-first-pull-request-into-m898`, a problem outside the scope that the check of review finding 3703 found.
- **Location:** `xtask/src/policy/openapi_reasons.rs:18-27` (the row check of `validate`), `crates/mkc-api/src/_tests_/error_tests.rs:26-43` (`every_reason_is_unique_and_matches_the_rest_catalogue`), and the section "Reason Catalogue" of `docs/protocol/cloud/rest-api.md`.
- **Reason:** The row check is the same on `origin/main`, and the branch that found the problem worked around it with a cell that has no pipe.

- **Terms:**
  - **Reason catalogue:** the table in the section "Reason Catalogue" of `docs/protocol/cloud/rest-api.md`. Each row gives one API error reason, its code, its HTTP status, when the API returns it, and the shape of its `data`. The doc calls it the authoritative machine-readable catalogue.
  - **Escaped pipe:** `\|` inside a Markdown table cell, which a Markdown renderer shows as `|` and does not read as a cell border.
- **Background:**
  - `cargo xtask openapi-lint` reads each catalogue row that starts with ``| ` ``. It splits the row on every `|` and requires exactly seven parts, which is five cells. Otherwise it fails with "malformed or duplicate REST reason row" (`openapi_reasons.rs:19-26`).
  - The test `every_reason_is_unique_and_matches_the_rest_catalogue` also splits each row on every `|`, but it reads only the first three cells, so an extra part after them does not break it. `packages/app/src/_tests_/failures.ts` reads the first three cells with a regular expression.
  - Other protocol tables write a union type with an escaped pipe, for example `` `key: string \| null` `` in `docs/protocol/mokly-frame-probe-wire.md:76`.
  - On 2026-12-11 the fix of review finding 3703 had to write the type of the `resetsAt` data field of `agent-login-required` as `resetsAt: string or null`, because `string \| null` gives eight parts and the lint refuses the row.
- **Problem:** The row check splits on an escaped pipe too, so a catalogue cell cannot use the `\|` spelling that other protocol tables use, and the lint calls such a row malformed.
- **Impact if no action:** Each later data type with a union in the catalogue needs its own wording, so the catalogue and the other protocol tables spell the same type in two ways, and a writer who uses `\|` gets a lint failure that does not say why.
- **Root question:** How do the readers of the reason catalogue split a row into cells as a Markdown renderer does?
- **Options:**
  - **A.** Split each row only on a `|` that no backslash precedes, in the lint and in the Rust test. `openapi_reasons.rs` has no test module of its own. Add the case of a row whose cell holds `\|` beside the lint tests in `xtask/src/policy/_tests_/openapi_scope_tests.rs`. Cost: a small parser change in two places. Effort: Small.
  - **B.** Keep the split, and write in the section "Reason Catalogue" that a cell writes a union with "or", not with a pipe. Cost: the catalogue keeps a spelling of its own, and the lint message still does not name the cause. Effort: Small.
  - **C.** Parse the catalogue with a Markdown parser, so that each reader gets the cells that a renderer shows. Cost: `pulldown-cmark` 0.13.6, which `mokly-catalogue`, `mokly-graph` and `mokly-html` already use, becomes a dependency of `xtask` and of the API tests, for one table. Effort: Medium.
- **Left out:** None. The three options cover the split, the spelling and a parser.
- **Wider fix:** None. The only other table that a check splits by hand, the tool pin table that `xtask/src/policy/pins.rs:57` reads, holds no union type, so it does not meet the case.
- **Previous examples:** The `resetsAt` cell of `agent-login-required`, which the fix of review finding 3703 on 2026-12-11 wrote as `string or null`.
- **Related:**
  - `plans/follow-ups/smoke-helper-expects-code-status.md`: a weak link. Its option B adds a third reader of the catalogue rows to the smoke helper, which then splits the rows in the same way as A here.
- **Recommendation:** A. It lets the catalogue use the spelling of the other protocol tables with a small change and no new dependency.
- **Action:** fix after merge, apply A, because the row check is on `origin/main` and the catalogue now reads the type without a pipe.
