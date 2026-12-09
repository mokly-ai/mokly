# Audit internal exports in the Mokly package

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Outside the scope.
- **Added:** 2026-10-29, from PR #226 and its completed plan, which put the
  problem outside the scope of its review. Widened on 2026-12-02 by the review
  of the heap growth follow-up of #662 on branch
  `calummoore/sidecar-heap-growth-follow-up-577u`, which counted the unused
  exports that the corrected roots find.
- **Location:** `scripts/verification/ratchets/internal-exports.mjs:12`,
  line 18, and line 120, and `docs/protocol/verification-ratchets.md:3`,
  lines 23 to 25, and lines 182 to 183.
- **Reason:** The stale root dates from the package move of PR #199, and the
  review of PR #226 found it outside its diff.

- **Source:** Review.
- **Category:** Repository rule.
- **Terms:**
  - **Unused internal export audit:** the repository ratchet in
    `scripts/verification/ratchets/internal-exports.mjs`. It fails when a
    module exports a name that no other module imports and no package
    export exposes.
  - **Baseline:** the reviewed list of known unused exports in
    `xtask/unused-internal-exports.txt`. It is empty today, and it may only
    shrink.
- **Background:**
  - `docs/protocol/verification-ratchets.md:23-25` names the three source
    roots of the file-length ratchet: `packages/mokly/src/`,
    `packages/viewer/src/`, and `scripts/`. Lines 182 and 183 name the four
    source roots of the unused internal export audit: the same three and
    `packages/ui/src/`.
  - Line 3 of the same page is a status line that links to this item. It
    says that neither ratchet scans `packages/mokly/src/` yet.
  - Lines 180 to 183 of the same page say that the audit follows imports
    "beneath four source roots". Line 185 says that any workspace module can
    keep an export used, and the code reads every workspace module. So the
    roots select only the export candidates.
  - PR #199 moved the `@mokly/mokly` sources from `src` to
    `packages/mokly/src` on 2026-10-25. The root `package.json` is now the
    private workspace `mokly-workspace`, with no `exports`.
  - `SOURCE_ROOTS` at `scripts/verification/ratchets/internal-exports.mjs:12`
    still lists `src`, `packages/ui/src`, `packages/viewer/src`, and
    `scripts`.
  - `PACKAGE_ROOTS` at line 18 lists the workspace root, `packages/model`,
    `packages/frame`, `packages/ui`, and `packages/viewer`, so the audit
    reads no public export of `packages/mokly/package.json`.
  - The baseline entry pattern at line 120 accepts only `src/`,
    `packages/ui/src/`, `packages/viewer/src/`, and `scripts/` paths.
  - Lines 42 to 50 of the same file reject a baseline entry that the
    baseline at the comparison commit does not hold.
  - On 2026-12-02, at `main` commit `deb0bcc13`, a copy of
    `scripts/verification/ratchets/` outside the repository ran
    `auditInternalExports` on the repository. The copy replaced `"src"` with
    `"packages/mokly/src"` in `SOURCE_ROOTS`, and the workspace root `""`
    with `"packages/mokly"` in `PACKAGE_ROOTS`. The audit then had 841
    export candidates instead of 593. A candidate is a module whose exports
    the audit can flag. Both runs read all 4,327 workspace modules to follow
    imports. The corrected audit found 3 unused exports:
    - `packages/mokly/src/authoring/data.ts#DataError` and
      `packages/mokly/src/authoring/data.ts#encodeData`. Only their own file
      uses them.
    - `packages/mokly/src/sidecar/postcss-resolution.ts#context`. Outside its
      file, only generated code uses it. `postcss-context.ts:113` writes an
      import of it, and line 114 writes a `require` of
      `mokly:postcss-context`, which `postcss-module.ts:50-54` resolves to
      `postcss-resolution.js`. The audit cannot follow either use.
- **Problem:** The audit checks no module under `packages/mokly/src`, which
  holds the shim, the sidecar, and the authoring API. The file-length
  ratchet keeps the same stale root in
  `scripts/verification/ratchets/typescript-length.mjs:7`.
- **Impact if no action:** Unused exports in the largest TypeScript package
  never fail the repository suite. Dead code there grows without notice.
- **Root question:** How does each ratchet scan every source root that the
  protocol names?
- **Options:**
  - **A.** Change nothing, and rely on review for unused exports in
    `packages/mokly/src`. Effort: Small.
  - **B.** Replace `src` with `packages/mokly/src` in `SOURCE_ROOTS` and in
    the baseline pattern. Replace the workspace root with `packages/mokly`
    in `PACKAGE_ROOTS`. Delete each unused export that the audit then
    finds, because the baseline may not grow. At `deb0bcc13` the audit
    finds three. `context` cannot go, because generated code uses it, so B
    also gives it a static use that the audit can follow. Effort: Small.
  - **C.** Apply B through one shared list of source roots and package roots
    that both ratchets import, so that a moved package cannot leave one
    ratchet behind. Fix the root of the file-length ratchet with it. The list
    keeps `packages/ui/src` out of the file-length ratchet, as
    `docs/protocol/verification-ratchets.md:23-25` requires.
    Effort: Medium.
- **Left out:**
  - Deriving the roots from the workspaces of the root `package.json`. It
    would add `packages/model/src` and `packages/frame/src` to both
    ratchets, and `packages/ui/src` to the file-length ratchet. The protocol
    names none of these, so it widens the gate beyond the requirement.
  - A baseline entry for `context`, because lines 42 to 50 reject an entry
    that the comparison commit does not hold. A change of that rule weakens
    the gate.
- **Wider fix:** C. One list removes the copies that let the
  roots drift.
- **Previous examples:** The file-length ratchet in
  `scripts/verification/ratchets/typescript-length.mjs:7` has the same stale
  `src` root.
- **Related:**
  - [type-only-reexports-escape-export-audit.md](./type-only-reexports-escape-export-audit.md): the same audit, for unused type-only re-exports, which it skips. Neither answer depends on the other.
  - [test-helper-unused-exports.md](./test-helper-unused-exports.md) asks
    whether the same audit should also scan `tests/browser`, `tests/helpers`,
    and `packages/viewer/tests`. It changes the same `SOURCE_ROOTS` line,
    but it widens the check for other trees and needs its own decision.
  - [wrapper-plain-data-error-code.md](./wrapper-plain-data-error-code.md):
    the same code. Its option B changes `DataError` in
    `packages/mokly/src/authoring/data.ts`, which option B here stops
    exporting.
  - [site-defect-classes-lack-site-wide-checks.md](./site-defect-classes-lack-site-wide-checks.md):
    the same code. Both items edit `SOURCE_ROOTS` at
    `scripts/verification/ratchets/internal-exports.mjs:12`. That item adds
    the cloud mockup root `docs/mockups/src`. Option C here moves the list to
    a shared module, where the cloud mockup root stays in the audit only. Neither
    item waits for the other.
  - [rust-unused-public-items-check.md](./rust-unused-public-items-check.md):
    its option B models a Rust check on `internal-exports.mjs`. Neither item
    waits for the other.
- **Recommendation:** C. It restores the documented roots in both
  ratchets and keeps them in one place.
- **Action:** ask the user, because C restores the roots that
  `docs/protocol/verification-ratchets.md:23-25` names, but it makes the repository
  gate stricter than the code is today, and the repository rules reserve a
  stricter gate for the user.
- **Done when:** both ratchets scan the source roots that
  `docs/protocol/verification-ratchets.md:23-25` and lines 182 to 183 name,
  and the status line at line 3 of that page is removed or narrowed.

The full historical record is in the [plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/esbuild-resolve-fast-path.md?plain=1#L427).
