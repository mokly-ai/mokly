# Stylesheet results report the wrong lookup inputs

- **Severity:** High. **Likelihood:** Rare. **Effort:** Large. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-11-25, from round 2 of the implementation review of the
  branch `calummoore/storybook-track-d-finish-nkpi`: a new problem that the
  finding check of finding 138 found. Updated on 2026-11-30 from round 3 of
  the implementation review of the branch
  `calummoore/storybook-track-h-storybook-setup-on-mc34`: the final call of
  finding 403 split that finding. The branch applied its direct fix A in
  commit `6a183eebf`. Its wider fix C, one lookup record for each resolution
  that the bundle and the stylesheet requests share, became option D here and
  the fix of this item. A fresh check of the item on the same day corrected
  its terms, its rules, and its grades, and added the related items.
- **Location:**
  - `packages/mokly/src/sidecar/vite-resolution.ts:50-54`,
    `ViteLookup.updatePaths`, the copy.
  - `packages/mokly/src/sidecar/resolution-inputs.ts:74` and `:91-100`, the
    lookup files and the lookup directories of a request.
  - `packages/mokly/src/sidecar/vite-metadata.ts:44-66`, `viteMetadata`, and
    `packages/mokly/src/sidecar/vite-css-transform.ts:154-162`, the
    stylesheet result.
  - `packages/mokly/src/sidecar/vite-stylesheet-lookup.ts:17-56`,
    `resolveViteStylesheet`, and
    `packages/mokly/src/sidecar/vite-owner-aliases.ts:84-91`, the owner alias
    probe.
  - `packages/mokly/src/sidecar/vite-context.ts:207-222`, the reuse of the
    transformed modules of a setup.
  - `crates/mokly-sidecar/src/results.rs:147`, `ViteCss`, which generates
    `packages/mokly/src/generated/sidecar/ViteCssResult.ts`.
  - `crates/mokly-render/src/vite_stylesheets.rs:162-170`, the mapping into
    the `Stylesheet` struct of `crates/mokly-css/src/vite.rs:15-30`.
  - `crates/mokly-css/src/vite.rs:127`, `crates/mokly-css/src/types.rs:149`,
    `crates/mokly-render/src/stylesheet_record.rs:162-163`,
    `crates/mokly-graph/src/stylesheet_keys.rs:34`, and
    `crates/mokly-render/src/stylesheet_cache.rs:99`, in
    `CachedStylesheets::lookup`, the read evidence, the
    stamp, and the key of a stylesheet.
- **Reason:** The fix changes the lookup records that both sidecar requests
  report and that the core keeps, and it must land with or after the fix of
  `plans/follow-ups/installed-module-watch-paths.md`.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Lookup record:** The files and directories that module resolution
    probed for a request, present or absent. The sidecar reports the files as
    `metadataInputs`, and a bundle result reports the directories as
    `inputDirectories`.
  - **Stylesheet stamp:** The read evidence of a cached stylesheet transform,
    the digest of each file that it read, with its directory listings. The
    core reuses the transform while the stamp matches the files.
  - **Stylesheet key:** The input key of a stylesheet in the render graph, at
    `crates/mokly-graph/src/stylesheet_keys.rs:12-61`. It holds the read
    evidence, so its move makes the stylesheet work run again.
  - **Owner alias:** A `resolve.alias` entry of the Storybook folder that
    owns a workspace package. With several Storybook folders, an import
    inside the package uses it when its specifier names no package.
  - **Serve:** The `mokly serve` command, which watches the inputs and
    refreshes the local catalogue after each change.
- **Background:**
  - Each Vite setup keeps one `ViteLookup` for its requests.
    `ViteLookup.updatePaths` copies every earlier lookup file and directory
    of the setup into the paths of each later request, at
    `packages/mokly/src/sidecar/vite-resolution.ts:50-54`.
  - The metadata of a request lists each lookup file, at
    `packages/mokly/src/sidecar/resolution-inputs.ts:74`. On the stylesheet
    path, each metadata input becomes a resolution file, and each present
    one becomes read evidence, at `crates/mokly-css/src/vite.rs:127`. The
    read evidence enters the stylesheet key, at
    `crates/mokly-graph/src/stylesheet_keys.rs:34`, and the stylesheet stamp,
    at `crates/mokly-render/src/stylesheet_record.rs:163`. The cache checks
    the stamp in `CachedStylesheets::lookup` at
    `crates/mokly-render/src/stylesheet_cache.rs:99`.
  - The lookup directories of a stylesheet do not reach the core:
    - A bundle result reports them as `inputDirectories` and
      `metadataDirectories`, at
      `packages/mokly/src/sidecar/resolution-inputs.ts:91-100`.
    - `viteMetadata` returns them on the stylesheet path too, at
      `packages/mokly/src/sidecar/vite-metadata.ts:44-66`.
    - The stylesheet result reports its lookup files as `metadataInputs`,
      but it has no field for lookup directories, at
      `packages/mokly/src/sidecar/vite-css-transform.ts:154-162`.
    - `ViteCss` at `crates/mokly-sidecar/src/results.rs:147` and the
      `Stylesheet` struct at `crates/mokly-css/src/vite.rs:15-30` have no
      such field either. So the mapping at
      `crates/mokly-render/src/vite_stylesheets.rs:162-170` carries none.
    - The stamp reads directories only from `Bundle.directories`, at
      `crates/mokly-css/src/types.rs:149` and
      `crates/mokly-render/src/stylesheet_record.rs:162`.
  - `resolveViteStylesheet` at
    `packages/mokly/src/sidecar/vite-stylesheet-lookup.ts:17-56` runs the
    resolutions of each stylesheet request. It applies an owner alias first.
  - Two rules name the inputs of a stylesheet:
    - `docs/protocol/mokly-imported-styles-postcss.md:147-149`
      ([Dependency Retention](../../docs/protocol/mokly-imported-styles-postcss.md#dependency-retention):
      "A stylesheet bundle is reused across preparations ...") says that a
      stylesheet bundle is reused while its sources, its assets, each
      reported file, the file list and the file contents of each reported
      directory, and its private read evidence are unchanged. No rule makes
      the lookups of another request an input of a stylesheet.
    - `docs/protocol/mokly-vite-adapter-folder-graphs.md:127-131`
      ([Workspace Package Aliases](../../docs/protocol/mokly-vite-adapter-folder-graphs.md#workspace-package-aliases):
      "For an importer inside the package, a ...") says that
      each directory and `package.json` that the package lookup of an owner
      alias probes, present or absent, is a compile input. It also says that
      a `package.json` input uses the requested path and its state at lookup
      time. A stylesheet does not meet the directory part yet. The status
      line of that page links this item.
  - The copy can be a deliberate cover for Vite's package cache. A later
    request can reuse a package that an earlier request resolved, without a
    new probe of its manifest.
  - A setup also keeps the modules that it transformed across requests. It
    drops the resolutions of changed files, or all of them when a directory
    changes, at `packages/mokly/src/sidecar/vite-context.ts:207-222`. So a
    later request does not resolve the imports of a kept module again.
  - Today the copy also gives Serve a watch of the manifest of an installed
    JavaScript package at its real path, through the stylesheet watch
    mapping. The first manual run of a Serve test on 2026-11-25 rebuilt for
    `installed/node_modules/fixture-native/package.json` in this way.
    `plans/follow-ups/installed-module-watch-paths.md` records that the
    JavaScript watch inputs of installed modules lack such a mapping.
  - The owner alias check asks whether Node package lookup finds a package
    for the specifier. `hasInstalledPackage` in
    `packages/mokly/src/sidecar/vite-owner-aliases.ts:69-95` records each
    candidate package directory and its parent as lookup directories, at
    lines 84 and 85. Before commit `6a183eebf` of 2026-11-30, it recorded no
    lookup file. So a stylesheet that an owner alias resolved did not report
    the manifest that decided the alias. When that package appeared later,
    the stylesheet cache could reuse the old result.
  - Commit `6a183eebf` made the probe report each probed `package.json`, also
    an absent one, as a metadata input of the request, through
    `lookupFiles`. Commit `480162b2a` of the same day moved these manifests
    out of `lookupFiles` into their own map, `ViteLookup.ownerAliasManifests`,
    at `packages/mokly/src/sidecar/vite-resolution.ts:41`:
    - The probe records each manifest at the requested path, not at the
      target of a link, with its digest, or `null` when it is absent, at the
      time of the lookup, at lines 86 to 91 of `vite-owner-aliases.ts`. A
      later probe of the same path that reads another digest fails the
      request.
    - `viteMetadata` adds each record to the metadata inputs of the request,
      at `packages/mokly/src/sidecar/vite-metadata.ts:61-65`. A bundle reads
      each recorded path again before it builds its recipe, at
      `packages/mokly/src/sidecar/vite-compiler.ts:97-98`. A stylesheet reads
      each metadata input again at the end of its transform, at
      `packages/mokly/src/sidecar/vite-css-transform.ts:141-146`. A changed
      file fails the request with "changed during Vite compilation".
    - `updatePaths` does not copy these records. A bundle request starts from
      the records of the last bundle of its setup, because a cached
      JavaScript transform can keep an owner alias with no new lookup. A
      stylesheet request starts with no records. Both rules are at
      `packages/mokly/src/sidecar/vite-context.ts:198-201`.
    - The tests of `tests/sidecar_vite_folder_graph_aliases.test.ts` cover an
      absent manifest, a package link whose target stays, and a manifest that
      appears during a stylesheet transform or a bundle compile.
  - The other package probes record the manifest in `lookupFiles` beside the
    directories, at `packages/mokly/src/sidecar/vite-lookup-paths.ts:24-26`
    and `packages/mokly/src/sidecar/package-directory.ts:112-114`.
- **Problem:** A Vite stylesheet result reports the lookups of earlier
  JavaScript requests, such as
  `node_modules/.mokly-roots/1/fixture-native/package.json`, so an edit of a
  manifest that only JavaScript uses moves the stylesheet key and the stamp.
  The key then depends on the requests that the worker served before. A
  stylesheet result also drops the lookup directories of its own
  resolutions, so its stamp misses a change that only a directory listing
  shows.
- **Impact if no action:** Serve and comparisons transform stylesheets again
  after edits that cannot change them, and two workers can give different
  keys for equal inputs, so reuse misses. When a directory listing alone
  decides a stylesheet resolution, Serve can keep an old stylesheet after
  its import target changes. Each new probe that reports only a part of its
  lookups adds a case that the fix must then cover.
- **Root question:** How does each Vite request, JavaScript or stylesheet,
  report the lookups that its own resolutions depend on, also when Vite's
  package cache serves a package that an earlier request resolved?
- **Options:**
  - **A.** Keep a lookup record for each resolved package directory. Each
    request adds the record of each package that it resolves, also when
    Vite's package cache serves the package. Stop the copy in `updatePaths`.
    Test that the stylesheet key and the stamp ignore an edit of a manifest
    that only JavaScript reads, and that they move for a manifest that the
    stylesheet's own resolution reads. Cost: it removes the Serve watch of
    the manifest of an installed JavaScript package that the copy gives
    today, and it leaves the lookup directories that a stylesheet result
    drops. Effort: Medium.
  - **B.** Keep the copy for JavaScript requests. Give each stylesheet
    request only the lookups of its own transform and of the packages that
    its imports resolve. Cost: the JavaScript keys still depend on the
    earlier requests of the worker, and the dropped lookup directories stay.
    Effort: Medium.
  - **C.** Clear Vite's package cache before each request, and stop the copy
    in `updatePaths`, so that each request probes again and records its own
    lookups. Cost: each request reads every manifest again, and the imports
    of a module that the setup keeps still skip their resolutions. Like A,
    it removes the Serve watch of an installed manifest, and it leaves the
    dropped lookup directories. Effort: Small.
  - **D.** Give each Vite resolution one record of the files and the
    directories that it probed, present or absent. Effort: Large.
    - The bundle request and the stylesheet request both report the records
      of their own resolutions, also when Vite's package cache or a kept
      module serves a resolution again.
    - The stylesheet result, `ViteCss`, the `Stylesheet` struct, and its
      mapping carry the directories. The core puts them into the stylesheet
      stamp and the watch of Serve, as for a bundle.
    - Stop the copy in `updatePaths`.
    - Test that the stylesheet key and the stamp ignore an edit of a
      manifest that only JavaScript reads. Test that a stylesheet result
      reports the directories that its own resolution probed.
    - Cost: it changes how both requests account for cached lookups, in the
      sidecar and in the core.
- **Left out:**
  - Keep the copy, and state it as an over-approximation. It gives a
    stylesheet the inputs of other requests, against the reuse rule of
    `docs/protocol/mokly-imported-styles-postcss.md:147-149`
    ([Dependency Retention](../../docs/protocol/mokly-imported-styles-postcss.md#dependency-retention):
    "A stylesheet bundle is reused across preparations ..."), and two
    workers then give different keys for equal inputs.
  - Report the lookup directories in the stylesheet result only. Each
    stylesheet key then still holds the lookups of earlier JavaScript
    requests, so it fails the goal. D also reports the directories.
  - One helper for every package probe, which records the manifest, also
    when it is absent, and the candidate and parent directories. It covers
    only package probes, and D replaces it.
  - Clear the stylesheet cache after known writes. A package can appear
    outside the watch inputs, so no write is known.
- **Wider fix:** D. One record for each resolution gives both requests the
  same lookups for the same resolutions, whatever the worker served before.
  So no probe can again report only a part of its lookups to one request.
- **Previous examples:**
  - Commit `6a183eebf`, on 2026-11-30: the owner alias probe recorded its
    directories but not the probed manifest, so a stylesheet did not report
    the manifest that decided its owner alias.
  - Before commit `a9859a574`, pull request #413 of 2026-11-20, an unchanged
    importer on the esbuild path could reuse a stale package index after a
    preferred sibling file appeared, because bundle reuse did not observe the
    folder mappings of the package. It is the same class: a reuse check that
    misses a lookup that decides a resolution.
- **Related:**
  - `plans/follow-ups/installed-module-watch-paths.md`: work that depends on
    the order. The copy gives Serve a watch of the manifest of an installed
    JavaScript package today. A, C, and D remove that watch, so land the fix
    with or after the JavaScript watch mapping of that item.
  - `plans/follow-ups/workspace-import-resolution-record.md`: shared wider
    fix. The Vite part of its option C keeps, for each lookup, the files that
    it read or found absent, with the owner of the lookup. It derives the
    reuse check and the Serve watch from those records. That is D here for
    files, so build D as a part of that record. The items stay apart,
    because D also carries the lookup directories that a stylesheet result
    drops, and that item covers the other facts of each workspace import.
  - `plans/follow-ups/vite-base-workspace-export.md`: same code. Its fix
    records each `package.json` that it reads as a lookup input. When D lands
    first, that fix adds those files to the record of each resolution.
  - `plans/follow-ups/vite-config-request-kind.md`: same code. Its option A
    keeps the module paths of the Vite config apart from the swap in
    `ViteLookup.updatePaths`. D here removes the copy of lookups in that
    function, so the lookups of the config must then stay with the setup.
  - `plans/follow-ups/vite-static-build-input-evidence.md`: same code, the
    loop at `crates/mokly-css/src/vite.rs:127`. Its option D drops absent
    candidates and directory lists from the evidence of a static build. D
    here adds the lookup directories of a stylesheet to its stamp and its
    watch. Give the two changes one design.
  - `plans/follow-ups/standalone-css-misses-single-folder-probe.md`: the
    same class. A stylesheet record of one Storybook folder candidate holds
    no folder probe, so Serve misses the change of that folder. Neither item
    waits for the other.
  - `plans/follow-ups/stylesheet-key-unread-settings.md`: the same class. A
    stylesheet record holds inputs that the compiler does not read, so reuse
    misses. Both items change what `CachedStylesheets::lookup` in
    `crates/mokly-render/src/stylesheet_cache.rs` compares.
  - `plans/follow-ups/vite-setup-read-time-evidence.md`: the same kind of
    record. Its option C derives the metadata inputs of a setup from one read
    record, and D here derives the lookups of each request from one record
    for each resolution. Give the two records one design.
  - `plans/follow-ups/marked-paths-render-metadata.md`: same code,
    `packages/mokly/src/sidecar/resolution-inputs.ts`, which turns lookup
    files into metadata inputs. That item decides which candidate manifests
    of a marked compile enter them. Each item can merge alone.
  - `plans/follow-ups/vite-standalone-stylesheet-evidence-by-setup.md`: the
    same result type, `ViteCssResult`. Its option E adds a field for the
    inputs of other setups and returns the selected folder. Give the new
    fields of both items one shape. Neither item waits for the other.
- **Recommendation:** D, changed from A on 2026-11-30. One record for each
  resolution covers the lookups that a stylesheet copies from earlier
  requests and the lookup directories that it drops, for both requests.
- **Action:** fix after merge, apply D, because D, the wider fix split off a
  fixed finding, changes the lookup records of both sidecar requests and of
  the core beyond the diff that found it, and it must follow the JavaScript
  watch mapping of `plans/follow-ups/installed-module-watch-paths.md`.
- **Done when:** A stylesheet result reports the lookup directories of its
  own resolutions, no request reports the lookups of an earlier request, and
  tests show both. The status line of
  `docs/protocol/mokly-vite-adapter-folder-graphs.md` then has no sentence on
  the directories of a stylesheet.
