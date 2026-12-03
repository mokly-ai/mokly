# Documents can publish files that JavaScript plugins read

- **Severity:** High. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-29, from round 1 of the implementation review of the
  branch `calummoore/storybook-track-h-storybook-setup-on-mc34`, finding 201.
  This item is its wider fix C, which the finding check added, with the case
  at `vite-metadata.ts:55` that the check found outside the scope of that
  review. That branch applied option B of the finding, a direct fix for the
  loaders of Mokly's own plugins. The same day a fresh check found that the
  rule in force already covers this fix, so the item is a fix after merge.
- **Location:** Lines at commit `3d4b495db`:
  - `packages/mokly/src/sidecar/vite-metadata.ts:55-56`, in `viteMetadata`,
    where each file that a plugin reports during a JavaScript transform
    becomes only a reuse and watch input.
  - `crates/mokly-graph/src/graph.rs:176-194`, where each file that a plugin
    reports for a stylesheet joins the sources of the catalogue.
  - `packages/mokly/src/sidecar/storybook-vite-mocks.ts:177-188`, the load
    step of the `storybook:mock-loader` plugin, which reads the bytes of a
    manual mock.
  - The section "Complete Source Inventory" of
    `docs/protocol/mokly-source-protection.md`, which holds the rule in
    force.
  - The section "Inputs And Serve" of
    `docs/protocol/mokly-vite-adapter-inputs.md`, which makes each file that
    a plugin loads or reports a setup input.
  - The section "Stylesheet Transforms" of
    `docs/protocol/mokly-vite-adapter-styles.md`, which makes each file that
    a stylesheet transform reports a protected input.
- **Reason:** B applies the rule in force that every bundler file input is a
  source, but the base branch already has the gap, and B changes the report
  of the sidecar and the inventory of the core outside the diff of the
  review that found it.

- **Source:** Review.
- **Category:** Security.
- **Terms:**
  - **Vite adapter:** The optional compile path that compiles a catalogue's
    JavaScript through the project's own Vite setup.
  - **Source inventory:** The private list of authored inputs that Mokly
    excludes from the public files of a catalogue.
  - **Plugin read:** A file that a plugin of the setup loads with `this.load`
    or reports with `this.addWatchFile` while Vite transforms a module.
  - **Manual mock:** A `__mocks__` file whose code replaces an imported
    module during a Storybook compile.
  - **Protected-target diagnostic:** The build error of a document that
    references a protected file as a public file.
- **Background:**
  - The section "Complete Source Inventory" of
    `docs/protocol/mokly-source-protection.md` says: "Every bundler file
    input is a source regardless of its extension or loader". Its reason is
    that such a file "can change output and must be watched and confined".
    Its only exception for a file that is not enumerated is "A runtime read
    that the bundler cannot enumerate".
  - The section "Referenced Public Assets" of the same page says that a
    referenced protected source fails the build with its referring route.
  - Under the Vite adapter, each plugin read is a setup input. A change to it
    rebuilds and reloads the setup, under the section "Inputs And Serve" of
    `docs/protocol/mokly-vite-adapter-inputs.md`. A report outside the
    source root and the selected dependency roots is skipped with a
    diagnostic event. So Mokly watches and confines each plugin read.
  - For a stylesheet, a file that the transform reports also joins the
    source inventory as a protected input. The core adds it to the sources at
    `crates/mokly-graph/src/graph.rs:176-194`. The decision in the section
    "Stylesheet Transforms" of `docs/protocol/mokly-vite-adapter-styles.md`
    rejected inputs that are only watched, because a document could then
    publish a file that the esbuild path protects.
  - For a JavaScript transform, the sidecar records each plugin read only as
    a reuse and watch input, at `vite-metadata.ts:55-56`. No step adds it to
    the source inventory.
  - The `storybook:mock-loader` plugin is one such plugin. Its load step
    reads the bytes of a manual mock and reports the file for watching. The
    module graph records the id of the mocked module.
  - On 2026-11-29 the review of the branch
    `calummoore/storybook-track-h-storybook-setup-on-mc34` found that a used
    manual mock outside the discovered roots could therefore miss the source
    inventory. That branch fixed it for the loaders of Mokly's own plugins:
    it records the file that supplied the code of each module apart from the
    import identity of the module, and it feeds those files and their
    digests through the source inventory and the static input check.
  - The regression test of that fix references the mock from an HTML `src`
    or `href`. A Markdown link to a source file already joins the inventory,
    so a test with a Markdown link passes without the fix.
  - A third-party plugin of the setup can read another file during a
    JavaScript transform, for example to inline its content in the module.
  - A plugin read is a bundler file input under the rule in force. The
    evidence:
    - A file that a plugin loads with `this.load` goes through the same load
      and transform hooks "as if the module was imported by another module".
      Rolldown 1.2.19, which Vite 8.3.8 uses, documents `this.load` so at
      `node_modules/rolldown/dist/shared/define-config-u93KkixF.d.mts:2427-2431`.
      The section "Module Graph" of `docs/protocol/mokly-vite-adapter.md`
      says that each module that Vite transforms is a module of the graph.
    - A file that a plugin reports with `this.addWatchFile` is a file whose
      changes "will trigger rebuilds", as Rolldown documents at line 2421 of
      the same file. Mokly watches and confines it, which is the reason that
      the rule gives.
    - The bundler enumerates both kinds, because Mokly collects each report.
      So the exception for a runtime read that the bundler cannot enumerate
      does not apply.
    - The adapter already reads the rule so for stylesheets. The inventory
      list of the page names JavaScript plugin reads only through the general
      rule, and no page excludes them.
- **Problem:** A file that a third-party plugin of the setup reads during a
  JavaScript transform never joins the source inventory, unlike a file that a
  stylesheet transform reports. A document can reference such a file from an
  HTML `src` or `href`, and Mokly then delivers its raw bytes as a public
  file. The code at `vite-metadata.ts:55-56` contradicts the rule in force.
- **Impact if no action:** A catalogue can publish the raw source of a file
  whose content a plugin compiled into a module, also in a cloud
  publication.
- **Root question:** How does the source inventory hold every repository file
  whose bytes a Vite compile uses, also when a plugin reads the file under
  the id of another module?
- **Options:**
  - **A.** Keep a plugin read of a JavaScript transform as a watch-only
    input. State in `docs/protocol/mokly-source-protection.md` that only a
    reserved basename or a root glob protects such a file. Cost: the file can
    still become public, and A narrows the rule in force, so it needs the
    user. Effort: Small.
  - **B.** Make each plugin read of a JavaScript transform a protected
    source, as a file that a stylesheet transform reports already is. This
    also covers the manual mocks of the direct fix. A document that
    references such a file then fails the build with the protected-target
    diagnostic, as the rule in force requires. The protocol needs no new
    requirement. Cost: a build that references such a file passes today and
    fails after B. Effort: Medium.
  - **C.** Keep a plugin read of a JavaScript transform out of the source
    inventory, and give a build warning when a document references it. Cost:
    the file still becomes public in a build without `--strict`, the new
    warning fails a `--strict` build, and C narrows the rule in force, so it
    needs the user. Effort: Medium.
- **Left out:** Deny every `__mocks__` directory. The section "One Policy Per
  Compilation" of `docs/protocol/mokly-public-closure.md` rejects a hidden
  path segment and a consumer dependency or package tree by path. It does not
  reject an authored file for a directory name such as `dist` or `coverage`.
  A rule for `__mocks__` adds a new path rule and a new rejection, and it
  covers only one kind of replacement.
- **Wider fix:** B. Each file whose bytes a plugin reads into a module then
  becomes a source, as for stylesheets, so a new plugin cannot open the gap
  again.
- **Previous examples:**
  `plans/follow-ups/source-policy-adds-realpath-aliases.md` records a
  Storybook input whose resolved file escaped the inventory. The manual mock
  case above, which the branch that found this item fixed for Mokly's own
  plugins.
- **Related:**
  - `plans/follow-ups/vite-plugin-report-hook-order.md`: the same report
    collector. It records that the collector sees a report only when its own
    hook runs before the hook that reports. A report that the collector
    misses also misses the protection of B.
  - `plans/follow-ups/vite-static-build-input-evidence.md`: the same plugin
    reads. A file that a plugin reports can change after a static build
    checks its inputs. That item checks the bytes, and B keeps the file
    private.
  - `plans/follow-ups/render-key-input-roles.md`: the same plugin reads in
    `vite-metadata.ts`. Its option C reports the plugin reads of each module
    in a list beside its imports. That list can also carry the sources of B.
  - `plans/follow-ups/storybook-automock-failure-diagnostic.md`: a weak link.
    It changes the transform of the same `storybook:mock-loader` plugin. The
    two fixes change different code.
- **Recommendation:** B. It applies the rule in force and follows the
  decision for stylesheets, so both compile paths and both kinds of transform
  keep the same files private.
- **Action:** fix after merge, apply B, because B applies the rule in force
  that every bundler file input is a source, and the base branch already has
  the gap outside the scope of the review that found it.
