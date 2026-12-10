# Sidecar watchdog rejects V8 flags of its command line

- **Severity:** High. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from the check of finding 12 in round 3 of the review
  of the branch `calummoore/conductive-captures-at-full-cpu-75ve`, the
  docs-only pull request #669. The check found it while it reproduced that
  finding.
- **Location:** `packages/mokly/src/sidecar/parent-input.ts:12-15`, the
  `Worker` options of `parentInput`. `packages/mokly/src/sidecar.ts:56` and
  `packages/mokly/src/sidecar/postcss-worker.ts:66` call `parentInput`.
- **Reason:** That pull request changes only follow-up items, and the problem
  is on `main`.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Sidecar:** a Node process under `packages/mokly/src/sidecar` that
    renders the JavaScript entries of a catalogue for the Rust core.
  - **Parent watchdog:** the worker thread of
    `packages/mokly/src/sidecar/parent-watchdog.ts` that owns standard input,
    so that end of input or parent death stops a render.
  - **V8 option:** a Node command-line option that V8 reads, such as
    `--max-old-space-size=4096` or `--heap-growing-percent=50`.
- **Background:**
  - `parentInput` starts the parent watchdog with
    `execArgv: process.execArgv.filter((arg) => !arg.startsWith("--input-type"))`.
    So the worker gets every other Node option of the command line.
  - The sidecar entry calls `parentInput` at
    `packages/mokly/src/sidecar.ts:56`. Each PostCSS child calls it at
    `packages/mokly/src/sidecar/postcss-worker.ts:66`. The `fork` at
    `packages/mokly/src/sidecar/postcss.ts:128` passes `process.execArgv` to
    each PostCSS child by default.
  - Node rejects a V8 option in the given `execArgv` of a worker with
    `ERR_WORKER_INVALID_EXEC_ARGV`. When `execArgv` is not given, the worker
    inherits the options of the process, and an inherited V8 option starts
    it.
  - On 2026-12-02 on Node 24.21.0,
    `printf '' | node --max-old-space-size=4096 packages/mokly/dist/sidecar.js`
    exited with 1 and that error. The same run without the option exited
    with 0. Standard input must be a pipe: with `/dev/null` the sidecar fails
    for another reason. `--heap-growing-percent=50` and the built PostCSS
    worker failed in the same way.
  - `NodeFactory` starts the selected Node executable with only the entry.
    `crates/mokly-cli/src/render_runtime.rs:112` takes that selection from
    `selected` at `crates/mokly-compare/src/node_executable.rs:15-18`: the
    value of `MOKLY_NODE_EXECUTABLE`, or else `node`. `NodeFactory` resolves
    it at each start, at `crates/mokly-sidecar/src/process_factory.rs:113-121`,
    as a path or as a name on the absolute entries of `PATH`. A Node that it
    does not find leaves the sidecar unavailable.
  - `docs/protocol/mokly-sidecar-memory.md:58-60` and
    `crates/mokly-sidecar/README.md:415-416` already ask a direct native run
    to set `MOKLY_NODE_EXECUTABLE` to the real Node binary when `PATH`
    supplies a launcher.
  - The npm shim sets `MOKLY_NODE_EXECUTABLE` to its own real
    `process.execPath` at `packages/mokly/src/runtime.mjs:51`, and the cloud
    runs the shim. So only a direct native run meets the problem, when its
    selected executable is a wrapper that adds a V8 option. An override that
    names the real Node avoids it. A V8 option in `NODE_OPTIONS` does not
    reach `process.execArgv`, so it does not cause it.
  - No test starts the watchdog from the sources.
    `tests/sidecar_parent.test.ts:14` loads it from `dist`, and starts it
    with `--input-type=module`, the one option that the filter removes.
    `tests/sidecar_closed_parent.test.ts:80` and
    `tests/helpers/prepared_session.ts:25` already pass `execArgv: []` to
    their own workers and forks.
- **Problem:** A V8 option on the Node command line of a sidecar or a PostCSS
  child stops that process before its first request. A check reproduced it
  with the built sidecar of `main`.
- **Impact if no action:** A user who runs the native binary directly, with a
  selected Node executable that adds a V8 option, cannot build, publish, or
  serve a catalogue that starts sidecars. HTML, YAML, and Markdown alone start no sidecar. The start rules in `docs/protocol/mokly-sidecar-pool.md:8-18` ([Sidecar Pool](../../docs/protocol/mokly-sidecar-pool.md#sidecar-pool): "A sidecar starts when the catalogue uses ...") list each input that starts one.
- **Root question:** Which Node options must `parentInput` pass to the parent
  watchdog, so that a V8 option of the command line cannot stop the process?
- **Options:**
  - **A.** Drop each V8 option from the `execArgv` of the watchdog, and keep
    the other Node options. Cost: Node has no API that tells a V8 option.
    `process.allowedNodeEnvironmentFlags` holds `--max-old-space-size` but
    not `--heap-growing-percent`, so the filter needs a list of its own.
    Effort: Small.
  - **B.** Start the watchdog with `execArgv: []`, and remove the
    `--input-type` filter. The watchdog reads standard input and watches the
    parent process, and no test starts it from the sources. So it needs no
    inherited option. Add a
    test that starts the built sidecar with a V8 option on its command line.
    Effort: Small.
  - **C.** Leave out `execArgv`, so that the worker inherits the options of
    the process. Cost: the inherited `--input-type` stops the worker with
    `ERR_INPUT_TYPE_NOT_ALLOWED`, so `tests/sidecar_parent.test.ts` must start
    its process in another way. Effort: Small.
- **Left out:** A filter in each caller, because both callers share
  `parentInput`, and one change there covers both.
- **Wider fix:** None. The class has one member, `parent-input.ts:12`.
- **Previous examples:** The `--input-type` filter of commit `f64097b65`, on
  2026-10-16, fixed an earlier case of the same class. Node rejects that
  option in a worker with `ERR_INPUT_TYPE_NOT_ALLOWED`.
- **Related:**
  - [sidecar-heap-growth-startup-untested.md](./sidecar-heap-growth-startup-untested.md):
    the same code. Its option C puts a V8 option on the command line of each
    sidecar, so it needs the fix of this item first.
  - [package-report-parent-watchdog.md](./package-report-parent-watchdog.md):
    the same code. It asks the release check to require the built watchdog
    file that `parentInput` starts.
  - Cal's answer of 2026-12-08 to the deleted item `program-lookups-search-relative-entries.md`, option G: every start of a program by name in Mokly finds the program through `mokly_platform::programs`, only on the absolute entries of `PATH`, and the render runtime has no fallback to the bare name `node`. A weak link, the same selection of `node` in
    `crates/mokly-cli/src/render_runtime.rs`. A wrapper that adds a V8
    option still starts when an absolute entry of `PATH` holds it as `node`.
  - The plan orchestrator's call of 2026-12-08 on the deleted item `connect-start-loads-work-tree-code.md`, option G, a design call that Cal can reverse, under his rule of 2026-12-08 that a question about work not yet on `origin/main` is a fix or a design call, not a question for him: the program that starts `connect` starts it from a folder outside the work tree with an absolute `--config`, passes only absolute `PATH`, `LD_` and `DYLD_` entries, none inside the work tree, and a branch sandbox starts it right after the clone, before the install; the section "Secrets" of `docs/protocol/mokly-connect.md` states these start rules. A weak link, the same environment of `packages/mokly/src/runtime.mjs:43-56`: option C of that item, which changed it, was not chosen, so that environment stays as it is.
- **Recommendation:** B. It needs no list of V8 options, and the watchdog uses
  no option that the process gets.
- **Action:** fix after merge, apply B, because the pull request that found it
  changes only follow-up items.
