# Sidecar start loads Babel before its first answer

- **Severity:** Low. **Effort:** Small (estimate). **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-01, from finding 11 of the performance profile of
  2026-10-27 in the "mokly perf orchistrator" workspace. On 2026-10-27 the
  user answered "ignore for now". Narrowed on 2026-11-21 by
  `calummoore/mokly-sidecar-bundle-tail-mge9`, which made the response
  encoder faster with the same bytes.
- **Location:** `packages/mokly/src/sidecar/export-name-cache.ts:1`,
  `packages/mokly/src/sidecar/pnp-json.ts:3`,
  `packages/mokly/src/sidecar/bundle-runtime-requires.ts:3` to line 4, and
  `packages/mokly/src/sidecar/postcss-context.ts:1` to line 2.
- **Reason:** The user set this finding aside on 2026-10-27, and its gain
  after the later performance work is not measured.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **Sidecar:** the Node process under `packages/mokly/src/sidecar` that
    bundles, evaluates, and renders the JavaScript entries.
  - **`hello`:** the first request that the sidecar pool sends to a new
    sidecar.
  - **Root switch:** a request for another source root, which makes the
    sidecar pool stop one sidecar and start a new one there.
- **Background:**
  - On 2026-10-27, a release build on `examples/basic` measured a sidecar
    `hello` answer after 230 to 290 ms. Imports of the Babel parser and
    traverse took 168 ms of that.
  - Until 2026-11-27, the sidecar process loaded only `@babel/parser` before
    `hello`. Two static imports loaded it:
    - `export-name-cache.ts:1`, which `describe.ts:11` imports. `export-order.ts`
      and `stories.ts` import only its type.
    - `pnp-json.ts:3`, through `sidecar.ts:16`, `session.ts:9`,
      `bundle.ts:35`, `resolution-evidence.ts:21`, `pnp-inputs.ts:16`, and
      `pnp-locations.ts:9`. `pnp-json.ts:13` to line 19 already loads
      `@babel/traverse` lazily, only for a JavaScript-form PnP state.
  - On 2026-11-27, #596 added a third static import chain.
    [`bundle-recipe.ts` at #596](https://github.com/mokly-ai/mokly/blob/c345aa04ad76c0dcfd15e3fe437ff1a3b28c9796/packages/mokly/src/sidecar/bundle-recipe.ts#L6-L7)
    imported `@babel/parser` and `@babel/traverse` for `usesRuntimeRequire`.
    The chain runs through `sidecar.ts:16`, `session.ts:9`, `bundle.ts:23`,
    and `bundle-recipe.ts:14` to the imports in
    `bundle-runtime-requires.ts:3` and line 4. `sidecar.ts:16` loads
    `session.js` with a top-level `await import` before `hello`. So the
    sidecar still loads `@babel/traverse` before `hello`.
  - `postcss-context.ts:1` and line 2 load the parser and traverse only for
    PostCSS work. The forked PostCSS worker reaches them through
    `postcss-worker.ts`, `postcss-loader.ts`, and `postcss-module.ts`. The
    dynamic import at `postcss-resolution.ts:90` (`importPlugin`) also
    reaches them. Neither runs before `hello`. Since
    2026-11-21, Serve prepares the PostCSS worker at startup while the bundle
    loads.
  - To find each Babel load, run `grep -rn '@babel/' packages/mokly/src`. An
    import delays `hello` when a static import chain from `src/sidecar.ts`
    reaches its module.
  - Added 2026-11-21: on `2dd2937f2`, the code of 2026-10-27, only the PostCSS
    paths imported `@babel/traverse`. So the 168 ms of 2026-10-27 may count
    a load that is not on the start path. Since #596 of 2026-11-27, both
    Babel loads are on the start path. Measure again before you choose.
  - To measure the start, run Serve with `--debug-timings`. The
    `sidecar.spawn` span covers the process start through `hello`. The
    `serve.ready` span ends at the listening URL.
  - Serve starts sidecars at startup and on each root switch. On
    2026-10-30, `sidecar.spawn` took 0.24 s before the first bundle of a
    Serve start on a slow machine.
  - The finding of 2026-10-27 also covered the response encoder `jsonText`
    in `json.ts`. On 2026-11-21, the user approved a faster encoder with the
    same bytes, also for negative zero, and the sidecar bundle-tail change
    added it. This item covers only the sidecar start.
- **Problem:** Each sidecar start loads Babel before it can answer.
- **Impact if no action:** Each Serve start and each root switch keep about
  0.2 s of sidecar start time. The user's startup target is about 1 s.
- **Root question:** How does a sidecar answer its first request sooner,
  with the same output?
- **Options:**
  - **A.** Change nothing. Effort: Small.
  - **B.** Load Babel lazily where the sidecar uses it, and start that load
    in the background after `hello`, so it overlaps the first compile.
    `usesRuntimeRequire`, at `bundle-runtime-requires.ts:11`, runs
    synchronously in `measurements.runSync` at `bundle-recipe.ts:68-75`.
    A lazy load there must be synchronous. The `traversal` function at
    `pnp-json.ts:13` uses `createRequire` for a synchronous lazy load.
    Effort: Small (estimate).
- **Left out:**
  - A faster response encoder, because the encoder of 2026-11-21 already
    gives the same bytes faster. The profile's `JSON.stringify` with a
    sorted replacer would also lose negative zero.
  - An early `hello` answer before the whole session load, Babel included.
    Prototypes 1, C0, and E of
    [light-sidecar-entry.md](./light-sidecar-entry.md) found no warm-start
    gain beyond noise, and that experiment closed on 2026-11-22.
  - A faster session load with the Node compile cache, from option F of the
    same record. Nobody measured it, so it can join the options after the
    new measurement.
  - Widen the options after the new measurement, because the later
    performance work changed the start path.
- **Wider fix:** None. The cost is bounded.
- **Previous examples:**
  - `traversal` at `pnp-json.ts:13` to line 19 already loads
    `@babel/traverse` lazily, only for a JavaScript-form PnP state.
  - [light-sidecar-entry.md](./light-sidecar-entry.md) records an earlier
    attempt to move the session load, Babel included, after `hello`.
- **Related:**
  - [serve-sidecar-prestart.md](./serve-sidecar-prestart.md): it removes
    the sidecar start wait of the first background renders.
  - The [bundle cache](../../docs/protocol/mokly-base-cache.md#bundle-entries)
    of compiled JavaScript: it removes the bundle compile, the larger part of
    the startup time, from a warm restart.
  - [light-sidecar-entry.md](./light-sidecar-entry.md): the same cause, a
    session load before `hello` that includes Babel. Its prototypes of an
    early answer found no warm-start gain beyond noise on both fixtures.
  - [marked-request-walk-allocation.md](./marked-request-walk-allocation.md):
    the same code, because its mapped span runs `usesRuntimeRequire`, so a
    lazy Babel load can add to that span.
  - `plans/follow-ups/view-pass-root-split.md`: a weak link. Each root change
    of the view pass starts a new sidecar, and that start is part of the
    2.6 s that one root change costs.
- **Recommendation:** B (estimate). It moves Babel off the startup path
  with no change to output. Measure `hello` and `serve.ready` first, because
  the later performance work changed both.
- **Action:** ask the user, because the user set this finding aside, and no
  option is clearly best before a new measurement.
