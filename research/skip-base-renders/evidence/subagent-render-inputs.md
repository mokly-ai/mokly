# Subagent report: reads outside the module closure (2026-12-03)

Read-only investigation of origin/main 56c586ed0 by a fresh Opus max subagent.
Saved verbatim in substance; the orchestrator re-checked rows 1-4, 6, 9, and 14
in the code (see ledger).

## How one render runs

- Core sends one render call: crates/mokly-render/src/fragments.rs:53-69.
- Sidecar calls the renderer, wraps the style collectors, calls
  renderToStaticMarkup: packages/mokly/src/sidecar/render.ts:20-185,
  packages/mokly/src/sidecar/styles.ts:19-173.
- Boundary templates become marker comments: packages/mokly/src/sidecar/markup.ts:17-112.

## What the current key already does

- Head and base share the render cache and the fragment cache when keys are
  equal: crates/mokly-render/src/runtime.rs:161-176,
  crates/mokly-graph/src/session_render.rs:101-105.
- In build, the head renders all views first: crates/mokly-cli/src/build_prepare.rs:57-87.
- Each JavaScript view hashes the complete route list:
  crates/mokly-graph/src/routing_inputs.rs:32, routing_records.rs:39-47.
  Any added, removed, or renamed entry changes every JavaScript view key.
- Modules without their own key use the whole-bundle key, which holds the
  generation id; the id hashes the source root:
  crates/mokly-render/src/graph.rs:149-161, packages/mokly/src/sidecar/bundle-recipe.ts:217-230.

## Inventory

| # | Item | Where | Reaches bytes | Neutralised | In key | Cross-side risk |
|---|---|---|---|---|---|---|
| 1 | styled-components ids and CSS group order | evaluate.ts:15,47-61; bundle-entry.ts:28-32,58-74; styled-ownership.ts:25 | global counter per styled component at module load, whole-bundle load order | No (only the sheet is new per render, styles.ts:47) | No | Actual (not used by Conductive) |
| 2 | Side effects of other entry modules | bundle-entry.ts:58-74; evaluate.ts:15 | each process loads every entry module | No; contract calls it unsupported, docs/protocol/mokly-watch.md:87-92 | No | Actual, author-dependent |
| 3 | State left by earlier renders in one process | evaluate.ts:15 | counters, memo caches, render order, process assignment | No (session, Emotion cache, styled sheet new per render: render-session.ts:13-64, styles.ts:76-88) | No | Actual, author-dependent; varies on one side too |
| 4 | Files and runtime require during a render | evaluate.ts:44-46 | each side reads its own source root | Only declared watch.rules digests: crates/mokly-graph/src/watch_rules.rs:16-112, planning.rs:134-136 | No | Actual where used |
| 5 | tsconfig extends targets, jsconfig.json, config files above the source root | config-inputs.ts:83-133; render_closure.rs:10; resolution-inputs.ts:84-90 | compiled code | Only the render store build identity: docs/protocol/mokly-render-store.md:43-47 | No | Theoretical |
| 6 | Absolute source root (__dirname, __filename, cwd, PWD) | evaluate.ts:59-60; process_factory.rs:110; process_environment.rs:28 | only if output prints a path | No | No | Theoretical |
| 7 | React Native Web style sheet | styles.ts:51-61,153; registry-index.ts:86-101; registry-styles.ts:33-37,77-89 | filtered global sheet | Mostly (class filter; group markers kept) | No | Theoretical |
| 8 | Clock and random values | nothing replaces them | consumer output | No; unsupported (mokly-watch.md:90-92) | No | Theoretical |
| 9 | NODE_ENV, TZ, LANG, LC_*, NODE_OPTIONS | process_environment.rs:12-41; bundle-options.ts:66-111 | React dev/prod, Intl defaults; no `define`, process.env read at run time | Both sides same environment; only PWD differs | No | None in one build; actual for a key stored across processes |
| 10 | mockLink(Definition) at module level | authoring/runtime.ts:106-116 | random token per process | Replaced only in href and data-nav-href: markup.ts:53-64 | Partly | Theoretical |
| 11 | Bundle layout, process id | bundle.ts:189 | function source text, stack lines, pid | keepNames: bundle-options.ts:85-86 | No | Theoretical |
| 12 | Boundary tokens, region ids | boundary-tokens.ts:16-30; render-session.ts:11,18,31 | nothing | tokens become comments (markup.ts:65-80); core renumbers regions (crates/mokly-html/src/normalization.rs:77) | n/a | None |
| 13 | Emotion, useId, Storybook annotations | styles.ts:76-88; render.ts:126-132; stories.ts:37-58 | class names, ids | new Emotion cache per render, hash names | n/a | None |
| 14 | JSX source path | plugins.ts:139-142 | nothing | removed (authoring/components.ts:34), made relative (authoring/usage.ts:21-53), never written (crates/mokly-html/src/serialize.rs:203-231) | n/a | None |
| 15 | CSS Modules class maps, settings paths | render_environment.rs:42-92,111-116; render_preparation.rs:131-133 | class names | Covered; a base with its own install maps to cache: paths and never matches | Yes | None |
| 16 | Core document assembly | crates/mokly-html/src/assembly.rs:12-49; crates/mokly-graph/src/styles.rs:192-216; rendering.rs:54-73 | nothing side-dependent | no side, path, generation id, process data, or time written; no HashMap in the core crates | n/a | None |

## Strongest risks (subagent ranking)

1. Side effects of other entry modules (High): a real change in a setup module that a view does not import stays hidden on the base side.
2. Files and runtime require during a render (High): a file that differs between the sides still gives equal keys.
3. styled-components counters (Medium): adding or removing a styled component renames later ones.
4. Compiler settings outside the key (Medium, rare).
5. State left by earlier renders (Low): output already varies on one side.

## Probes it proposed

1. Runtime preload counting clock, random, env, cwd, fs reads during renders (NODE_OPTIONS reaches the sidecar: runtime.mjs:43-55, process_factory.rs:107-120, process_environment.rs:19-41; PostCSS workers load it too, postcss.ts:134-138).
2. Load-order test with an added entry module that creates a styled component.
3. Render history: --sidecars 1 vs 8, twice each.
4. Fresh base render vs head document for equal keys (separate checkout).
5. Search output for repository path, cache directory, and `mokly-reference-`.
6. Environment sensitivity: NODE_ENV, TZ, LANG.
