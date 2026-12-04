# Fixed heap growth lacks a startup test

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from finding 1 of the review of the branch
  `calummoore/sidecar-heap-growth-follow-up-577u`, the heap growth follow-up
  of #662. The finding check moved it outside the scope. That branch did not
  merge.
- **Location:**
  - `crates/mokly-cli/tests/changes_support/command_profile_tests.rs:84`, the
    CLI launch probe, with its substitute sidecar at line 206.
  - `packages/mokly/src/sidecar.ts:15`, the startup call of
    `configureHeapGrowth`, and line 8, its import.
  - `tests/sidecar_heap_growth.test.ts:12`, the inputs of the Node test of
    `configureHeapGrowth`.
- **Reason:** The gap is on `main` since #662, and the branch whose review
  found it changed no startup code and did not merge.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Sidecar:** a Node process under `packages/mokly/src/sidecar` that
    renders the JavaScript entries of a catalogue for the Rust core.
  - **V8:** the JavaScript engine of Node.
  - **Heap growth factor:** the factor by which V8 raises the heap limit of a
    sidecar after a full garbage collection.
  - **One-shot command:** `mokly build` or `mokly publish`, which run once
    and exit, unlike Serve.
  - **Native launcher:** `NodeFactory` in `crates/mokly-sidecar`, which
    starts each sidecar process of the Rust core with its environment.
- **Background:**
  - Since #662, each sidecar of a one-shot command requests a fixed heap
    growth factor of 1.5. `docs/protocol/mokly-sidecar-memory.md:40-47`
    requires a fixed factor of at most two for `build` and `publish`, when
    the Node of the sidecar supports that setting.
  - `crates/mokly-cli/src/render_runtime.rs:109` calls
    `.with_heap_growth(one_shot)`. So the native launcher of a one-shot
    command sets `MOKLY_HEAP_GROWTH_PERCENT` to `"50"`, the value of
    `HEAP_GROWTH_PERCENT` at
    `crates/mokly-sidecar/src/process_environment.rs:9`. Serve sets no value.
  - `packages/mokly/src/sidecar.ts:15` calls
    `configureHeapGrowth(process.env.MOKLY_HEAP_GROWTH_PERCENT)` before line
    16 loads `Session`. The function, in
    `packages/mokly/src/sidecar/heap_growth.ts`, accepts a whole percent from
    1 to 100. It probes whether Node supports `--heap-growing-percent` at
    that percent, and only then sets that V8 flag.
  - The CLI test `launched_sidecars_receive_their_commands_heap_requests`
    writes its own `dist/sidecar.js`, which only echoes
    `MOKLY_HEAP_GROWTH_PERCENT`. At line 92, it expects
    `(Some("50".into()), None)` for the one-shot pool and the Serve pool.
  - The Node test of `tests/sidecar_heap_growth.test.ts` calls
    `configureHeapGrowth` directly, at line 20, with `"50"` among its inputs
    and a mock probe and setter.
  - `tests/sidecar_closed_parent.test.ts` starts the built sidecar without
    the variable. Tests such as `tests/control_order.test.ts` run a real
    `mokly build`, so their sidecars get the variable, but they check only
    the build output.
  - The Rust tests at
    `crates/mokly-sidecar/src/_tests_/process_environment_tests.rs:111` and
    `crates/mokly-sidecar/tests/process_factory_environment_tests.rs:25` read
    only the environment of a command that never starts. No test checks the
    V8 flag of a running sidecar.
  - `packages/mokly/src/sidecar/heap_growth.ts:2` imports
    `setFlagsFromString` statically. So a test can observe the call only
    through a preload module, for example `--import` in `NODE_OPTIONS`.
    `NodeFactory` passes `NODE_OPTIONS` on to the sidecar.
- **Problem:** The CLI test uses a substitute sidecar that reports the
  environment value `50`. The Node test calls the helper directly with `50`.
  A read of the tests shows that every test still passes when the import at
  `packages/mokly/src/sidecar.ts:8` and the call at line 15 are removed.
- **Impact if no action:** A build can silently use adaptive growth while the
  tests still report that the fixed policy works.
- **Root question:** How can a test prove that a one-shot command applies the
  selected growth policy on supported Node?
- **Options:**
  - **A.** Start the built sidecar with `MOKLY_HEAP_GROWTH_PERCENT=50` in the
    existing Node tests, and observe the flag passed to V8 with a preload
    module. The preload also runs in the watchdog thread of the same process,
    so it must check `isMainThread`. This adds one child process. It does not
    test the handoff from the native launcher. Effort: Small.
  - **B.** Use the native one-shot launcher and the built sidecar in one
    regression test. Observe `--heap-growing-percent=50` at the V8 call with
    a preload module that checks `isMainThread`, as in A.
    `crates/mokly-sidecar/tests/smoke_tests.rs:40-64` already starts the
    built sidecar through `NodeFactory`, so the test can reuse that setup.
    It also covers the variable name across Rust and TypeScript. Effort:
    Medium.
  - **C.** Put the flag on the Node command line of each one-shot sidecar,
    after one support check in `NodeFactory`, and test that command line in
    Rust.
    - `configureHeapGrowth`, its probe in each sidecar, the
      `MOKLY_HEAP_GROWTH_PERCENT` request, and the dynamic import of
      `Session` in `packages/mokly/src/sidecar.ts` go.
    - As `main` stands, this stops each sidecar at startup. The watchdog
      worker of `packages/mokly/src/sidecar/parent-input.ts:14` gets the V8
      options of `process.execArgv`, and Node rejects them with
      `ERR_WORKER_INVALID_EXEC_ARGV`. Two checks on Node 24 reproduced the
      exit before the first request. So C needs the fix of
      `plans/follow-ups/sidecar-watchdog-rejects-v8-flags.md` first.
    - The `fork` at `packages/mokly/src/sidecar/postcss.ts:128` passes the
      flag on to each PostCSS child by default. C must pass an `execArgv`
      without the flag there, so that the PostCSS children keep V8's
      adaptive growth, as they do today. The requirement at
      `docs/protocol/mokly-sidecar-memory.md:40` names only the sidecar.
    - Effort: Medium.
- **Left out:**
  - A change of the helper test alone, such as more percent values, because
    it leaves startup untested.
  - A measure of garbage collection, because it would test V8 and depend on
    the workload.
  - The flag in `NODE_OPTIONS`, because Node rejects it there and exits.
  - A call of `setFlagsFromString` with no support check, because it prints
    an error on a Node without the flag. The protocol asks for no output.
  - A command-line assertion alone, because it can pass while the built
    sidecar stops at startup.
- **Wider fix:** C. It removes the startup call that a change can drop, and a
  Rust test of the command line covers the handoff. It waits for the fix of
  `plans/follow-ups/sidecar-watchdog-rejects-v8-flags.md`.
- **Previous examples:** Three items record the same class, wiring that a
  change can remove while every test still passes:
  `plans/follow-ups/api-worker-pause-wiring-untested.md`,
  `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md`, and
  `plans/follow-ups/projection-hint-forwarding-untested.md`.
- **Related:**
  - [sidecar-watchdog-rejects-v8-flags.md](./sidecar-watchdog-rejects-v8-flags.md):
    the same code. Option C here puts a V8 option on the command line of
    each sidecar, so it needs the fix of that item first.
  - [heap-growth-gains-missed-template.md](./heap-growth-gains-missed-template.md):
    the same code. Its option B sets `HEAP_GROWTH_PERCENT` to `"25"` and
    changes each test that pins `"50"`. A test of this item would pin that
    value too. Neither item waits for the other.
  - [sidecar-file-name-convention.md](./sidecar-file-name-convention.md): the
    same code. Its options B, C, and E rename `heap_growth.ts`, which holds
    the call that this item tests. Neither item waits for the other.
- **Recommendation:** B. It tests the launch path that `build` and `publish`
  use now, and the existing smoke test setup keeps its cost low. C best
  protects the codebase, but it waits for the fix of another item.
- **Action:** fix after merge, apply B, because the gap is on `main` since
  #662, and the branch whose review found it did not merge.
