# Check test helper trees for unused exports

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-10-29, from PR #199 and the completed Rust rebuild plan, covering review finding 36.
- **Location:** `scripts/verification/ratchets/internal-exports.mjs:12-17`,
  which lists the source roots, and `:111-127`, which checks the baseline
  entries. `docs/protocol/verification-ratchets.md:178-183`, which states the
  source roots.
- **Reason:** Option B widens a repository check, and a stricter check needs the
  user.

- **Source:** Review.
- **Category:** Process.
- **Terms:**
  - **Internal-export ratchet:** the repository check in
    `scripts/verification/ratchets/internal-exports.mjs` that fails on an
    export that no other module imports.
- **Background:**
  - The ratchet reads the four source roots that `SOURCE_ROOTS` lists at
    lines 12-17: `src`, `packages/ui/src`, `packages/viewer/src`, and
    `scripts`. Test helper trees are outside it.
  - The section "Unused Internal Exports" of
    `docs/protocol/verification-ratchets.md`, at lines 178-183, states the
    source roots. A change of the roots changes that requirement.
  - The baseline `xtask/unused-internal-exports.txt` lists the reviewed
    unused exports. `baselineFormatFindings` at lines 111-127 accepts an
    entry only under `src`, `packages/(ui|viewer)/src`, or `scripts`, at
    line 120. So a baseline entry under a test tree fails until that pattern
    changes.
  - The ratchet leaves out `scripts/cloud/fixtures/`, because Mokly finds the
    exports of catalogue fixtures at build time. The three trees of B hold no
    such catalogue fixture modules, only two JSON files under
    `packages/viewer/tests/fixtures/author-checks/`.
  - During the rewrite of the Mokly core in Rust, before 2026-10-29, one
    cleanup removed all 47 unused exports of the test helper trees.
  - On 2026-12-08 the discovery of the ratchet, `discoverUnusedInternalExports`
    in `scripts/verification/ratchets/module-graph.mjs`, finds 10 unused
    exports in the helper modules of `tests/browser`, `tests/helpers`, and
    `packages/viewer/tests`. Examples are `richUsage` in
    `packages/viewer/tests/reader_unknown_fixtures.ts`, `overlayStyle` in
    `tests/browser/browse_assertions.ts`, and `styleRules` in
    `tests/helpers/design_styles.ts`.
  - `packages/ui/tests` and `packages/frame/tests` also hold helper modules,
    such as `packages/ui/tests/dom.ts` and
    `packages/frame/tests/marker_dom.ts`. On 2026-12-08 they hold no unused
    export. B does not name these two trees.
- **Problem:** Unused exports in browser and viewer test helpers can build
  up again without a failure. A review of 2026-10-20 found one: a re-export
  of `branchPointPaths` in `tests/browser/branch_point_test.ts` that no test
  read any more. A later change removed it. On 2026-12-08 the three trees of
  B hold 10 unused exports again.
- **Impact if no action:** Dead test helpers raise the maintenance cost and
  can hide a wrong fixture API.
- **Root question:** How should the repository keep test helper trees free
  of unused exports?
- **Options:**
  - **A.** Keep the current product-only scope. Effort: Small.
  - **B.** Check `tests/browser`, `tests/helpers`, and
    `packages/viewer/tests`, and leave the catalogue fixtures out. This is a
    stricter check. Effort: Medium.
- **Left out:** Checking authored catalogue fixtures would report exports
  that the catalogue reads on purpose. Only two approaches exist: widen the
  existing check, or keep its scope.
- **Wider fix:** B. The existing ratchet then covers the same class in the
  test helper owners.
- **Previous examples:** Commit `ec52f856` of 2026-10-19 removed an unused
  callback type import from a test. Commit `fe3624df` of 2026-10-20 dropped
  unused viewer lookup operations. The review also found the
  `branchPointPaths` re-export above.
- **Related:**
  - [type-only-reexports-escape-export-audit.md](./type-only-reexports-escape-export-audit.md): the same audit, which that item makes stricter for type-only re-exports. Both wait for the user, who can answer them together.
  - [mokly-package-internal-export-audit.md](./mokly-package-internal-export-audit.md)
    extends the same ratchet to the Mokly package sources. Both items change
    the roots of one check.
  - [rust-unused-public-items-check.md](./rust-unused-public-items-check.md):
    its option B models a Rust check on `internal-exports.mjs`. Neither item
    waits for the other.
  - [viewer-material-key-test-only.md](./viewer-material-key-test-only.md): a neighbouring class. That item finds a viewer module that only tests import, which the internal-export ratchet does not report, and its option B would move the module into a test helper tree. Neither item waits for the other.
  - [site-defect-classes-lack-site-wide-checks.md](./site-defect-classes-lack-site-wide-checks.md):
    the same code. It names `internal-exports.mjs:12` in its **Location** and
    widens the same ratchet to other roots. The changes edit the roots of one
    check. Neither item waits for the other.
- **Recommendation:** B. The 10 unused exports that came back after the
  cleanup show that the class recurs, and B starts with 10 deletions or 10
  baseline entries.
- **Action:** decide after merge, because B extends the internal-export ratchet
  to the test helper trees, a stricter check that only the user can approve.

The full historical record is in the [Rust rebuild plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/rust-rebuild.md?plain=1#L5953).
