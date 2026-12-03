# Skip base renders research (2026-12-03)

This branch is research evidence. It never merges. It holds an
instrumentation patch of Mokly `main` at `56c586ed0` and the scripts that
measured whether a pull request build can skip the base render of a view whose
inputs did not change. The follow-up item
`plans/follow-ups/equal-key-base-views-render.md` on `main` holds the results.

## The instrumentation patch

The patch changes no key and no output. It adds:

- `crates/mokly-graph/src/research_dump.rs`: when `MOKLY_RESEARCH_DUMP` names a
  folder, each dump writes one JSON file there.
- `plan-*.json` from `crates/mokly-graph/src/planning.rs`: every document key
  part of every route of one side.
- `renderkeys-*.json` from `crates/mokly-graph/src/render_preparation.rs`:
  every render input record of one side, and each entry module's closure.
- `environment-*.json` from `crates/mokly-render/src/render_environment.rs`:
  the bundle settings of one side before the digest.
- `fallback-*.json` from `crates/mokly-render/src/graph.rs`: the parts of the
  whole-bundle fallback key and the persistence identity of one side.
- `writebefore-*.json` from `crates/mokly-static/src/comparison_files.rs`: the
  decisions of the before-snapshot writer.
- In `crates/mokly-render/src/fragments.rs`, each `render.fragment` timing span
  carries the sidecar's source root in `side` and the entry path, viewport,
  and colour scheme in `action`.

## The scripts

- `install-mokly.sh MOKLY_WORKTREE CORE_BINARY CONSUMER_REPO`: installs a Mokly
  build over the consumer's `node_modules/@mokly`.
- `run-build.sh LABEL REPO_DIR [args]`: runs one cold
  `mokly build --config mokly.config.json --base 9d94cdcc` in a systemd user
  unit with `MemoryMax=6800M` and `MemorySwapMax=1500M`, a fresh
  `XDG_CACHE_HOME`, and a memory sampler. `run-cmd.sh` runs any `mokly`
  command the same way. `run-env.sh` runs a head-only build with another time
  zone and locale. The paths in these scripts are those of the research
  computer.
- `analyze_keys.py DUMP_DIR HEAD_ROOT`: compares the document key parts of the
  two sides.
- `analyze_render_keys.py DUMP_DIR HEAD_ROOT`: finds the module, resolution,
  and binding records that differ between the sides.
- `phase_renders.py STDERR_LOG HEAD_ROOT` and
  `phase_renders_by_key.py STDERR_LOG DUMP_DIR HEAD_ROOT`: count the sidecar
  renders of a `--debug-timings` log by phase, side, and key class.
- `keys_vs_bytes.py DUMP_DIR HEAD_ROOT OUTPUT_DIR`: joins key equality with the
  `sameDocument` facts of the written entry details.
- `render-probe.cjs`: a `NODE_OPTIONS=--require` preload that counts reads of
  the clock, random values, the environment, the locale, and files by caller,
  into `RESEARCH_PROBE_DIR`.

## Evidence

`evidence/` holds the outputs of the analysis scripts for run 1 and run 2 on
Conductive #709 and for `examples/basic`, the probe summary, the full research
report with its answers and items, the summaries of the options check and of
the item check, the subagent inventory of render inputs, and the research
ledger. The raw dumps and timing logs were too large to keep.

## How to repeat a measurement

1. Build this branch: `cargo build --locked --release --package mokly-cli --bin mokly`,
   then the TypeScript packages in the order `@mokly/ui`, `@mokly/model`,
   `@mokly/frame`, `@mokly/viewer`, and `@mokly/mokly`.
2. Clone the consumer, run `npm ci`, and run `install-mokly.sh`.
3. Run `run-build.sh` with `MOKLY_RESEARCH_DUMP` set and `--debug-timings`.
4. Run the analysis scripts on the dump folder and the `stderr.log` of the
   run.
