# Output reservation precedes Storybook root validation

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 451 and its check. The check added the sentence of `docs/protocol/mokly-export.md:128-131`.
- **Location:** `crates/mokly-cli/src/static_runtime.rs:86-92`, where the build opens the output admission, `:121-154`, where `prepare` runs the setup and then `expand`, `:207-237`, the `expand` function, which resolves the Storybook roots and calls `protect_roots`, `crates/mokly-cli/src/static_setup.rs:34`, the Git pin, `crates/mokly-cli/src/static_admission.rs:50-64`, where the boundary is built and the transaction opens, `crates/mokly-static/src/location.rs:26-51`, the `Boundary::catalogue` function, `crates/mokly-static/src/reservation.rs:25-66`, the `acquire` function, `crates/mokly-static/src/transaction.rs:35` and `:174`, the `protect_roots` method, `crates/mokly-cli/src/_tests_/static_build/interrupt_tests.rs:44-46`, a test double that implements `protect_roots`, `docs/protocol/mokly-export-safety.md:10-29`, section "Output Ownership And Confinement", and `docs/protocol/mokly-export.md:128-131`, section "Output Transaction".
- **Reason:** Only an output path inside a source directory that Storybook's `main.*` selects meets the bug, and the build still refuses to install there.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Part:** one product of a catalogue, with its own base folder, roots,
    and Storybook folder. A flat configuration is one part. The user chose
    parts on 2026-12-03, option E, "parts as the unit of setup", and moved the
    `storybook` field from each root to the part.
  - **Root from `main.*`:** a root without `dir` in a part that sets
    `storybook`. Its source directories come from the `stories` field of the
    `main.*` of the part's Storybook folder, which Mokly runs in Node. The
    section "Roots From `main.*`" of `docs/protocol/mokly-root-discovery.md`
    states the rule.
  - **Output boundary:** the root directories and the protected inputs that
    the output must not contain and must not be inside.
  - **Output reservation:** the lock directory
    `.mokly-export-reservations/locks/{output}` beside the build destination.
    It keeps a second writer out. The namespace `.mokly-export-reservations`
    holds an `.owner` file and stays after cleanup.
  - **Git pin:** the step that resolves the base commit of the comparison
    through Git.
- **Background:**
  - The section "Output Ownership And Confinement" of
    `docs/protocol/mokly-export-safety.md` requires the build to validate the
    output paths before it creates directories, and again before it replaces
    anything.
  - The same section says that the output must neither contain nor be
    contained by a root directory: the `dir` of a configured root or the
    directory of a root from `main.*`. It also says that a retarget of a link
    ancestor during the build cannot redirect installation.
  - `docs/protocol/mokly-export.md:128-131` says that `build` validates the
    output boundary and the ownership marker, and reserves the output,
    before it resolves Git or renders.
  - The user chose on 2026-11-20 that a sidecar runs `main.*` before
    discovery, only for a root without `dir`. Since option E of 2026-12-03,
    such a root takes the Storybook folder of its part. So only that Node run
    gives the directories of such a root.
  - `Boundary::catalogue` keeps such a root out of the boundary roots, at
    `location.rs:43-48`, because its directories are not known yet.
  - The admission opens at `static_runtime.rs:92`, and it opens the output
    transaction at `crates/mokly-cli/src/static_admission.rs:61`.
    `reservation::acquire` creates the missing parent directories, the
    namespace with `.owner`, and `locks/`, at `reservation.rs:35-49`.
  - The setup then pins the base through Git, at `static_setup.rs:34`, and
    starts the sidecar. Only after that, `expand` reads `main.*` and adds its
    roots to the boundary with `protect_roots`, at `static_runtime.rs:207-237`.
  - On a refusal, `reservation::cleanup`, at `reservation.rs:88-103`, removes
    only the lock directory.
    The namespace and the parent directories stay.
- **Problem:**
  - `build` creates the reservation and its parent directories before it
    reads `main.*`. When Storybook selects `specs` and `--out` names
    `specs/generated/catalogue`, the first check passes. The overlap check
    then runs after those writes.
  - The sentence of `docs/protocol/mokly-export.md:128-131` is also not met:
    the build checks the output against the roots from `main.*` only after
    the Git pin.
  - Commit `2741e4e0a` added roots without `dir`, and no test covers an
    output inside such a root.
- **Impact if no action:** A rejected build can leave `specs/generated` and
  its reservation namespace inside the source tree.
- **Root question:** How can a build reject a destination inside a Storybook
  source root before it writes there?
- **Options:**
  - **A.** Allow early reservations in the protocol, and document the files
    that a rejected build can leave. A also changes the sentence of
    `mokly-export.md:128-131` to say that the check of the roots from
    `main.*` comes after the Git pin. A changes a requirement of the safety
    page, so it needs the user. Effort: Small.
  - **B.** Check the whole boundary before the first write:
    - Run the read-only destination checks first.
    - Start the sidecar and resolve the roots from `main.*` before the
      reservation. Keep the Git pin after the reservation, so the sentence of
      `mokly-export.md:128-131` holds.
    - `main.*` is consumer code, and it can retarget a link ancestor of the
      output. So the read-only check records the identity of the
      destination, and the reservation compares it.
    - Keep the final recheck before installation.
    - Remove `Transaction::protect_roots`, so that roots can join the
      boundary only when the transaction opens. Remove it also from the test
      double at `crates/mokly-cli/src/_tests_/static_build/interrupt_tests.rs:44-46`.
    - Add a regression case with an output inside a root from `main.*`,
      which checks that the build leaves no new directory.
    - Split `crates/mokly-cli/src/static_runtime.rs` into modules when the
      change takes it past 300 lines. It has 269 lines, and
      `cargo xtask rust-file-length-lint` caps Rust files at 300.
    - Effort: Medium.
- **Left out:**
  - Clean up after a refusal. It still writes into a protected root for a
    while. It must also remove the shared namespace, which can race with a
    sibling build.
  - An operating system lock keyed by the output path. It cannot unify case
    or link spellings of one location.
  - Reserve after the Git pin and keep the services in their order. The root
    check would still follow the reservation.
- **Wider fix:** B. Without `protect_roots`, no step after the first write
  can add a root to the boundary. The check of 2026-12-01 added that removal
  to B.
- **Previous examples:** Commit `843ac8bf0` made output validation use the
  same normalized paths as the configuration.
- **Related:**
  - [build-sigterm-exit-delay.md](./build-sigterm-exit-delay.md): the same
    reservation. That item records a reservation that a killed build leaves.
    Neither item waits for the other.
  - [scripts-mode-remaining-copies.md](./scripts-mode-remaining-copies.md)
    and
    [configured-sidecar-storybook-term-unused.md](./configured-sidecar-storybook-term-unused.md):
    the same file. They cite lines of `static_runtime.rs` that move when B
    splits it. The branch that applies B updates those lines.
  - [build-error-static-converted-by-hand.md](./build-error-static-converted-by-hand.md): the same code. Its option D sends the `map_err` call after `protect_roots` at `crates/mokly-cli/src/static_runtime.rs:234` through one helper, `static_result`. B here removes `Transaction::protect_roots`, so that call goes. The change that lands second adapts. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    it records text problems of this item that a later branch fixes. Neither
    item waits for the other.
  - `plans/follow-ups/publish-config-path-checked-late.md`: the same code.
    Its option C checks the configuration path of `publish` in `open`,
    before the reservation at `static_admission.rs:61-64`, and gives `open`
    the Git root. B here also moves a check before the reservation. The
    branch that applies the second fix keeps the check of the first before
    the reservation. Neither item waits for the other.
- **Recommendation:** B. It keeps the source protection rule and the
  existing output lock, and it makes the sentence of `mokly-export.md` true.
- **Action:** fix after merge, apply B, because it is a Medium and Rare
  product bug, and the build already refuses to install into such a root.
- **Done when:** A build that rejects an output inside a root from `main.*`
  writes nothing there, the roots join the boundary only when the
  transaction opens, and the status lines of
  `docs/protocol/mokly-export-safety.md` and `docs/protocol/mokly-export.md`
  no longer name this item.
