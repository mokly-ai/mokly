# Unused frame probe wire constant says 3

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from the branch
  `calummoore/comparison-copies-by-reference-nvrk`: a problem outside the
  scope that the options check of its plan found on 2026-12-01.
- **Location:** `crates/mokly-model/src/versions.rs:15-16`,
  `crates/mokly-model/src/typescript.rs:57`,
  `crates/mokly-model/README.md:10-11` and `:198-199`,
  `packages/frame/src/probe/schema.ts:112`, `:121`, and `:164`, and
  `docs/protocol/mokly-format-versions.md:13`.
- **Reason:** The branch that found it changes the comparison generation, not
  the version module or the frame probe.

- **Source:** Review.
- **Category:** Code structure.
- **Terms:**
  - **Frame probe wire:** the `postMessage` protocol between a host page and
    the frame probe script of a catalogue frame, on the channel
    `mokly-frame-probe`. `@mokly/frame`, under `packages/frame`, owns both
    ends.
  - **Version module:** `crates/mokly-model/src/versions.rs`, which holds
    format numbers of the Rust core as public constants.
- **Background:**
  - `crates/mokly-model/src/versions.rs:15-16` defines
    `pub const FRAME_PROBE_WIRE: u32 = 3;`, with the comment "Frame probe
    message envelope version."
  - The wire version is 5. `packages/frame/src/probe/schema.ts` defines
    `WIRE_VERSION` at line 112 and uses it as the default for `envelope` at
    line 121 and `encodeMessage` at line 164.
    `docs/protocol/mokly-format-versions.md:13` lists the frame probe wire
    envelope as version 5.
  - The dead-code checks of the `git-commit` skill, on 2026-12-02:
    - A search of the repository for `FRAME_PROBE_WIRE` finds only its
      definition.
    - No Rust code imports `versions::*` or `versions::{...}`, so no
      indirect path reaches it. No Rust code reads or writes the wire.
    - `crates/mokly-model/Cargo.toml` sets `publish = false`. But
      `crates/mokly-model/README.md` offers the crate to external receivers
      through a Git dependency, so an outside reader is in doubt.
    - `crates/mokly-model/README.md:10-11` says that the crate owns the
      independent format numbers in `versions`, and lines 198-199 say that
      `src/versions.rs` holds every one. No protocol doc names the constant.
  - On 2026-11-04, commit `7058b0dde` (#286) renamed `INSPECTOR_WIRE`, value
    2, to `FRAME_PROBE_WIRE`, value 3, with wire version 3. Commit
    `6d4f4f6cf` (#488) moved the wire to version 4 on 2026-11-24. Commit
    `30f5f86d7` (#642) moved it to version 5 on 2026-12-02. Both changes
    left the Rust constant at 3.
  - Six other constants of the module have no Rust reader either:
    `NAVIGATION_DISCLOSURE`, `EXPORT_TRANSACTION`, `PROCESS_OWNER`,
    `BROWSER_MODULE_INVENTORY`, `TIMING_RECORD`, and `VERIFICATION_REPORT`.
    Some of them copy numbers that other files write. For example,
    `packages/viewer/src/shell/disclosure_storage.ts:9` writes the
    disclosure key `mokly:nav-disclosure:v4`, and
    `crates/mokly-static/src/reservation.rs:51` writes the transaction
    marker version 2 as a literal. Nobody checked the owner and the value of
    each one.
- **Problem:** `FRAME_PROBE_WIRE` says 3, while the frame probe wire is
  version 5. No code reads the constant, so no test or check sees the
  difference.
- **Impact if no action:** A Rust reader or an external receiver that trusts
  the constant gets the wrong wire version. The next wire change leaves the
  copy behind again.
- **Root question:** Where does the frame probe wire version live, so that
  it cannot disagree with the wire?
- **Options:**
  - **A.** Set `FRAME_PROBE_WIRE` to 5. It then agrees with the format
    inventory and the README. Nothing ties it to `schema.ts`, so a later
    wire change can leave it behind again, as #488 did. Effort: Small.
  - **B.** Delete `FRAME_PROBE_WIRE`, and say in
    `crates/mokly-model/README.md` that `@mokly/frame` owns the frame probe
    wire version. It deletes an exported constant of a crate that external
    receivers use, so the user must approve it. Effort: Small.
  - **C.** Generate `FRAME_PROBE_WIRE` into `@mokly/model`, as
    `cargo xtask generate-types` already writes `VIEWER_DIRECTORY` and
    `GENERATED_DIRECTORY` into
    `packages/model/src/generated/catalogue/Namespace.ts`, from
    `crates/mokly-model/src/namespace.rs:16-20` and
    `crates/mokly-model/src/typescript.rs:57`. Let
    `packages/frame/src/probe/schema.ts` use the generated constant for
    `WIRE_VERSION`. `@mokly/frame` already depends on `@mokly/model`. One
    source then holds the number, and the exported constant stays. The Rust
    core becomes the source of a number that only TypeScript reads. Measure
    the bundle after the import to check the 13,312-byte cap. Effort: Small.
  - **D.** Do B for every constant that no Rust code reads, and state the
    rule in `crates/mokly-model/README.md`: `versions` holds only the
    numbers that the Rust core reads or writes. Delete each copy of a number
    that TypeScript or a script owns. Let each Rust writer read its
    constant, such as `reservation.rs:51` with `EXPORT_TRANSACTION`. It
    deletes six more exported constants of a crate that external receivers
    use, the same risk as B, so the user must approve it. Effort: Medium.
- **Left out:**
  - Change nothing. The wrong number stays in a module whose README says
    that it holds every format number, so it fails the goal.
  - A test that compares the Rust constant with `schema.ts`. It guards one
    copy, and B, C, and D remove the drift without a guard.
- **Wider fix:** D. Each number then has one owner, so no unread copy can
  drift.
- **Previous examples:** None found.
- **Related:**
  - [frame-ready-validator-per-version.md](./frame-ready-validator-per-version.md):
    the same wire version check in `packages/frame/src/probe/schema.ts`. Its
    option A shares the version-aware envelope check, and C here
    gives the current version one source. One branch can do both. Neither
    item waits for the other.
- **Recommendation:** C, in place of the first recommendation B. The
  generator already writes constants, so C keeps the exported constant and
  ties the wire to it at a small cost, with nothing to delete. D protects the
  codebase best, but it deletes exported constants, so it needs the user.
- **Action:** fix after merge, apply C, because it changes the version module
  and the frame probe, which the branch that found it does not change.
