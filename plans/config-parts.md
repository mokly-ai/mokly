# Configuration parts

Status: Active. On branch `calummoore/mokly-config-parts-jx9q`, no pull request yet. The user answered Decisions 1, 2, 8, and 9 on 2026-12-04, Decision 7 on 2026-12-05, and Decisions 3, 4, 5, 6, and 13 on 2026-12-06. No decision waits for the user. Answer A of Decision 7 withdrew Decisions 10, 11, and 12. The pull request that completes the work deletes this plan, as the `plans` skill says.

This repository has two Mokly catalogues. The cloud catalogue uses
`mokly.config.json` at the repository root, with its sources under
`docs/mockups`. The Mokly catalogue uses `examples/basic/mokly.config.json`.
Each catalogue needs its own renderer, PostCSS module, and stylesheet rules.
A configuration holds one of each today, so one Browse cannot show both
catalogues. This change adds parts: one configuration lists several parts, and
each part has its own setup. A configuration with one product keeps its flat
shape.

User decision, 2026-12-03, Cal: option E, "parts as the unit of setup".

- A part has a base folder. Every path of the part resolves from it, also the
  stylesheet paths that its components declare.
- A part has its renderer, PostCSS module, stylesheet rules, Storybook folder,
  and roots. The top level keeps only the settings for the whole catalogue.
- A simple configuration keeps the flat shape, which is one part. A
  configuration with several products lists them under `parts`.
- A configuration with both shapes fails with `config-invalid`. The user
  accepted this new error with option E.
- The per-root `storybook` field moves to the part. The goal of Storybook
  decision 9 stays: each Storybook of a monorepo keeps its own preview.
- The rule that a root without a Storybook folder uses the first root that
  names one goes, because each part has its own setup. The option text names
  that rule at `docs/protocol/mokly-vite-adapter-folder-graphs.md:38`, `:45`,
  and `:55`: for entries, for stylesheets that no graph imports, and for
  React.
- The project has no users, so a breaking configuration change is acceptable.
- The user rejected option A, a third configuration with a path-routing
  renderer, and option B, a root configuration with copied rules and a
  path-routing renderer. The user also rejected option C, one configuration
  that includes other configuration files, and option D, per-root override
  fields next to the top-level fields.

User decisions of 2026-12-04, 2026-12-05, and 2026-12-06, Cal. The
**Answer** of each decision under "Decisions" gives the answer in full.

- [Decision 1](#1-checks-of-the-new-parts-field): E. An empty `parts` and a
  part `dir` that is not an existing directory fail with `config-invalid`. One
  directory check serves `roots[].dir`, `parts[].dir`, and the Storybook
  folder.
- [Decision 2](#2-default-storybook-folder-of-a-part): A. A part without
  `storybook` uses `.storybook` in its base folder, when that folder exists.
- [Decision 3](#3-renderer-stylesheet-of-a-story-document): B, on 2026-12-06,
  against the recommendation D. A story document links the stylesheet of its
  own part's renderer, from its own part's graph, also under several graphs.
  The user's reason: CSS that a renderer imports is expected on every page of
  the part, and the shipped guide tells authors to import shared CSS from the
  renderer.
- [Decision 4](#4-setup-of-a-stylesheet-that-another-part-holds): A, on
  2026-12-06. Linking parts first. Among several linking parts, the deepest
  root decides, then the deepest setup root, then the first linking part.
- [Decision 5](#5-which-setup-a-call-of-the-optional-file-builds): C, on
  2026-12-06. Each call of the optional file gets `setupFolder`, the folder
  whose Vite config `app()` loads (C47).
- [Decision 6](#6-an-html-only-part-loses-its-renderer-css-under-vite): E, on
  2026-12-06. A graph bundles a copy of a part's renderer stylesheet exactly
  when a document links that copy. A screen or component document without
  React content links the copy of its own part's graph. With answer B of
  Decision 3, the CSS that a part's renderer imports goes on every screen,
  component, and story document of that part, built by the part's own setup.
- [Decision 7](#7-the-compiler-of-each-part): A, on 2026-12-05. `vite` stays a
  top-level, catalogue-wide field, and one compiler serves every part of a
  side. On 2026-12-04 the user chose B, a compiler for each part, and the user
  changed the answer after a comparison with Storybook. Answer B of Decision 13
  names the field `compiler`.
- [Decision 8](#8-other-fields-of-the-part): A. No other field moves.
  `moduleResolution`, `instanceNameProps`, `colorSchemes`, `review`, and
  `watch` stay at the top level. `vite.config` follows `vite`, so it stays at
  the top level under answer A of Decision 7. Under answer B of Decision 13, it
  is `compiler.config`.
- [Decision 9](#9-the-name-of-the-unit): A. The name stays `parts`. The docs
  reword each ordinary use of "part" that reads as the term.
- [Decision 13](#13-a-generic-field-for-the-compiler): B, on 2026-12-06. One
  top-level field, `compiler`, holds a compiler name or an object with `name`
  and the options of that compiler. Without the field, Mokly uses its own
  compiler, `"mokly"`. The `vite` field goes with no alias.

Outside the scope: the merge of the two catalogues into one configuration,
which the parent workspace does after this change merges. Also outside: the
parent workspace's open item 2, which Mokly screens the combined catalogue
shows, its item 3, a strict build of the combined catalogue in the gate, and a
part filter. This change edits `mokly.config.json`,
`examples/basic/mokly.config.json`, `docs/mockups`, and `apps/mockups` only
where a moved `storybook` field or a test fixture forces it.

Contract owners:

- The new configuration parts page,
  `docs/protocol/mokly-configuration-parts.md`, which Milestone 1 adds.
- The [configuration](../docs/protocol/mokly-configuration.md),
  [root discovery](../docs/protocol/mokly-root-discovery.md),
  [paths](../docs/protocol/mokly-paths.md),
  [component stylesheets](../docs/protocol/mokly-component-stylesheets.md), and
  [imported CSS configuration](../docs/protocol/mokly-configuration-imported-styles.md)
  pages.
- The [rendering](../docs/protocol/mokly-rendering.md),
  [imported stylesheet](../docs/protocol/mokly-imported-styles.md),
  [Storybook](../docs/protocol/mokly-storybook.md),
  [Vite adapter](../docs/protocol/mokly-vite-adapter.md),
  [folder graph](../docs/protocol/mokly-vite-adapter-folder-graphs.md),
  [sidecar](../docs/protocol/mokly-sidecar.md),
  [watch](../docs/protocol/mokly-watch.md), and
  [base preparation](../docs/protocol/mokly-base-preparation.md) pages.
- The pages that Milestone 2 split from them:
  [renderer stylesheets](../docs/protocol/mokly-renderer-stylesheets.md),
  [routes of later graphs](../docs/protocol/mokly-imported-styles-graph-routes.md),
  [prepared contexts](../docs/protocol/mokly-sidecar-postcss-preparation.md),
  [Vite adapter setups](../docs/protocol/mokly-vite-adapter-setups.md),
  [values across graphs](../docs/protocol/mokly-vite-adapter-graph-values.md),
  [fragment markers](../docs/protocol/mokly-sidecar-fragments.md),
  [kept base release](../docs/protocol/mokly-kept-base-release.md), and, from
  the answers of 2026-12-06,
  [compiler configuration](../docs/protocol/mokly-configuration-compiler.md).
- The [catalogue](../crates/mokly-catalogue/README.md),
  [graph](../crates/mokly-graph/README.md),
  [render](../crates/mokly-render/README.md),
  [CSS](../crates/mokly-css/README.md),
  [sidecar crate](../crates/mokly-sidecar/README.md),
  [CLI](../crates/mokly-cli/README.md),
  [sidecar](../packages/mokly/src/sidecar/README.md), and
  [package](../packages/mokly/README.md) READMEs.

Replaced ways:

- The authored `roots[].storybook` field → the part's `storybook` field, at the
  top level of the flat shape. Moved and deleted in Milestone 4. Consumers:
  - The schema, and `RootConfig.storybook` with the code that reads it in
    `crates/mokly-catalogue/src`: `config_types.rs`, `config.rs`,
    `config_paths.rs`, `config_validation.rs`, `storybook_links.rs`, and
    `storybook_roots.rs`.
  - The messages with `roots[{n}].storybook`: `config_paths.rs:50`,
    `discovery_walk.rs:142`, and `storybook_links.rs:66`.
  - The type in `packages/mokly/src/authoring/config.ts`.
  - The 23 Node test files and 25 Rust test files that Milestone 4 lists.
  - The pages of Milestones 1, 2, and 13, and 5 follow-up items.
- The copy of the Storybook folder on each resolved root
  (`ResolvedRoot.storybook`) and the folder maps of the `bundle` request
  (`storybookFolders`, `viteInputs.entryFolders`, `viteInputs.storybookFolders`)
  → the part's Storybook folder and base folder, and each file's part.
  Consumers: `crates/mokly-catalogue/src/{config_types,config_warnings,discovery}.rs`,
  `crates/mokly-graph/src/{render_inputs,render_preparation}.rs`,
  `crates/mokly-render/src/{bundle,bundle_inputs,graph,vite_stylesheets}.rs`,
  `packages/mokly/src/sidecar/{storybook-folders,storybook-main,vite-entries,vite-project-config,vite-context,bundle-recipe}.ts`,
  and 21 Node test files. Converter from Milestone 4. Moved in Milestones 4,
  10, and 11. Deleted in Milestone 11.
- The first-root rules of the Vite adapter, for entries, for stylesheets that
  no graph imports, with the location steps of the latter, and for React →
  each part's own setup, the owner part of answer A of Decision 4, and the
  first part. Moved in Milestones 4, 10, and 11. Deleted in Milestone 10 for
  entries and React, and in Milestone 11 for stylesheets. Consumers:
  - `packages/mokly/src/sidecar/vite-entries.ts:32-34`,
    `vite-project-config.ts:40-66`, and `vite-contexts.ts:52-75`.
  - `crates/mokly-render/src/vite_stylesheets.rs:44-86` and
    `TransformViteCssParams.rootStorybookFolder`.
  - The Vite tests that rely on the first folder, such as
    `tests/storybook_stylesheet_setups.test.ts`.
  - The folder graph page, `docs/guides/authoring/storybook.md:107-115`,
    `docs/guides/authoring/vite.md:48-50` and `:67`, and
    `packages/mokly/README.md:129-131`.
- One renderer (`ResolvedConfig::renderer()`, `ResolvedModules.renderer`, the
  request field `renderer`) → the renderer of each part. Consumers:
  `crates/mokly-catalogue/src/{config_paths,prepare_definitions}.rs`,
  `crates/mokly-graph/src/{config_key,render_inputs,styles,stylesheet_routes}.rs`,
  `crates/mokly-render/src/{bundle_inputs,graph,definitions,stylesheets,bundle_style_roots,vite_folder_graphs}.rs`,
  `crates/mokly-cli/src/changes_base_sources.rs`, the sidecar files that read
  `params.renderer` or a graph's renderer state, and about 60 Node test files
  and 36 Rust test files that build a `bundle` request. Converter from
  Milestone 3. Moved in Milestones 6, 7, and 8. Deleted in Milestone 6 for the
  request field and in Milestone 8 for the core.
- One PostCSS module (`ResolvedConfig::postcss()`, `ResolvedModules.postcss`,
  the one module of the `PostCss` service, one prepared module for each
  context) → the module of each stylesheet's owner part. Consumers:
  `crates/mokly-catalogue/src/{config_postcss,config_inputs,config_warnings}.rs`,
  `crates/mokly-graph/src/config_key.rs`,
  `crates/mokly-render/src/{bundle,graph,stylesheets,postcss,leases}.rs`,
  `crates/mokly-cli/src/changes_base_sources.rs`,
  `crates/mokly-sidecar/src/postcss_preparation.rs`, and
  `packages/mokly/src/sidecar/postcss.ts`. Converter from Milestone 3. Moved
  and deleted in Milestone 9.
- One list of stylesheet rules for every entry → the rules of each part for
  its own entries. Consumers:
  `crates/mokly-catalogue/src/{config_inputs,config_validation,config_warnings}.rs`,
  `crates/mokly-graph/src/{styles,document_composition}.rs`, and
  `crates/mokly-render/src/declarations.rs`. Converter from Milestone 3. Moved
  and deleted in Milestone 5.
- The configuration directory as the base of part paths (`local_path` and
  `repository_path` of `ResolvedConfig`) → the base folder of the part.
  Consumers: `crates/mokly-catalogue/src/{config,config_inputs,config_postcss,config_paths}.rs`,
  `crates/mokly-graph/src/styles.rs`, and
  `crates/mokly-render/src/{declarations,bundle_styles}.rs`. Top-level paths
  keep the configuration directory. Moved and deleted in Milestone 3.
- The default Storybook folder `.storybook` in the repository root →
  `.storybook` in the part's base folder, under answer A of Decision 2.
  Consumers: `crates/mokly-catalogue/src/config.rs:164`,
  `crates/mokly-graph/src/render_preparation.rs:52-57`,
  `packages/mokly/src/sidecar/storybook-folders.ts:27-29`, and
  `vite-project-config.ts:24-27`. Moved in Milestone 4 for the core and in
  Milestone 10 for the sidecar.
- The hand-written public type `MoklyConfig` in
  `packages/mokly/src/authoring/config.ts` → a type that
  `cargo xtask generate-types` generates from the Rust configuration types.
  Consumer: `packages/mokly/src/index.ts:14`. Moved and deleted in Milestone 3.
- The top-level configuration field `vite` → the `compiler` field of answer B
  of Decision 13 (C45). `true` and `{}` become `"vite"`, `{ "config": ... }`
  becomes `{ "name": "vite", "config": ... }`, and `false` becomes no field.
  Moved and deleted in Milestone 3. The guides, the package README, and the
  follow-up items move in Milestone 13. The `vite` field of the `bundle`
  request, the npm package `vite`, `@mokly/mokly/vite`, the name "the Vite
  adapter", and the warning codes keep their names. Consumers:
  - The schema, `packages/mokly/config.schema.json:132`.
  - `Config.vite`, `ViteConfig`, and `ViteOptions` in
    `crates/mokly-catalogue/src/config_types.rs:37-38` and `:91-111`, and
    their readers `config_inputs.rs:62-68`, whose messages name
    `vite.config`, and `crates/mokly-graph/src/config_key.rs:14`.
  - `ResolvedConfig::vite()` at `config_types.rs:238-241`, which reads the
    field → an accessor of the selected compiler (C46). Its 20 readers:
    `crates/mokly-catalogue/src/{config_postcss,config_warnings}.rs`,
    `crates/mokly-cli/src/{changes_base,changes_base_sources}.rs`,
    `crates/mokly-graph/src/{graph,policy,styles}.rs`, and
    `crates/mokly-render/src/{bundle_inputs,declarations,graph,stylesheets}.rs`.
  - The generated configuration type of C30, which follows the Rust types.
  - The 32 test and fixture files that write the field: 7 Rust test files, 9
    Node fixtures, and 16 Node test files, which
    `.context/config-parts/vite-config-writers.txt` lists.
  - The README of `crates/mokly-catalogue` at `:279`.
  - The guides `docs/guides/authoring/config.md:126-127` and `:236` and
    `docs/guides/authoring/vite.md:19-29`, `:83-87`, and `:125`, with a step
    in `docs/guides/start/upgrade.md`.
  - `packages/mokly/README.md:61`, and the 12 follow-up items that Milestone 13
    lists.
  - The protocol and architecture pages, which Milestones 1 and 2 moved.

## Terms

- **Part:** one product of a catalogue, with its own base folder, roots,
  renderer, PostCSS module, stylesheet rules, and Storybook folder.
- **Flat shape:** a configuration whose part fields sit at the top level. It
  is one part.
- **Parts shape:** a configuration that lists its parts under `parts`.
- **Base folder:** the folder from which every path of a part resolves.
- **Compiler:** the compile path of the JavaScript and the stylesheets of a
  side: Mokly's esbuild pipeline, `"mokly"`, which is the default, or the Vite
  adapter, when the `compiler` field of the configuration names `"vite"`.
- **Generation:** the compiled JavaScript of one `bundle` request of a side.
- **Setup:** the Vite configuration that compiles a part's files under the
  Vite adapter. It is Storybook's merged setup of a Storybook folder, or the
  app setup of a folder.
- **Graph:** the module graph that one setup compiles. The protocol calls it a
  folder graph today.
- **Owner part:** the one part whose PostCSS module or setup transforms a
  stylesheet delivery root. Each root has one. Design call C14 and Decision 4
  define it.
- **Setup folder:** the folder where a part's setup starts: the parent of its
  Storybook folder, or its base folder when it has no Storybook folder.
  Decision 4 calls it the setup root. The protocol and the `setupFolder` field
  of C47 use "setup folder".
- **Configuration order:** the parts in their order, then the roots of each
  part in their order.

## Decisions

The user, Cal, answered Decisions 1, 2, 8, and 9 on 2026-12-04. The user
answered Decision 7 with B on 2026-12-04 and changed the answer to A on
2026-12-05. The user asked on 2026-12-04 for better explanations of Decisions
3 to 6 with illustrations, and answered them on 2026-12-06, with Decision 13.
Each answered decision ends with its **Answer**. No decision waits for the
user. Decisions 10 to 12 came on 2026-12-04 from answer B of Decision 7, and
answer A withdrew them on 2026-12-05. Decision 13 came on 2026-12-05 from the
user's request of that day. Each recommendation is a proposal of its date.

The first options check of 2026-12-03 added options to Decisions 1 and 2 and
raised Decisions 3 and 5. The second options check of the same day added
options to Decisions 3 and 5 and raised Decision 4. Their reports are in
`.context/config-parts/options-check-report.md` and
`.context/config-parts/options-check-2-report.md`. The combine round of
Milestone 2, on the same day, raised Decision 6. Decisions 7 to 9 are the
items of the investigation of 2026-12-03 into the user's request of that day.
Its report is `.context/config-parts/per-part-builder-report.md`.

The re-assessment of 2026-12-04 under answer B of Decision 7 changed Decisions
3 to 6. On 2026-12-05, answer A of Decision 7 undid those changes, and each of
the four decisions says what changed under its title. The fourth options
check, of 2026-12-04, checked Decisions 5, 10, 11, and 12 and design calls
C33 to C44. It added options to Decisions 5, 10, 11, and 12, changed the
recommendation of Decision 11, and changed C35, C36, and C43. Its report is
`.context/config-parts/options-check-4-report.md`. Commit `7ad722ecb` keeps
the full text of Decisions 10 to 12, of design calls C33 to C44, and of
Milestones 15 to 22.

The fifth options check, of 2026-12-05, checked the draft of Decision 13. It
gave the root question, added options E and F, and changed the field name and
the default of the recommendation. Its report is
`.context/config-parts/options-check-5-report.md`.

Decisions 1 to 5 follow their severity, Medium before Low. Each later decision
keeps the number that it got when it came. The TODOs that a decision affects
say so.

### 1. Checks of the new `parts` field

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** `packages/mokly/config.schema.json`, the checks of
  `roots[].dir` in `crates/mokly-catalogue/src/config_paths.rs:18-41`, and the
  configuration parts page of Milestone 1.
- **Background:** A configuration in the parts shape lists its products in
  `parts`. The `dir` field of a part names its base folder. Today one
  traversal rule covers every filesystem field, so it already rejects a base
  folder outside `repoRoot` (`docs/protocol/mokly-configuration.md:138-141`
  and `:163-165`). A directory field must name an existing directory, and
  `roots` must hold one root or more. The sections "Validation" of
  `docs/protocol/mokly-configuration.md` and "Root Fields" of
  `docs/protocol/mokly-root-discovery.md` hold these rules.
- **Problem:** No rule says what an empty `parts` list does. No rule says what
  a `dir` that does not exist does.
- **Impact if no action:** A missing `dir` shows only through the errors of the
  paths below it. These messages name `parts[{p}]` under C29, but they do not
  name `dir` as the cause. An empty list already fails `build` and `publish`
  with "The catalogue is empty." (`crates/mokly-static/src/assembly.rs:57-59`),
  so for an empty list the answer changes only Serve.
- **Root question:** What does Mokly do with an empty `parts` list, and with a
  base folder that does not exist?
- **Shared assumptions:**
  - The traversal rule rejects a base folder outside `repoRoot`. Source: the
    rule in force, `docs/protocol/mokly-configuration.md:163-165`.
  - An empty catalogue fails `build` and `publish`. Source: the code,
    `crates/mokly-static/src/assembly.rs:57-59`.
  - A rejected configuration fails with `config-invalid`. Source: the
    configuration contract.
- **Options:**
  - **A.** Apply the rules of the existing fields. `parts` needs one part or
    more, as `roots` does. `parts[{p}].dir` must be an existing directory, as
    `roots[].dir` must. Each failure is `config-invalid` and names the setting.
    This adds rejections for the new field. Effort: Small.
  - **B.** No own checks. A missing `dir` fails through the paths that resolve
    from it, with their own messages. An empty list is valid: Serve shows an
    empty catalogue, and `build` and `publish` fail with "The catalogue is
    empty." Effort: Small.
  - **C.** Check `dir` as in A. Read an empty list as one default part: the
    configuration directory with the root `specs`, as a configuration without
    `roots` has. Effort: Small.
  - **D.** Check `dir` as in A. An empty list is valid, with a new warning.
    Effort: Small. Added by the options check.
  - **E.** A, built on one shared directory check for `roots[].dir`,
    `parts[].dir`, and the Storybook folder. The three fields then share one
    implementation of the existence, traversal, and link checks. Effort:
    Small. Added by the options check.
- **Left out:** A warning that skips a part with a bad base folder, because the
  catalogue then loses that product's entries, which is wrong output.
- **Wider fix:** E, because one shared check gives every directory field the
  same rules.
- **Previous examples:** `roots` has `minItems: 1` in the schema.
  `root_directory` in `crates/mokly-catalogue/src/config_paths.rs:18-41` checks
  `roots[].dir`, and `storybook_folder` at `:43-72` checks the Storybook
  folder with its own copy of the same steps. The configuration page uses one
  traversal limit for every field (`docs/protocol/mokly-configuration.md:163-165`).
- **Recommendation:** E, changed from A by the options check of 2026-12-03. E
  has the same behaviour as A, and the shared check keeps the three directory
  fields from drifting apart.
- **Action:** ask the user, because E adds new rejections for the new field,
  and only the user approves a new rejection.
- **Answer:** E, chosen by the user, Cal, on 2026-12-04. `parts` needs one
  part or more, and `parts[{p}].dir` must name an existing directory. Each
  failure is `config-invalid` and names its setting. One directory check gives
  `roots[].dir`, `parts[].dir`, and the Storybook folder the same existence,
  traversal, and link rules. Rejected: A, the same checks without the shared
  implementation, B, no own checks, C, an empty list as one default part, and
  D, an empty list with a warning. Reason, from the recommendation: E behaves
  as A, and the shared check keeps the three directory fields from drifting
  apart. Milestones 1, 3, and 13 build it.

### 2. Default Storybook folder of a part

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-storybook.md:30-36`,
  `crates/mokly-catalogue/src/config.rs:156-165`,
  `crates/mokly-graph/src/render_preparation.rs:52-57`, and
  `packages/mokly/src/sidecar/storybook-folders.ts:27-29`.
- **Background:** Today a root without a `storybook` field uses `.storybook` in
  the repository root when that folder exists. The default folder gives its
  preview to the stories. Under the Vite adapter it also selects Storybook's
  merged setup (`docs/protocol/mokly-vite-adapter-storybook.md:30-40`). Option
  E gives each part a base folder from which every path of the part resolves.
  The base folder of the flat shape is the directory of the configuration file.
- **Problem:** Option E does not say where a part without a `storybook` field
  looks for a Storybook folder. Nobody writes this path, so the text of option
  E reads either way.
- **Impact if no action:** Milestone 1 cannot state the default, and Milestone
  4 cannot build it.
- **Root question:** Which folder gives the preview and, under the Vite
  adapter, the setup of every file of a part that has no `storybook` field?
- **Shared assumptions:**
  - A part has at most one Storybook folder, and a part that names one uses
    it. Source: user decision E.
  - Only a folder that exists is a default. Source: the rule in force,
    `docs/protocol/mokly-storybook.md:35-36`.
  - Every path of a part resolves from its base folder. Source: user decision
    E. Options B, C, and E drop it for the default.
- **Options:**
  - **A.** `.storybook` in the part's base folder, when it exists. Each part of
    a monorepo then finds the Storybook of its own package. A flat
    configuration at the repository root keeps today's folder. A flat
    configuration in a subfolder, such as `examples/basic/mokly.config.json`,
    looks in that subfolder, not in the repository root. Effort: Small.
  - **B.** `.storybook` in the repository root for every part, as today. Each
    part without the field then shares the repository's Storybook, also when
    the part belongs to another package. Effort: Small.
  - **C.** A in the parts shape, and B in the flat shape. No flat configuration
    changes, but one field then has two defaults. Effort: Small.
  - **D.** No default. A part uses a Storybook folder only when it names one. A
    project with `.storybook` at its root then needs the field. Until it adds
    the field, its stories lose their preview without a warning. Effort:
    Small.
  - **E.** The nearest `.storybook`, searched upward from the part's base
    folder to the repository root. A part in a package without its own
    Storybook then gets the repository's Storybook. Storybook itself looks for
    `.storybook` only in the directory where it starts, so the search can give
    a part a Storybook that its package never uses. Effort: Medium. Added by
    the options check.
  - **F.** E, and `storybook: false` turns the default off for a part. Effort:
    Medium. Added by the options check.
- **Left out:** A folder whose `main.*` stories globs match the part's files,
  because one part could then match several folders, which breaks one
  Storybook folder for each part. A warning when the default changes, because
  the project has no users.
- **Wider fix:** None, because the default is one rule.
- **Previous examples:** Decision 9 of PR #664 lets each Storybook of a
  monorepo keep its own preview. The default folder selects the merged setup
  (`docs/protocol/mokly-vite-adapter-storybook.md:37-40`).
  `tests/sidecar_storybook_folders.test.ts:40-75` has a configuration in
  `tools/` whose second root uses the repository's `.storybook` by default.
- **Recommendation:** A, which the options check of 2026-12-03 kept. Every path
  of a part then resolves from its base folder, and each part finds its own
  Storybook without a field.
- **Action:** ask the user, because A changes the default in force for a flat
  configuration outside the repository root, and option E does not name this
  path.
- **Answer:** A, chosen by the user, Cal, on 2026-12-04. A part without a
  `storybook` field uses `.storybook` in its base folder, when that folder
  exists. A flat configuration at the repository root keeps today's folder. A
  flat configuration in a subfolder, such as
  `examples/basic/mokly.config.json`, looks in that subfolder. Rejected: B, the
  repository's `.storybook` for every part, C, two defaults by shape, D, no
  default, E, the nearest `.storybook` upward, and F, E with
  `storybook: false`. Reason, from the recommendation: every path of a part
  then resolves from its base folder, and each part finds its own Storybook
  without a field. Milestones 1, 2, 4, 10, and 13 build it.

### 3. Renderer stylesheet of a story document

Changed on 2026-12-05: answer A of Decision 7 keeps one compiler for every part
of a side. So the text of 2026-12-04 on both compilers in one catalogue went,
with the question whether the esbuild generation counts as a graph. The
recommendation stays D.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design, raised by the first options check of 2026-12-03 and
  widened by the second.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-renderer-stylesheets.md:63-73`,
  `docs/protocol/mokly-vite-adapter-styles.md:152-214`,
  `crates/mokly-graph/src/stylesheet_routes.rs:92-94`,
  `crates/mokly-render/src/bundle_style_roots.rs:40-46`, and
  `packages/mokly/src/sidecar/vite-entries.ts:47`.
- **Terms:**
  - **Renderer stylesheet:** the bundled stylesheet of the CSS that a renderer
    module imports, such as global fonts and tokens.
- **Background:** With one graph, a story document links the renderer
  stylesheet. Under several graphs, which several Storybook folders give
  today, no story document links one, as in its own Storybook. So today one
  catalogue with two Storybook folders gives its story pages a renderer link
  on the esbuild path and none under the Vite adapter
  (`tests/storybook_preview_styles.test.ts:82-89`). The decision in force
  keeps the link outside several graphs only because its removal would change
  existing catalogues (`docs/protocol/mokly-renderer-stylesheets.md:66-67`). It
  rejected a renderer stylesheet that the graph of a story bundles only for
  its CSS, because that compile can fail. Under the Vite adapter, a second part
  with another setup gives several graphs (C17).
- **Problem:** The rule counts the graphs of the whole catalogue, and it
  differs between the two compile paths. So under the Vite adapter, a part
  with its own setup that joins the catalogue removes the renderer stylesheet
  from the story pages of every other part.
- **Impact if no action:** The stories of an existing part lose their renderer
  CSS, such as global fonts and tokens, when another part joins the catalogue.
  The same catalogue keeps that CSS on the esbuild path.
- **Root question:** Which renderer stylesheet does a story document link, in
  a catalogue with one part or with several parts?
- **Shared assumptions:**
  - A story document links the bundled stylesheet of its preview file.
    Source: the decision in force,
    `docs/protocol/mokly-renderer-stylesheets.md:63-65`.
  - Each part has its own renderer, and a story renders without one. Source:
    user decision E, and `docs/protocol/mokly-rendering.md:75-76`.
- **Options:**
  - **A.** Keep the rule in force. With one graph, a story document links the
    stylesheet of its own part's renderer. Under several graphs, no story
    document links one. Today's difference stays: with two Storybook folders,
    story pages link the renderer stylesheet on the esbuild path and none
    under the Vite adapter. Effort: Small.
  - **B.** A story document links the stylesheet of its own part's renderer,
    from its own part's graph, also under several graphs. A graph whose part
    names a renderer then bundles the renderer's CSS also when the graph
    renders only stories. A renderer that its own setup cannot compile then
    fails the build. The rule for the module route of renderer CSS changes too
    (`tests/storybook_renderer_styles.test.ts:92-105`). Effort: Medium.
  - **C.** B without the extra compile. A story document links its own part's
    renderer stylesheet only when its graph bundles that renderer anyway: one
    graph always does, and under several graphs a graph does so only for a
    screen or a component of the part. A part with only stories then still
    loses the renderer CSS when another part joins. Effort: Small.
  - **D.** No story document links a renderer stylesheet, on any path and with
    any number of parts, as in its own Storybook. Preview and story
    stylesheets then keep the renderer's files on every path
    (`crates/mokly-render/src/bundle_style_roots.rs:40-46`,
    `tests/storybook_preview_styles.test.ts:203-218`). A part's stylesheet
    rules can still link global CSS to story pages. A story page that relied
    on the renderer link loses it, also in a catalogue with one part, until a
    rule or the preview links that CSS. Effort: Medium.
  - **E.** The part's own setup decides. A story document of a part with a
    Storybook folder links no renderer stylesheet, because its preview takes
    that place. A story document of a part without a folder links its own
    part's renderer stylesheet, from its own graph, as in B. A catalogue with
    one part and a Storybook folder then loses the renderer CSS of its
    stories. Effort: Medium.
  - **F.** A part field turns the renderer stylesheet of the part's story
    pages on or off. Without the field, story pages link none, as in D, and
    the field gives one part the link of B. This adds a configuration field and
    both mechanisms. Effort: Medium. Added by the second options check.
- **Left out:** The stylesheet of the first part's renderer, or of every part's
  renderer, in each story document, because a story then gets the CSS of
  another part's renderer.
- **Wider fix:** D, because one rule then holds on both compile paths and for
  any number of parts.
- **Previous examples:** Answer F of 18e-7 of PR #664, of 2026-11-30, chose
  that a story document links no renderer stylesheet under folder graphs.
  `crates/mokly-graph/src/stylesheet_routes.rs:92-94` gives a story no renderer
  route under folder graphs.
- **Related:** Decision 6, the same compile trade-off for HTML documents.
- **Recommendation:** D, changed from B by the second options check of
  2026-12-03. A story page then renders as in its own Storybook, on both
  compile paths and with any number of parts. No graph compiles a renderer
  only for its CSS, and the module route of renderer CSS keeps its rule.
  Preview and story stylesheets keep the renderer's files, and a part's rules
  can still link global CSS to story pages. B keeps more of today's story
  pages, but it adds a compile that can fail.
- **Action:** ask the user, because D removes the link that
  `docs/protocol/mokly-renderer-stylesheets.md:66-67` keeps outside several
  graphs.
- **Answer:** B, chosen by the user, Cal, on 2026-12-06, against the
  recommendation D. A story document links the stylesheet of its own part's
  renderer, from its own part's graph, on both compile paths and with any
  number of graphs. The graph of a part that names a renderer then compiles
  that renderer for its CSS, also when the graph renders only stories, and a
  renderer that its own setup cannot compile fails the build. The preview and
  stories file stylesheets then drop the renderer's files on every path, as
  with one graph (C49). With answer E of Decision 6, this is one rule: the CSS
  that a part's renderer imports goes on every screen, component, and story
  document of that part, also on an HTML screen or component, built by the
  part's own setup. Pages and Markdown documents keep no renderer link. The
  answer replaces answer F of 18e-7 of PR #664 for story documents. Rejected:
  A, the rule in force, C, a link only when the graph bundles the renderer
  anyway, D, no renderer link in any story document, E, a choice by the
  part's Storybook folder, and F, a part field. Reason, from the user on
  2026-12-06: CSS that a renderer imports is expected on every page of the
  part, and the shipped guide `docs/guides/authoring/styles.md:184` tells
  authors to import shared CSS from the renderer. Milestones 2, 7, 8, and 13
  build it.

### 4. Setup of a stylesheet that another part holds

Changed on 2026-12-05: answer A of Decision 7 keeps one compiler for every part
of a side. So the owner part gives the file only its PostCSS module or its
setup. The text of 2026-12-04 on a foreign compiler went. The recommendation
stays A.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design, raised by the second options check of 2026-12-03 from
  design call C14.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-vite-adapter-folder-graphs.md:42-44` and
  `:90-93`, `packages/mokly/src/sidecar/vite-project-config.ts:40-66`,
  `crates/mokly-render/src/vite_stylesheets.rs:44-86`, and
  `tests/storybook_stylesheet_setups.test.ts:31-73`.
- **Terms:**
  - **Linking part:** a part whose stylesheet rules name a stylesheet, or one
    of whose components declares it, so that its documents link the
    stylesheet.
  - **Setup root:** the folder where a part's setup starts: the parent of its
    Storybook folder, or its base folder when it has no Storybook folder.
- **Background:** A configured or declared stylesheet, a renderer, or a
  preview file bundles once, with one PostCSS module or Vite setup. Today a
  location rule picks the setup of a stylesheet that no graph imports: the
  folder of the deepest root that holds it, then the deepest Storybook folder
  whose parent holds it, then the first folder. PR #664 chose this rule as
  answer D of 18c, kept it in design call H7, and kept one build for each file
  in answer F of 18e-7. User decision E removes the first-folder step. With
  parts, a part links a stylesheet through its rules or its components, and
  the file can lie in the folders of another part.
- **Problem:** When one part links a stylesheet that lies in a root or a setup
  root of another part, the location rule gives it the other part's setup. The
  documents that link the file then get CSS from a setup that none of them
  uses.
- **Impact if no action:** Milestones 9 and 11 cannot build the owner of such a
  file. Under the location rule, the documents of a part can get a stylesheet
  that the PostCSS module or the Tailwind setup of another part transformed, so
  styles can be missing.
- **Root question:** Which part's setup transforms a stylesheet that one part
  links and another part holds, or that several parts link?
- **Shared assumptions:**
  - An entry module root or a stories file root belongs to its own part.
    Source: C9.
  - The first-folder step goes. Source: the text of user decision E names it,
    at `docs/protocol/mokly-vite-adapter-folder-graphs.md:45`.
  - Each such file bundles once, at one route. Source: answer F of 18e-7 of PR
    #664. Option C drops it.
  - Each such file has a linking part, because only the parts name
    stylesheets, renderers, and Storybook folders. Source: user decision E.
- **Options:**
  - **A.** Linking parts first. A file that one part links takes that part's
    setup. Among several linking parts, the deepest root that holds the file
    decides, then the deepest setup root that holds it, then the first linking
    part. Effort: Medium.
  - **B.** Location first, with parts in place of folders. The part of the
    deepest root, of any part, that holds the file decides, then the part with
    the deepest setup root that holds it, then the first linking part, in
    place of the first folder that user decision E removes. This keeps
    today's location steps, so a part can get a stylesheet that the setup of
    another part transformed. Effort: Medium.
  - **C.** One build for each linking setup. Each part that links the file gets
    its own transform, and each later setup gets its own route. This changes
    the route rules and drops one build for each file, which the user chose on
    2026-11-30, so it is blocked until the user changes that answer. Effort:
    Large.
- **Left out:** The first part's setup for every such file, because PR #664
  rejected it: a package's stylesheet would then compile with the setup of
  another package. A field that maps folders to parts, because PR #664
  rejected a field that maps directories to folders, and each part already
  names its files.
- **Wider fix:** None, because each option is one rule for every such file.
- **Previous examples:** Answer D of 18c, of 2026-11-26, design call H7, and
  answer F of 18e-7, of 2026-11-30, all of PR #664.
  `tests/storybook_stylesheet_setups.test.ts:31-73` tests the location rule.
- **Recommendation:** A. A file that one part links compiles with the setup of
  the documents that link it. Among several linking parts, the location steps
  still give a package's stylesheet the setup of its own package. B keeps
  today's location steps, but the documents of a part can then get a foreign
  transform.
- **Action:** ask the user, because A changes answer D of 18c, which PR #664
  kept in design call H7, for a file that one part links.
- **Answer:** A, chosen by the user, Cal, on 2026-12-06. Linking parts first:
  a file that one part links takes that part's PostCSS module or setup. Among
  several linking parts, the deepest root that holds the file decides, then
  the deepest setup root that holds it, then the first linking part. C48
  settles a tie. The answer changes answer D of 18c of PR #664, which design
  call H7 kept, for a file that one part links. Rejected: B, location first
  with parts in place of folders, and C, one build for each linking setup.
  Reason, from the recommendation: a file that one part links compiles with
  the setup of the documents that link it, and among several linking parts
  the location steps still give a package's stylesheet the setup of its own
  package. Milestones 1, 2, 9, and 11 build it.

### 5. Which setup a call of the optional file builds

Changed on 2026-12-05: answers A of Decisions 7 and 8 keep `vite.config` at the
top level, so one optional file serves every setup. The problem of 2026-12-03
is back, and so are option E and recommendation C. Option F stays, but as a
part field without the name `vite.options`, because `vite` is not a part field.

- **Severity:** Low. **Effort:** Small.
- **Source:** Design, raised by the first options check of 2026-12-03.
- **Category:** Docs or spec.
- **Location:** `packages/mokly/src/vite.ts:3-7`,
  `packages/mokly/src/sidecar/vite-project-config.ts:96-130`, and
  `docs/protocol/mokly-vite-adapter-storybook.md:134-156`.
- **Terms:**
  - **Optional file:** the file that `vite.config` names. Its default export
    returns the Vite setup that Mokly uses, and Mokly calls it once for each
    setup with `storybookFolder`, `app()`, and `storybook()`.
- **Background:** Under C17, each part without a Storybook folder gets the app
  setup of its base folder. Two such parts with different base folders give
  two calls, each with `storybookFolder` set to `undefined`. `app()` loads the
  right Vite config in each call.
- **Problem:** The optional file cannot tell two app setups apart, so it can
  change them only in the same way.
- **Impact if no action:** A project cannot give two parts without a Storybook
  folder different Vite changes in its one optional file.
- **Root question:** How does a project give two parts without a Storybook
  folder different Vite changes? Changed by the fourth options check of
  2026-12-04, from "How does the optional file know which setup a call
  builds?", and on 2026-12-05 for one optional file.
- **Shared assumptions:**
  - Mokly calls the optional file once for each setup. Source:
    `docs/protocol/mokly-vite-adapter-storybook.md:136-141`.
  - A part without a Storybook folder gets the app setup of its base folder.
    Source: C17.
  - One optional file serves the whole catalogue. Source: the text of user
    decision E, which keeps `vite` at the top level, and answers A of
    Decisions 7 and 8. Option E drops it.
- **Options:**
  - **A.** No new field, as C19 first said. A file that only returns `app()`
    works, and a file that changes the setup changes every app setup in the
    same way. Effort: Small.
  - **B.** A new field with the absolute path of the part's base folder for an
    app setup, and `undefined` for a Storybook setup, which `storybookFolder`
    already names. This is new public API of `@mokly/mokly/vite`. Effort:
    Small.
  - **C.** A new field with the absolute path of the folder whose Vite config
    `app()` loads: the parent of the Storybook folder, or the part's base
    folder. Every setup then has one value, also a setup that several parts
    share. This is new public API. Effort: Small.
  - **D.** A new field that lists the base folders of the parts that use the
    setup. This is new public API, and a list is harder to match than one
    path. Effort: Small.
  - **E.** An optional file for each part. A part field names the part's own
    file, and `vite` stays the switch at the top level. Each file then knows
    its part, but a setup that several parts share has several files, so a
    rule must pick one. Effort: Medium. Added by the second options check.
  - **F.** A part field whose value Mokly passes to each call of the optional
    file for a setup of the part. The one optional file then reads the options
    of the part of each call. A setup that several parts share has several
    values, so a rule must pick one, as for E. This is new public API of the
    configuration. Effort: Medium. Added by the fourth options check of
    2026-12-04.
- **Left out:** A process environment value that names the setup, because the
  call already passes one object, and a field of that object has a type.
- **Wider fix:** C, because it names every setup, of both kinds, with one
  field.
- **Previous examples:** `storybookFolder` already names a Storybook setup
  (`docs/protocol/mokly-vite-adapter-storybook.md:143-144`).
- **Related:** Decision 13, which decides the field that holds the optional
  file. Its option F puts the optional file in the part, as option E here does.
- **Recommendation:** C, which the second options check of 2026-12-03 kept.
  One field names every setup, also a shared one, and `app()` already loads
  its config from that folder. E gives each part its own file, but it needs a
  rule for a shared setup and a new part field. F needs the same. Under answer
  B of Decision 7, from 2026-12-04, the recommendation was A, because each part
  then named its own optional file.
- **Action:** ask the user, because C adds public API to `@mokly/mokly/vite`,
  which no requirement covers, and the user asked on 2026-12-04 to decide this
  item with a better explanation.
- **Answer:** C, chosen by the user, Cal, on 2026-12-06. Each call of the
  optional file gets a new field with the absolute path of the folder whose
  Vite config `app()` loads: the parent of the setup's Storybook folder, or
  the part's base folder for an app setup. C47 names the field `setupFolder`.
  This adds public API to `@mokly/mokly/vite`. Rejected: A, no new field, B,
  the base folder of an app setup only, D, a list of base folders, E, an
  optional file for each part, and F, a part field that each call gets.
  Reason, from the recommendation: one field names every setup, also a shared
  one, and `app()` already loads its config from that folder. Milestones 2,
  10, and 13 build it.

### 6. An HTML-only part loses its renderer CSS under Vite

Changed on 2026-12-05: answer A of Decision 7 keeps one compiler for every part
of a side. So the text of 2026-12-04 on an HTML-only esbuild part and on the
esbuild copy of a shared renderer went, with design call C39. The options and
the recommendation stay.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Implementation, raised by the combine round of Milestone 2 on
  2026-12-03, and widened by the third options check of the same day.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-renderer-stylesheets.md:26-34`,
  `docs/protocol/mokly-vite-adapter-folder-graphs.md:49-50`,
  `docs/protocol/mokly-vite-adapter-styles.md:140-152` and `:169-174`,
  `docs/protocol/mokly-imported-styles.md:112-115`,
  `crates/mokly-graph/src/stylesheet_routes.rs:103-105`, and
  `packages/mokly/src/sidecar/vite-entries.ts:47`.
- **Terms:**
  - **HTML-only part:** a part that names a renderer but has no React screen
    and no React component, such as a part with only HTML screens, HTML
    components, and pages.
  - **Renderer stylesheet:** the bundled stylesheet of the CSS that a renderer
    module imports, such as global fonts and tokens.
  - **Copy of a renderer stylesheet:** the renderer stylesheet that one graph
    bundles with its own setup. Under two or more setups, a renderer module can
    have a copy in each graph.
- **Background:**
  - Under the Vite adapter with two or more setups, a graph needs the renderer
    of a part only when an entry of that part in the graph exports a screen
    or a component (`docs/protocol/mokly-vite-adapter-folder-graphs.md:49-50`,
    Milestone 7). C17 states no such condition.
  - A graph bundles a copy of a renderer stylesheet only for a renderer that it
    needs. For each renderer module, the first such graph delivers its copy at
    the route of the renderer module
    (`docs/protocol/mokly-vite-adapter-styles.md:147-149`).
  - C12 says that a screen or component document with no React content links
    the stylesheet of its own part's renderer at the route of that renderer
    module, when that route exists
    (`docs/protocol/mokly-vite-adapter-styles.md:169-173`).
  - On the esbuild path, every renderer is a delivery root and bundles once
    (Milestone 8). With one setup, the one graph also keeps one bundled
    stylesheet of each renderer.
  - The code already compiles the deferred renderer in each graph that has an
    entry file (`packages/mokly/src/sidecar/vite-entries.ts:47`,
    `packages/mokly/src/sidecar/vite-graph.ts:54-71`). Only the delivery root
    of the renderer needs a React entry in the graph
    (`crates/mokly-render/src/bundle_style_roots.rs:113-119`).
- **Problem:** Under the Vite adapter with two or more setups, an HTML-only part
  with its own renderer that imports CSS gets no renderer stylesheet, because
  no graph needs that renderer. When parts share a renderer module, the same
  link rule gives a document without React content the copy of the first
  graph, which can be the graph of another part, with the setup of that part.
  On the esbuild path and with one setup, each such document gets the CSS of
  its own part's renderer.
- **Impact if no action:** The HTML screens and components of such a part lose
  their global CSS, such as fonts and tokens, or get it with the transforms of
  another part's setup, when the catalogue has two or more Vite setups. The two
  compile paths then give different pages for one catalogue.
- **Root question:** Under the Vite adapter with two or more setups, which
  graph's copy of its own part's renderer stylesheet does a screen or component
  document without React content link, and what makes that graph bundle it?
- **Shared assumptions:**
  - A document without React content links the renderer stylesheet at the
    route of the renderer module, which is the copy of the first graph that
    bundles it. Source: C12 and
    `docs/protocol/mokly-vite-adapter-styles.md:169-173`. Option E drops it.
  - A screen or component document without React content links a renderer
    stylesheet at all. Source: C12, and the guide
    `docs/guides/authoring/styles.md:184`, which tells authors to import shared
    CSS from the renderer. Option F drops it.
  - A graph needs the renderer of a part only when an entry of that part in the
    graph exports a screen or a component. Source: the folder graph rule in
    force, `docs/protocol/mokly-vite-adapter-folder-graphs.md:49-50`. C17
    states no such condition. Options B, E, and G drop it, and option C drops
    it under some answers of Decision 3.
  - The esbuild path bundles every renderer of the parts. Source: C11 and
    `docs/protocol/mokly-imported-styles.md:107-112`.
  - Under the Vite adapter, every local stylesheet goes through a setup.
    Source: the decision in force in "Catalogues Without JavaScript" of
    `docs/protocol/mokly-vite-adapter-styles.md`.
- **Options:**
  - **A.** Accept C12 as written. Under two or more setups, an HTML-only part
    gets no renderer stylesheet. Its stylesheet rules or the declared
    stylesheets of its components must link its global CSS, and the two
    compile paths keep different pages. Effort: Small.
  - **B.** The graph of a part bundles the part's renderer for its CSS when the
    part has a document without React content, also when no screen or
    component of the part renders in that graph. That graph then compiles the
    renderer, and a renderer that its setup cannot compile fails the build, as
    option B of Decision 3 says for story graphs. Effort: Medium.
  - **C.** Decide this case with Decision 3. The answer for a story page whose
    graph runs no renderer of its part also applies to an HTML document of an
    HTML-only part. Under answer B or E of Decision 3, the graph compiles the
    renderer for its CSS, as in B. Under answer D of Decision 3, the HTML
    documents of an HTML-only part link no renderer stylesheet on any path.
    Effort: Small.
  - **D.** A part field that turns on the renderer stylesheet of the part's
    HTML documents under two or more setups. Without the field, A applies.
    This adds a configuration field. Effort: Medium.
  - **E.** B, and the bundle follows the stylesheet list: a graph bundles a
    copy of a part's renderer stylesheet exactly when a document links that
    copy. A screen or component document without React content links the copy
    of its own part's graph, not the copy at the route of the renderer module.
    Cost: it changes the fallback to the route of the renderer module at
    `crates/mokly-graph/src/stylesheet_routes.rs:103-105`, and the expected
    links of `tests/storybook_folder_graph_renderer_links.test.ts:84-89` and
    `:126-139`. Effort: Medium.
  - **F.** No screen or component document without React content links a
    renderer stylesheet, on any path. Such a document gets its global CSS from
    the stylesheet rules of its part. Cost: an HTML document that relies on the
    renderer CSS loses it on every path, also with one part, against the guide
    `docs/guides/authoring/styles.md:184`. Effort: Medium.
  - **G.** The renderer of each part is a delivery root in the graph of its
    part, always, also when that graph renders no screen and no component.
    Cost: each such graph compiles its renderer, and the decisions in force
    reject a renderer stylesheet in a graph that renders only stories
    (`docs/protocol/mokly-vite-adapter-styles.md:188-196`). Effort: Medium.
  - **H.** A, and a build warning when a screen or component document links no
    renderer stylesheet because no graph bundles its part's renderer. Cost: a
    new warning code, which only the user approves. Effort: Small.
- **Left out:**
  - The copy of another graph that runs the same renderer module, because it
    exists only when another part shares the renderer, and its CSS comes from
    the setup of another part.
  - Mokly's own stylesheet pipeline for the renderer's CSS under the adapter,
    because the decision in force sends every local stylesheet through a
    setup, so that the CSS does not change when the catalogue gets its first
    JavaScript file.
  - A compile for the CSS whose failure gives only a warning, because the page
    then misses its global CSS while the build passes, and a needed renderer
    that fails to compile fails its graph today.
  - A scan of the renderer's direct stylesheet imports without a compile,
    because CSS that the renderer reaches through its other imports then goes
    missing.
- **Wider fix:** E, changed from C by the third options check of 2026-12-03,
  because the bundle then follows the stylesheet list, so no document links a
  copy that no graph bundles, or the copy of another part's setup.
- **Previous examples:** Decision 3, the same trade-off for story documents.
  The decision in force in `docs/protocol/mokly-vite-adapter-styles.md:188-196`
  rejects a renderer stylesheet in every graph, also in one that renders only
  stories. Its decision at `:198-213` keeps the renderer CSS of the HTML
  entries of a part only through the route of the renderer module, which a
  graph of the part's screens and components delivers.
- **Related:** Decision 3, the same compile trade-off. Under answer D of
  Decision 3, story pages rely on their preview, which HTML documents do not
  have. Under answer B of Decision 3, a story graph compiles the renderer for
  its CSS, as B and E here do for an HTML-only part.
- **Recommendation:** E, changed from B by the third options check of
  2026-12-03. A document without React content then gets the CSS of its own
  part's renderer with the setup of its own part, as on the esbuild path,
  which already compiles every renderer. A graph then compiles a renderer for
  its CSS only when a document links that copy.
- **Action:** ask the user, because E, like B, adds a compile that the decision
  in force rejected for story graphs.
- **Answer:** E, chosen by the user, Cal, on 2026-12-06. A graph bundles a
  copy of a part's renderer stylesheet exactly when the stylesheet list makes
  a document link that copy. A screen or component document without React
  content links the copy of its own part's graph, not the copy at the route of
  the renderer module. With answer B of Decision 3, the CSS that a part's
  renderer imports goes on every screen, component, and story document of
  that part, built by the part's own setup. Rejected: A, C12 as written, B,
  the compile with the link at the route of the renderer module, C, the answer
  of Decision 3 for this case, D, a part field, F, no renderer link for such
  documents, G, the renderer as a delivery root of its part's graph also when
  no document links it, and H, A with a warning. Reason, from the
  recommendation: a document without React content then gets the CSS of its
  own part's renderer with the setup of its own part, as on the esbuild path,
  and a graph compiles a renderer for its CSS only when a document links that
  copy. Milestones 2, 7, 8, and 13 build it.

### 7. The compiler of each part

- **Severity:** Medium. **Effort:** Large.
- **Source:** Design, from the user's request of 2026-12-03: "I want it to be
  flexible - why not just have parts define things, maybe parts is the wrong
  name, but each part could be vite or our builder". The investigation of
  2026-12-03 gave the facts and the options.
- **Category:** Docs or spec.
- **Location:** `crates/mokly-catalogue/src/config_types.rs:238-241`,
  `crates/mokly-render/src/bundle_inputs.rs:63-105`,
  `crates/mokly-catalogue/src/render_sources.rs:126-134`,
  `packages/mokly/src/sidecar/session.ts:131-149`, and
  `docs/protocol/mokly-sidecar.md:134-141`.
- **Background:**
  - The core builds one `bundle` request for each side. It holds every entry
    module and stories file, one renderer, `vite`, `instanceNameProps`, and
    the resolution settings (`bundle_inputs.rs:63-105`). The sidecar picks Vite
    or esbuild by `params.vite` (`session.ts:131-149`).
  - The result is an esbuild program in `code`, or a Vite recipe with an empty
    `code` and one record for each graph (`vite-recipe.ts:55-91`). The core
    keeps one generation for each side (`render_sources.rs:126-134`).
  - `restoreGeneration` installs a recipe without running it
    (`compiled.ts:49-115`). The esbuild path runs `code` with its own
    `require` (`evaluate.ts:16-80`). The Vite path replays the recorded fetches
    of each graph through Vite's module runner (`vite-evaluate.ts:36-118`).
    Each path refuses the other kind (`evaluate.ts:18-22`,
    `vite-evaluate.ts:37`).
  - A render runs in the graph of its handle's module, with the renderer of
    that graph (`render-session.ts:11-24`, `render.ts:57-81`).
  - On the esbuild path, a plugin keeps `react` and `react-dom` external at the
    files that the lookup from the configuration directory finds under
    `moduleResolution` (`plugins.ts:160-173`, `paths.ts:31-139`). Under the
    Vite adapter, the setup's lookup and aliases select React
    (`vite-react-peers.ts:34-75`). The first graph with entries captures the
    files, and later graphs get the same map (`vite-contexts.ts:52-76`). A
    worker that loaded other React files is replaced
    (`vite-node-peers.ts:17-44`).
  - Vite requests set `NODE_ENV` to `development` when the process leaves it
    unset. The esbuild path keeps the inherited value
    (`vite-setup-environment.ts:10-21`).
  - The core reads `ResolvedConfig::vite()` in 20 places. The sidecar reads
    `params.vite` or `compiled.vite` in 13.
  - The investigation graded each area of two compilers in one side:
    - One React runtime is feasible with one rule that picks the React files.
      Medium.
    - An HTML screen that embeds a component of another part works, because
      each embedded component is its own `renderComponent` call in its own
      graph. Small.
    - A module that uses a registered value of the other compiler breaks. The
      copies link only by declaring keys, and only Vite records them
      (`registry-bridge.ts:166-203`, `vite-evaluate.ts:176`). A `Component`
      wrapper then fails as an unexported component, and a link fails with
      `unknown-link-definition`. Under an hour as a stated limit.
    - With several graphs, the core builds the render keys of each graph again
      on every edit (`render_calculation.rs:41-57` and `:120-171`). Up to a
      day.
    - An edit plan needs complete durable evidence, a Vite compile records
      none, and the bundle cache never stores a Vite compile. With one
      generation for each compiler, the esbuild generation keeps its plans and
      its cache. Up to a day.
    - One stylesheet choice serves the side today (`stylesheets.rs:59-128`),
      and only the esbuild path registers CSS Module names
      (`crates/mokly-graph/src/styles.rs:20-31`). Milestones 9 and 11 already
      choose the PostCSS module and the setup by owner part, so the compiler
      becomes one more choice of each file. A renderer that an esbuild part and
      a Vite part share needs a second stylesheet route. Up to a day.
    - Each side reads its own configuration, so each part keeps its compiler
      on each side (C26). One dependency installation serves each side. Under
      an hour.
    - `vite-replaced-setting` warns for the `postcss` of each Vite part.
      `moduleResolution` still applies to esbuild parts, so it warns only when
      no part uses esbuild. `storybook-mock-without-vite` applies only to
      esbuild parts (`config_warnings.rs:40-75`). Under an hour.
- **Problem:** `vite` is catalogue-wide, so one side compiles every part with
  one compiler. A catalogue cannot hold a part that compiles with esbuild and a
  part that compiles with the Vite adapter.
- **Impact if no action:** A repository whose products compile in different
  ways cannot show them in one catalogue with the compiler of each product.
- **Root question:** How does each part choose the compiler of its files?
- **Shared assumptions:**
  - One render uses one React runtime. Source:
    `docs/protocol/mokly-vite-adapter-folder-graphs.md:102-108`.
  - Under the Vite adapter, each part has its own setup. Source: C17.
  - The flat shape keeps every part field at its top level, so a flat `vite`
    stays there. Source: C3.
  - Esbuild stays the default. Source:
    `docs/protocol/mokly-vite-adapter.md:13-17`.
- **Options:**
  - **A.** Keep `vite` catalogue-wide. Effort: Small.
  - **B.** Move `vite` into the part, with one generation for each compiler.
    Each side sends one `bundle` request per compiler, so each path keeps its
    cache, edit plan, and recipe rules. The core routes each render to the
    right generation and merges the keys and stylesheet lists. A module cannot
    use a registered value from the other compiler, and the existing errors
    report it with a new clause. An edit to a module that both compilers use
    rebundles twice. Effort: Large.
  - **C.** `vite` in the part, with one mixed generation. The esbuild path then
    loses its bundle cache and its edit plans. Effort: Large.
  - **D.** C, and the esbuild path records declaring keys, so registered
    values link across compilers. It is the largest option. Effort: Large.
  - **E.** B, after this branch merges. Effort: Large.
- **Left out:** Vite for every part when any part asks for it. One
  configuration for each compiler, joined in Browse, because the user rejected
  configurations that include others. A warning in place of the failure across
  compilers, because the usage and the Changes records would then be wrong.
  The removal of the esbuild path.
- **Answer:** A, chosen by the user, Cal, on 2026-12-05. `vite` stays a
  top-level, catalogue-wide field, and one compiler serves every part of a
  side. Rejected: B, a compiler for each part with one generation for each
  compiler, C, one mixed generation, D, C with declaring keys on the esbuild
  path, and E, B after this branch merges. Reason: one Storybook has one
  builder, and Storybook mixes builders only through composition, which shares
  nothing between the composed Storybooks. Mokly parts render each other's
  components and record those uses, so the parts of one catalogue keep one
  compiler. A later change can move `vite` into the part. In the flat shape,
  `vite` is top level under every option, so that move breaks only parts-shape
  configurations with a top-level `vite`. On 2026-12-04 the user chose B. This
  answer withdraws design calls C33 to C44, Milestones 15 to 22, and Decisions
  10 to 12, which built on B.

### 8. Other fields of the part

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design, from the same request of 2026-12-03, "why not just have
  parts define things", and from the same investigation.
- **Category:** Docs or spec.
- **Location:** design calls C5, C7, and C8,
  `crates/mokly-catalogue/src/config_types.rs:101-108`, and
  `docs/protocol/mokly-configuration-parts.md:141-154`.
- **Background:**
  - The plan kept `moduleResolution`, `instanceNameProps`, `colorSchemes`,
    `vite`, `review`, and `watch` at the top level (C5, C7, C8). Answer A of
    Decision 7 keeps `vite` there.
  - `moduleResolution`: every esbuild part compiles into one program, so C7
    still holds. Under the Vite adapter, the setup replaces all of it except
    `packageRoots` and `sourcePackages` (`mokly-vite-adapter.md:179-190`).
  - `instanceNameProps`: a use takes its name where it renders
    (`mokly-instance-ids.md:65-70`).
  - `colorSchemes`: the read model holds one scheme set (`CatalogueModel.ts:24`),
    and so do the cloud contract fixtures. An entry can opt out of a scheme.
  - `vite.config` is a field of `vite` (`config_types.rs:101-108`).
  - `review` names one base for each side. `watch` serves one watcher, with
    repository-relative paths.
- **Problem:** The request asks the parts to define their own settings, and
  no rule says which settings besides the compiler move into the part.
- **Impact if no action:** The parts page cannot state the catalogue-wide
  fields and the reason of each.
- **Root question:** Which settings besides the compiler belong to each part?
- **Options:**
  - **A.** No other field moves. `vite.config` follows `vite`. Effort: Small.
  - **B.** `colorSchemes` for each part. The read model and the cloud contract
    fixtures then need a scheme set for each part. Effort: Medium.
  - **C.** `instanceNameProps` for each part. One use can then get two names,
    as C8 says. Effort: Medium.
  - **D.** `moduleResolution` for each part. The esbuild path then needs one
    program for each setting, and a use across parts fails. Effort: Large.
- **Left out:** Not recorded.
- **Answer:** A, chosen by the user, Cal, on 2026-12-04. `moduleResolution`,
  `instanceNameProps`, `colorSchemes`, `review`, and `watch` stay at the top
  level. `vite.config` follows `vite`, so under answer A of Decision 7 it stays
  at the top level too. Rejected: B, C, and D. Reason: the reason of each kept
  field in the background above. The parts page records a reason for each kept
  field, in Milestone 1.

### 9. The name of the unit

- **Severity:** Low. **Effort:** Small.
- **Source:** Design, from the same request of 2026-12-03, "maybe parts is the
  wrong name", and from the same investigation.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-configuration-parts.md` and
  `docs/protocol/mokly-storybook-links.md:54-62`.
- **Background:** The investigation searched the repository for each candidate
  name and for its clashes with the terms of Mokly and of Mokly Cloud. "Part"
  is also a common word, so some pages use it in its ordinary sense, such as
  for the two parts of a Storybook id.
- **Problem:** The request asks whether "parts" is the right name for the
  unit.
- **Impact if no action:** The protocol pages of Milestones 1 and 2 keep a
  name that the user doubts.
- **Root question:** What does the configuration call one product of a
  catalogue?
- **Options:** The letters B to D follow the order of the investigation
  report.
  - **A.** Keep `parts`. Reword the ordinary uses of "part" that read as the
    term, such as the two parts of a Storybook id at
    `mokly-storybook-links.md:55-60`. Effort: Small.
  - **B.** `projects`. One cloud project would then hold several projects, and
    "the project" means the user's repository on many pages. Effort: Medium.
  - **C.** `products`. It clashes with the product screens and the product
    copy. Effort: Medium.
  - **D.** `targets`. It clashes with link targets and protected targets.
    Effort: Medium.
- **Left out:** `packages`, `apps`, `workspaces`, `sources`, `builds`,
  `sections`, `modules`, `setups`, and `catalogues`, because each clashes with
  an existing term.
- **Answer:** A, chosen by the user, Cal, on 2026-12-04. Rejected: B, C, and D.
  Reason: each other name clashes with a term that Mokly or Mokly Cloud
  already uses. Milestones 2 and 13 reword the ordinary uses. This plan has
  no ordinary use of the word.

### 10. React runtime of a side with two compilers

Withdrawn on 2026-12-05: answer A of Decision 7 keeps one compiler for each
side, so a side keeps one React runtime under the rules in force.

It asked which React runtime each compiler of a side renders with, and it
recommended B, one React runtime for each compiler.

### 11. Parts that share a folder but compile differently

Withdrawn on 2026-12-05: under answers A of Decisions 7 and 8, all parts of a
side have one compiler and one optional file, so parts that share a folder
compile in the same way.

It asked what each part gets from a folder that it shares with a part of
another compiler or another optional file, and it recommended D.

### 12. Story component uses across compilers

Withdrawn on 2026-12-05: under answer A of Decision 7, one compiler serves
every part of a side, so no use crosses compilers.

It asked what Mokly does with a use of a story component of the other
compiler, and it recommended A, a stated limit.

### 13. A generic field for the compiler

- **Severity:** Low. **Effort:** Medium.
- **Source:** Design, from the user's request of 2026-12-05: "I don't love
  `vite: true` though, what if we add other builders, can we make that a bit
  more generic?" The fifth options check of the same day gave the root
  question, options E and F, and the **Left out** list.
- **Category:** Docs or spec.
- **Location:** `packages/mokly/config.schema.json:132`, `Config.vite`,
  `ViteConfig`, and `ViteOptions` in
  `crates/mokly-catalogue/src/config_types.rs:38` and `:91-108`, the optional
  file API `@mokly/mokly/vite` in `packages/mokly/src/vite.ts`, the guides
  `docs/guides/authoring/config.md` and `docs/guides/authoring/vite.md`, and
  the protocol pages that name the field. 32 test and fixture files write the
  field, as `.context/config-parts/vite-config-writers.txt` lists. No
  repository catalogue sets it: neither `mokly.config.json` nor
  `examples/basic/mokly.config.json` has `vite`.
- **Terms:**
  - **Optional file:** the file that `vite.config` names. Its default export
    returns the Vite setup that Mokly uses.
- **Background:**
  - The top-level `vite` field is `true`, `false`, or an object with an
    optional `config` path. `true` or an object turns the Vite adapter on,
    and `config` names the optional file
    (`docs/protocol/mokly-vite-adapter.md:24-39`).
  - Without the field, or with `false`, Mokly compiles JavaScript with its own
    esbuild pipeline. The protocol calls it the esbuild path, and the guides
    call it the default compiler (`docs/guides/authoring/vite.md:29`).
  - The compiler also selects the stylesheet transform: the PostCSS module of
    each part on the esbuild path, or the setup under the Vite adapter.
  - `false` names no compiler. A configuration names Mokly's own compiler
    only by turning Vite off.
  - The Vite adapter page rejects webpack and Rspack adapters
    (`docs/protocol/mokly-vite-adapter.md:19-22`). So a third compiler needs a
    new decision first.
  - Answer A of Decision 7, of 2026-12-05, keeps one compiler for the whole
    catalogue, at the top level.
  - `vite` came with PR #664 and is on `main`. The project has no users, so a
    breaking change is acceptable.
  - The configuration key skips `vite: false` today
    (`crates/mokly-catalogue/src/config_types.rs:37`). A key that skips the
    default of a new field in the same way keeps the keys of the cloud
    contract fixtures.
- **Problem:** The field `vite` names one tool, and its off value names no
  compiler. So the configuration does not name the compiler that it selects,
  and a later compiler would need a second switch.
- **Impact if no action:** A later compiler, after its own decision, needs a
  second field and a rule for two switches that are both on. Until then,
  `vite: false` stays the only way to name Mokly's own compiler.
- **Root question:** How does a configuration select the one compiler of the
  whole catalogue, the default included, and give its options, so that a
  later compiler needs no second switch?
- **Shared assumptions:**
  - One compiler serves the whole catalogue. Source: answer A of Decision 7.
  - The optional file is an option of the Vite compiler, beside the field
    that selects it. Source: answer A of Decision 8, under which
    `vite.config` follows `vite`. Option F drops it.
  - Mokly's own compiler stays the default. Source:
    `docs/protocol/mokly-vite-adapter.md:13-17`.
  - A third compiler needs its own decision first. Source: the decision in
    force at `docs/protocol/mokly-vite-adapter.md:19-22`.
  - The configuration file holds the choice. Source: the core reads the
    configuration without Node, and the cloud build runner passes only
    `--config` (`crates/mkc-build-sandbox/src/publish.rs:66-78`). The
    **Left out** list gives the approaches that drop it.
- **Options:**
  - **A.** Keep `vite`. A later compiler then needs a second switch and a rule
    for two switches that are both on. Effort: Small.
  - **B.** One field, `compiler`, with a string or an object:
    `"compiler": "vite"`, or
    `"compiler": { "name": "vite", "config": "mokly.vite.ts" }`. Without the
    field, Mokly uses its own compiler, `"mokly"`. `config` names the
    optional file, and a `config` beside another `name` fails with
    `config-invalid`. A later compiler adds one value of `name` and its own
    options. `vite` goes with no alias, and the upgrade guide gives the step.
    Effort: Medium.
  - **C.** One object, `compiler`, keyed by the compiler:
    `"compiler": { "vite": { "config": "mokly.vite.ts" } }`, with
    `"compiler": "vite"` as the short form. The schema gives the options of
    each compiler their own type. Cost: an object with two keys would select
    two compilers, so the schema allows one key. Effort: Medium.
  - **D.** B, and the settings that only Mokly's own compiler uses move into
    its object: `"compiler": { "name": "mokly", "moduleResolution": { ... } }`.
    Today the Vite setup replaces each `moduleResolution` field except
    `packageRoots` and `sourcePackages`, and Mokly warns with
    `vite-replaced-setting`. D removes that warning for `moduleResolution`.
    Cost: `packageRoots` and `sourcePackages` serve both compilers, so they
    stay outside. `loaders` holds the `.css` and `.module.css` opt-outs, which
    still apply under Vite (`docs/protocol/mokly-vite-adapter.md:192-194`), so
    `loaders` must split. A change of compiler then moves settings, and the
    `postcss` field of each part, which Vite also replaces, cannot move under
    a top-level compiler. Effort: Large.
  - **E.** A plain string selects the compiler, `"compiler": "vite"`, and the
    options of each compiler sit in a field beside it, such as
    `"vite": { "config": "mokly.vite.ts" }`. Cost: the options of a compiler
    that is not selected need a warning or a new rejection. Effort: Medium.
    Added by the fifth options check of 2026-12-05.
  - **F.** A plain string selects the compiler, and the optional file becomes
    a part field. This brings back option E of Decision 5, with its rule for
    a setup that several parts share. It also goes against answer A of
    Decision 8, under which `vite.config` follows `vite`. Effort: Medium.
    Added by the fifth options check of 2026-12-05.
- **Left out:**
  - An alias that still accepts `vite`, because the project has no users. The
    old field then fails with `unknown configuration field: vite`, and the
    upgrade guide gives the step.
  - A default that Mokly detects from the repository, because the
    configuration then does not name its compiler.
  - A command-line flag or an environment value, because the cloud build
    runner passes only `--config`, and each side of a comparison reads its
    own configuration.
  - A configuration in code, because the core reads the configuration without
    Node.
- **Wider fix:** B, because one field with a name value covers every compiler,
  the default included.
- **Previous examples:** The `storybook` field already takes a string or an
  object (C15). Storybook's own `core.builder` takes a string or an object
  with `name`, and Mokly reads it
  (`packages/mokly/src/sidecar/storybook-vite-presets.ts:61-67`).
- **Related:**
  - Decision 5: option F here puts the optional file in the part, as option E
    of Decision 5 does, so the two answers must agree.
  - Decision 8: under its answer A, the optional file follows the field that
    holds the options of Vite. Under B, C, and D that field is `compiler`,
    and under E it stays `vite`.
- **Recommendation:** B, with the field name `compiler`, the default
  `"mokly"`, and the optional file as `compiler.config`, which only
  `"name": "vite"` allows. One string covers the common case, and the object
  holds the options of each compiler. The draft first proposed the name
  `builder` and the default `"esbuild"`. The fifth options check of
  2026-12-05 changed both, for these reasons:
  - `compiler`: the guides already call Mokly's own pipeline the default
    compiler (`docs/guides/authoring/vite.md:29`, `config.md:133` and `:138`,
    and `styles.md:199`).
  - Not `builder`: it clashes with Storybook's `core.builder`, which Mokly
    reads (`storybook-vite-presets.ts:61-67`).
  - Not `bundler`: Vite runs without bundling.
  - `"mokly"`: the Vite adapter page rejects esbuild plugins
    (`docs/protocol/mokly-vite-adapter.md:21-22`), so `"esbuild"` would
    promise esbuild options. The guides never name esbuild.
- **Action:** ask the user, because the user asked for this choice, and B
  renames a public field that is on `main`.
- **Answer:** B, chosen by the user, Cal, on 2026-12-06. One top-level field,
  `compiler`, holds a compiler name or an object: `"compiler": "vite"`, or
  `"compiler": { "name": "vite", "config": "mokly.vite.config.ts" }`. Without
  the field, Mokly uses its own compiler, named `"mokly"`. `config` names the
  optional file, and only `"name": "vite"` allows it. The field is
  catalogue-wide and top level in both shapes, under answer A of Decision 7.
  The `vite` field goes with no alias, so it fails with the existing
  `unknown configuration field: vite`, and the upgrade guide gives the step.
  The adapter keeps its name, "the Vite adapter". The `vite` field of the
  `bundle` request, `@mokly/mokly/vite`, and the warning codes keep their
  names. C45 and C46 give the details. Rejected: A, keep `vite`, C, an object
  keyed by the compiler, D, B with the settings of Mokly's own compiler in its
  object, E, a name beside a field of options for each compiler, and F, a
  name with the optional file as a part field. Reason, from the
  recommendation: one string covers the common case, and the object holds the
  options of each compiler, so a later compiler adds one name. Milestones 2,
  3, and 13 build it.

## Design

Each item below is my design call, made on 2026-12-03, unless it names a user
decision or another date. A call that changed for the answers of 2026-12-04,
2026-12-05, or 2026-12-06 says so with the words "Changed on" and the date.
Each such change is my call of that date. On 2026-12-05, answer A of Decision
7 withdrew design calls C33 to C44, and it undid each change of 2026-12-04
that came from answer B. Design calls C45 to C50 are my calls of 2026-12-06,
for the details that the answers of that day leave open. The documentation
milestones write the requirements, and the code milestones build them.

### Shape

- **C1.** The base folder field is `dir`. Its value is relative to the
  configuration file. Its default is the directory of the configuration file.
  Reason: roots already use `dir` for a directory relative to the
  configuration. "Base" means the comparison base everywhere in Mokly:
  `review.base`, the base side, and the base commit.
- **C2.** `parts` is an array. A part has no name and no id. A message names a
  part by its JSON path, such as `parts[1].renderer`. No part id enters a
  render key, a route, an artifact, or the read model. Reason: the array order
  is the configuration order that several rules use. No behaviour of this
  change needs a name, and a later part filter can add one without a breaking
  change.
- **C3.** The part fields are `dir`, `roots`, `renderer`, `postcss`,
  `stylesheets`, and `storybook`. The flat shape holds `roots`, `renderer`,
  `postcss`, `stylesheets`, and `storybook` at the top level. Its base folder is
  the directory of the configuration file, and `dir` exists only inside
  `parts`. A configuration with `parts` and a top-level part field fails with
  `config-invalid`. The message is
  `{field}: a configuration with parts sets this field in a part, not at the top level`.
  It names the first such field in the order `roots`, `renderer`, `postcss`,
  `stylesheets`, `storybook`. The schema rejects the same combination, so that
  editors show it. Reason: user decision E. The order gives one message for
  each configuration.
- **C4.** A part without `roots` has the root `specs` in its base folder.
  Reason: a flat configuration without `roots` has the same default.
- **C5.** The catalogue-wide fields are `$schema`, `repoRoot`, `colorSchemes`,
  `instanceNameProps`, `compiler`, `moduleResolution`, `review`, and `watch`.
  They sit at the top level in both shapes, and no part has them. Reason: user
  decision E says that the top level keeps only the settings for the whole
  catalogue, and answers A of Decisions 7 and 8 keep these fields there.
  `colorSchemes` stays because the read model and the cloud contract fixtures
  hold one scheme set, and an entry can opt out of a scheme. `review` stays
  because each side has one base, and `watch` stays because one watcher serves
  the catalogue, with repository-relative paths. C7 and C8 give the reasons for
  `moduleResolution` and `instanceNameProps`. Changed on 2026-12-04: answer A
  of Decision 8 gave the reasons of `colorSchemes`, `review`, and `watch`.
  Changed on 2026-12-05: the reason names answer A of Decision 7, which keeps
  `vite` here. Changed on 2026-12-06: answer B of Decision 13 names the field
  `compiler`.

Example of the flat shape:

```json
{
  "repoRoot": "../..",
  "roots": [{ "dir": "specs" }],
  "renderer": "renderer.tsx",
  "postcss": "postcss.config.mjs",
  "stylesheets": [{ "match": "**/*.html", "stylesheets": ["styles.css"] }],
  "storybook": {
    "config": ".storybook",
    "url": "https://storybook.example.com/"
  }
}
```

Example of the parts shape:

```json
{
  "colorSchemes": ["light", "dark"],
  "moduleResolution": { "packageRoots": ["."] },
  "parts": [
    {
      "dir": "docs/mockups",
      "roots": [{ "dir": "src/entries", "files": ["**/*.mockup.{ts,tsx}"] }],
      "renderer": "src/render.tsx",
      "stylesheets": [
        { "match": "**/*.html", "stylesheets": ["styles/base.css"] }
      ]
    },
    {
      "dir": "examples/basic",
      "roots": [{ "dir": "specs" }],
      "renderer": "renderer.tsx",
      "postcss": "postcss.config.mjs",
      "stylesheets": [{ "match": "**/*.html", "stylesheets": ["styles.css"] }]
    }
  ]
}
```

### Paths and catalogue-wide fields

- **C6.** These paths resolve from the part's base folder: `roots[].dir`,
  `renderer`, `postcss`, the local paths of its `stylesheets` rules, its
  `storybook` folder, and the stylesheet paths that the components of the part
  declare. The default Storybook folder, `.storybook`, also resolves from the
  part's base folder, under answer A of Decision 2. These paths resolve from
  the configuration directory: `repoRoot`, `parts[].dir`, `compiler.config`,
  and `moduleResolution.packageRoots`. These rules stay: `roots[].files` from
  the root, `watch.rules[].paths` from the repository root, and
  `sourcePackages` folders from the package root. React, React DOM, Vite, and
  the first `@storybook/react` lookup keep resolving from the configuration
  directory. Reason: user decision E for part paths. One side keeps one
  runtime, so a package lookup keeps one start. Changed on 2026-12-06: answer
  B of Decision 13 names `vite.config` `compiler.config`.
- **C7.** `moduleResolution` stays at the top level, under answer A of
  Decision 8. Reason: the esbuild path compiles one `bundle` request with one
  set of resolution options, one output program, and one React runtime.
  Settings for each part need one esbuild build for each part. A module that
  two parts import then compiles in two builds, so a registered value of one
  part cannot reach a screen of the other. The two repository catalogues differ
  only in the order of `.js` and `.jsx` in `resolveExtensions` and in
  `packageRoots`. Under the Vite adapter, each setup replaces all of these
  settings except `packageRoots` and `sourcePackages`. Changed on 2026-12-04:
  answer A of Decision 8 keeps the field here, and its rejected option D gave
  the reason of a module that two parts import.
- **C8.** `instanceNameProps` stays at the top level, under answer A of
  Decision 8. Reason: a use gets its name where it renders, and a screen of
  one part can render a story component of another part. One list gives one
  name for one use, where a list for each part would give two answers.
- **C9.** Each root belongs to its part. Each matched file belongs to the part
  of its root. An entry and its variants belong to the part of their source
  file. Discovery walks in configuration order. Reason: discovery already gives
  each file exactly one root.

### Stylesheet rules and renderers

- **C10.** A part's stylesheet rules apply only to the documents of its own
  entries. A `match` matches the full catalogue route `{path}/index.html`, and
  the first matching rule of the entry's part applies. A duplicate `match`
  inside one part fails as today. The same `match` in two parts is valid. The
  `$componentStylesheets` marker places the declared stylesheets of every
  component that the document renders, also of a component of another part.
  Each declared path resolves from the base folder of its own component's part.
  Reason: rules must not style another product, and a declared path belongs to
  its component.
- **C11.** A part's renderer wraps the React screen and component renders of
  the part's entries. A component that a document of another part uses, such
  as through an HTML screen, renders with the renderer of its own part. A story
  renders without a renderer, as today. On the esbuild path, every renderer
  bundles into the one graph of the side, with one React runtime. Reason: the
  folder graph rule in force already renders a component with the renderer of
  its own graph.
- **C12.** A screen or component document links the bundled stylesheet of the
  renderer of each part of its React content, in configuration order. A screen
  or component document with no React content links the stylesheet of its own
  part's renderer. Today such a document links the one renderer's stylesheet
  (`crates/mokly-graph/src/stylesheet_routes.rs:103-104`,
  `docs/protocol/mokly-vite-adapter-styles.md:163-165`). Under answer B of
  Decision 3, a story document links the stylesheet of its own part's
  renderer. An entry root drops only the closure of its own part's renderer.
  Under two or more Vite setups, each document links the copy of the renderer
  stylesheet of each part from the graph of that part, and a graph bundles a
  copy exactly when a document links it, under answer E of Decision 6. A
  renderer module that several parts name then delivers one stylesheet for
  each graph that bundles a copy of it, under the route rule of folder graphs.
  Reason: this extends the decision in force for folder graphs, PR #664
  decision 18e-7 F, from graphs to parts. Changed on 2026-12-06: answers B of
  Decision 3 and E of Decision 6 replace the two open questions of this call,
  and the route of the renderer module is no longer a fallback.
  Orchestrator design call of 2026-12-03, extending C12: a screen or component
  document links the renderer stylesheet of its own part first, then that of
  each other part of its React content, in configuration order. Reason: the
  document belongs to its own part, so it keeps its part's global CSS also
  when its only React content is a component of another part. Under answer E
  of Decision 6, such a document links the copy of its own part's graph.
  Changed on 2026-12-06: the last sentence names the answer of Decision 6.

### PostCSS modules and shared files

- **C13.** Each stylesheet delivery root transforms with the PostCSS module of
  its owner part. An entry module root and a stories file root belong to their
  own part. Under the Vite adapter, the setup takes the place of the module, as
  today. A message names a part's field, such as `parts[1].postcss` in the
  `vite-replaced-setting` warning. Reason: user decision E gives each part its
  PostCSS module. One module for each root keeps one route for each file.
- **C14.** Every stylesheet delivery root has one owner part. An entry module
  root or a stories file root belongs to its own part. A configured or
  declared stylesheet, a renderer, or a preview file takes the owner part of
  answer A of Decision 4: its one linking part, or among several linking parts
  the part with the deepest root that holds the file, then the part with the
  deepest setup folder that holds it, then the first linking part (C48). On
  the esbuild path, the owner part's module transforms the file once, at its
  one route. Under the Vite adapter, a configured or declared stylesheet takes
  the owner part's setup and bundles once. A renderer follows C12, and a
  preview file runs in the one graph of its folder. Reason: each root needs one
  module or setup, and answer F of 18e-7 of PR #664 keeps one build for each
  file. User decision E removes the first-folder step of today's location rule
  (`docs/protocol/mokly-vite-adapter-folder-graphs.md:45`). Changed on
  2026-12-06: the call states answer A of Decision 4.

### Storybook folders

- **C15.** Each part has at most one Storybook folder: its `storybook` field,
  or the default of answer A of Decision 2, `.storybook` in its base folder
  when that folder exists. `storybook` keeps its string and object forms, and
  `url` stays in the object form. A root without `dir` needs its part to name
  a Storybook folder. It takes its directories from that folder's `main.*`.
  Two parts can name one folder. They then share its preview, its read of
  `main.*`, and, under the Vite adapter, its setup and its graph. The stories
  of a part get the story URLs of that part's `url`. Reason: user decision E
  moves the field to the part, and decision 9 keeps its goal.
- **C16.** A configuration that still has `roots[].storybook` fails with
  `unknown configuration field: storybook`, with no warning and no migration.
  The upgrade guide gives the migration step. Reason: the configuration page
  has no warning or migration for a removed field
  (`docs/protocol/mokly-configuration.md:117-120`).

### Vite setups

- **C17.** `compiler` and `compiler.config` stay at the top level, because
  user decision E says that the top level keeps only the settings for the
  whole catalogue, and answers A of Decisions 7 and 8 keep them there. Each
  part has one setup: the merged setup of its Storybook folder, or else the
  app setup of its base folder, whose Vite root is that base folder. Parts
  with one setup share one graph. A catalogue with one setup keeps one graph.
  The files of a part run in the graph of its setup, and each part's renderer
  runs in that graph. A graph needs the renderer of a part to render when an
  entry of that part in the graph exports a screen or a component. It needs
  the renderer for its CSS when the stylesheet list selects the copy of that
  graph for a document, also when the graph renders only stories or HTML
  entries of the part. Reason: user decision E, "each part has its own
  setup". One graph for each setup keeps the folder graph rules in force.
  Changed on 2026-12-05: the reason names answers A of Decisions 7 and 8, and
  Decision 13 came. Changed on 2026-12-06: answer B of Decision 13 names the
  field `compiler`, and answers B of Decision 3 and E of Decision 6 add the
  compile of a renderer for its CSS.
- **C18.** The setup of the first part, in configuration order, whose files
  compile in a graph selects the one React runtime of every graph. Reason: one
  render needs one React. User decision E removes the first-root rule for React
  (`docs/protocol/mokly-vite-adapter-folder-graphs.md:55`), and the first part
  takes its place.
- **C19.** The optional file runs once for each setup. `app()` loads the Vite
  config of the folder's parent, or of the part's base folder for an app
  setup. Each call names that folder in `setupFolder`, under answer C of
  Decision 5 and C47. Reason: an app setup of a part loads the Vite config of
  its own base folder. Changed on 2026-12-06: the call names its setup folder.
- **C20.** A later graph's renderer route names its setup. A Storybook setup
  keeps today's route, `styles/{folder path}/{renderer module path}.css`. An
  app setup uses
  `styles/{base folder path}/vite-app/{renderer module path}.css`, with the
  folder escape of today's route. Reason: an app setup has no folder to name.
  The `vite-app` segment keeps its route apart from the module route of a file
  in the base folder. The open item
  `plans/follow-ups/route-naming-strategy-review.md` can change this form with
  the other routes.
  Orchestrator design call of 2026-12-03, extending C20: an app setup whose
  base folder is the repository root writes that empty path with the
  existing folder escape of an empty segment, `x~`, as
  `styles/x~/vite-app/{renderer module path}.css`. Reason: a route without a
  folder segment equals the module route of a file in a `vite-app` folder at
  the repository root, so the escape keeps the route apart from every module
  route. A real directory named `x~` keeps its name, so such a pair fails
  with the route collision diagnostic, as for every escaped segment.
- **C21.** The split clause names an app setup graph as
  `the Vite setup of {base folder}` in place of
  `the Storybook folder {folder}`. Reason: the clause names both graphs, and an
  app setup has no folder.
  Orchestrator design call of 2026-12-03, extending C21:
  `the Vite setup of {base folder}` replaces either graph slot of the clause,
  also the bare `{other folder}` of the other graph. Reason: the same.
- **C22.** Owner aliases stay a rule of Storybook folders, and an app setup
  owns no workspace package. Mokly builds owner aliases when two or more
  setups exist, also when one of them is an app setup. Today it builds them
  only for two or more Storybook folders
  (`packages/mokly/src/sidecar/vite-contexts.ts:55-58`). In the graph of an
  app setup, no owner aliases apply to a file of the workspace package that
  holds the setup's base folder. Storybook graphs keep answers B of 18e-5 and F
  of 18e-6 of PR #664. Reason: an app screen that imports the source of a
  component package then resolves that package's aliases, such as `@/`, as
  the package's own Storybook does. A `.storybook` folder at the repository
  root owns every workspace package that no deeper folder owns
  (`packages/mokly/src/sidecar/vite-owner-aliases.ts:21-58`), and this rule
  keeps its aliases away from the app's own package. A wider rule for every
  graph was left out, because it splits one package inside the graph of a
  central Storybook folder and has no rule for a tie.

### Keys, fixtures, and the base side

- **C23.** These keys include the settings of every part, with each part's
  effective Storybook folder and without `url`: the configuration key, the
  comparison policy, the kept-base key, the comparison fence, the stylesheet
  settings key, and the bundle cache key. One configuration key covers all
  parts. Reason: configuration edits are rare, and a key for each part adds
  complexity for no measured need.
- **C24.** The render input key of an entry includes the closure of its own
  part's renderer only. Reason: an edit of one part's renderer then moves only
  the keys of that part's views.
- **C25.** A configuration with one part keeps every route, every artifact
  path, and the read model. Its render keys and the `documentKey` values of the
  contract fixtures change once, when the configuration types change. Reason:
  each release already moves these keys, and old key bytes need a converter.
- **C26.** Each side of a comparison loads its own configuration, in either
  shape. Each side renders an entry with the setup of the entry's part on that
  side. Changes pairs entries by path, never by part. A base configuration
  that the current schema rejects, such as one with `roots[].storybook`, gives
  "Changes unavailable: base validation failed" under the rule in force. The
  early lease before the base configuration loads applies when any part of the
  working configuration needs it. A part needs it when it names a renderer, a
  PostCSS module on the esbuild path, or a local stylesheet under the Vite
  adapter. Reason: the comparison rules already read each side's own
  configuration.

### The sidecar request

- **C27.** The `bundle` request lists the parts in configuration order. It maps
  each entry module and stories file to its part. Milestone 6 adds each part's
  renderer. Milestone 10 adds each part's Storybook folder candidate and base
  folder. A screen or component render uses the renderer of the part of its
  handle's module. These fields go: `renderer`, `storybookFolders`,
  `viteInputs.entryFolders`, `viteInputs.storybookFolders`, and
  `TransformViteCssParams.rootStorybookFolder`. Reason: one request keeps one
  generation and one React runtime. The file map turns the folder maps into
  derived values, which the replaced-way rule deletes. Changed on 2026-12-08:
  Milestone 7 adds each part's Storybook folder candidate, under the
  orchestrator design call of that day in Milestone 7, and Milestone 10 adds
  each part's base folder.
- **C28.** A side keeps one PostCSS context for each attempt. Each
  `processCss` call names the module of its root's owner part. The sidecar keeps
  a prepared child for each pair of context and module. Reason: the sidecar
  already keys its children by context and module
  (`packages/mokly/src/sidecar/postcss.ts:125`), and each module then starts
  warm.

### Errors, types, and the cloud

- **C29.** The existing errors cover the collisions between parts:
  `duplicate-path`, `case-collision`, `duplicate-folder`, the root overlap, the
  duplicate root directory, and the route collision. A message names a setting
  by its JSON path, such as `parts[1].roots[0].dir`. A flat configuration keeps
  today's names. This change adds no error beyond the error of C3, the checks
  of answer E of Decision 1, and the checks of the `compiler` field of answer
  B of Decision 13 (C45). Reason: these errors already apply to every root of
  one catalogue, and parts have no names that can collide. Changed on
  2026-12-06: the checks of `compiler` came with answer B of Decision 13.
  Orchestrator design call of 2026-12-03, extending C29: in the parts shape,
  the configuration messages of a PostCSS module name `parts[{p}].postcss`,
  and the flat shape keeps today's names. The path message says
  `base-folder-relative` in place of `config-relative`:
  `postcss must name a base-folder-relative module inside repoRoot: {config-path}; choose an existing .ts, .mts, .js, .mjs or .cjs file`.
  Reason: C29 names each setting by its JSON path, and a part path resolves
  from the base folder of its part, which is the configuration directory in
  the flat shape.
- **C30.** `cargo xtask generate-types` generates the public `MoklyConfig` type
  and its parts from the Rust configuration types with `ts-rs`. It takes the
  place of the hand-written `packages/mokly/src/authoring/config.ts`. Reason:
  the `shared-types` skill moves a hand-written type to the generated set when
  the type changes. The hand-written type already lacks `vite`,
  `instanceNameProps`, and `$schema`.
- **C31.** Every push to `main` deploys Mokly Cloud. No `mkc-` crate reads a
  configuration field. The cloud build runner only passes `--config`
  (`crates/mkc-build-sandbox/src/publish.rs:40-83`), and
  `crates/mkc-publications` compares configuration paths only. In the contract
  fixtures under `crates/mkc-mokly-contract/fixtures`, only the document keys
  change, such as `documentKey` in `index-v10.json`, with the archives and
  checksums that hold them. `cargo xtask mokly-fixtures` regenerates them. The
  cloud mockup tests read the top-level `stylesheets` of the root configuration
  (`docs/mockups/src/_tests_/emails.test.ts:128-147`,
  `docs/mockups/src/_tests_/site-stylesheets.ts:51-69`). They keep working,
  because the root configuration keeps the flat shape in this change. A
  customer configuration with `roots[].storybook` stops loading, which the
  user accepted. Reason: these are the cloud's only links to the
  configuration.

### Sequencing

- **C32.** Milestones 3 to 11 build the behaviour of parts area by area. Until
  its milestone, an area keeps a temporary state from the list below. The
  status lines of the protocol pages say which behaviour is not built. Reason:
  this keeps each milestone small, it adds no temporary error, and no
  temporary state reaches `main`. The temporary states:
  - `ResolvedConfig::renderer()` and `postcss()` return the first part, in
    configuration order, that names a module. Milestones 8 and 9 delete them.
  - A document uses the rules of every part in configuration order.
    Milestone 5 deletes this.
  - Each Vite graph runs the first part's renderer. Milestone 7 deletes this.
  - Each resolved root keeps a copy of its part's Storybook folder.
    Milestone 11 deletes it.
  - The entries of a part without a Storybook folder run in the graph of the
    first part with one. Milestone 10 deletes this. Changed on 2026-12-08: so
    does the renderer of such a part without an entry module and without a
    stories file, under the orchestrator design call of that day in
    Milestone 7.

### The compiler of each part

These calls built answer B of Decision 7 from 2026-12-04. Answer A of
Decision 7 withdrew them on 2026-12-05. The fixes that the fourth options
check of 2026-12-04 gave to C35 and C36 went with them, because each fix
needs two generations in one side.

- **C33.** Withdrawn on 2026-12-05 with answer A of Decision 7.
- **C34.** Withdrawn on 2026-12-05 with answer A of Decision 7.
- **C35.** Withdrawn on 2026-12-05 with answer A of Decision 7.
- **C36.** Withdrawn on 2026-12-05 with answer A of Decision 7.
- **C37.** Withdrawn on 2026-12-05 with answer A of Decision 7.
- **C38.** Withdrawn on 2026-12-05 with answer A of Decision 7.
- **C39.** Withdrawn on 2026-12-05 with answer A of Decision 7.
- **C40.** Withdrawn on 2026-12-05 with answer A of Decision 7.
- **C41.** Withdrawn on 2026-12-05 with answer A of Decision 7.
- **C42.** Withdrawn on 2026-12-05 with answer A of Decision 7.
- **C43.** Withdrawn on 2026-12-05 with answer A of Decision 7.
- **C44.** Withdrawn on 2026-12-05 with answer A of Decision 7.

### The answers of 2026-12-06

Each call below is my design call of 2026-12-06.

- **C45.** The shape of `compiler`, under answer B of Decision 13. The string
  form and the `name` of the object form take the same names, `"mokly"` and
  `"vite"`, and the object form needs `name`. `config` is a
  configuration-relative path that names an existing regular file, under the
  path and traversal rules that `vite.config` has today (C6). An unknown name,
  and an option that the named compiler does not have, such as `config`
  beside `"name": "mokly"`, fail with `config-invalid` and name the setting.
  The schema rejects both, so that editors show them. Messages name
  `compiler.config` where they name `vite.config` today. The configuration
  key leaves the field out when it selects `"mokly"` with no options, as it
  leaves out `vite: false` today, so the contract fixtures keep their keys.
  Reason: one list of names serves both forms, and an object that always
  names its compiler reads as the string form does. Rejected: a default
  `name` in the object, because `{ "config": ... }` would then select a
  compiler that the configuration does not name.
- **C46.** The resolved configuration gives the selected compiler in place of
  `ResolvedConfig::vite()`, and each of its readers asks for the compiler.
  Reason: a later compiler then adds one case that each reader must handle,
  where a Vite switch would let a new compiler pass as Mokly's own compiler.
- **C47.** The new field of the optional file's call, under answer C of
  Decision 5, is `setupFolder`. Its value is the absolute path of the setup
  folder in the source root of the side, as `storybookFolder` is. The protocol
  calls this folder the setup folder, where Decision 4 says setup root.
  Reason: `setupFolder` pairs with `storybookFolder`, and it names the folder
  where the setup of the call starts, which is the folder whose Vite config
  `app()` loads. Rejected: `viteRoot`, because a setup can set another Vite
  root, `appFolder`, because a Storybook setup is not an app setup, and
  `setupRoot`, because "root" names a catalogue root in Mokly.
- **C48.** When two linking parts tie at a step of answer A of Decision 4,
  such as two parts with the same deepest setup folder, the first of them in
  configuration order owns the file. Reason: answer A ends with the first
  linking part, and the configuration order already settles the other choices
  among parts, such as React (C18).
- **C49.** A preview root drops only the files that the closures of the
  renderers of all parts with its Storybook folder hold, in the graph of that
  folder. A part with the folder by default counts too. With one renderer for
  the folder, this is the rule in force. Reason: under answer B of Decision 3,
  each story document links the renderer stylesheet of its own part, so each
  dropped file still reaches every story of the folder. Rejected: the closure
  of the first part's renderer, because the stories of another part could
  then lose a file that only the preview delivers to them.
- **C50.** The `compiler` field has its own protocol page,
  `docs/protocol/mokly-configuration-compiler.md`, and the protocol keeps "the
  esbuild path" as the name of the compile path of `"mokly"`. Reason: the
  field selects every compiler, not only the Vite adapter, so its home is the
  configuration contract, and the configuration page and the Vite adapter page
  stay under 250 lines. The term names the mechanism on many pages, and a
  rename changes no behaviour.

## Open questions outside the scope

These belong to the parent workspace. This plan has no TODO for them.

- Item 2: which Mokly screens the combined catalogue shows. Option B needs a
  part filter, and a filter needs a part name, which C2 does not add.
- Item 3: a strict build of the combined catalogue in the gate.
- The combined configuration needs one `moduleResolution`. The two
  configurations differ in the order of `.js` and `.jsx` in
  `resolveExtensions`. Only the root configuration sets `packageRoots`.
- Both catalogues put entries under `design/`.
  `examples/basic/specs/design/_folder.json` then also titles and orders the
  cloud's `design` entries. An entry with the same path in both catalogues
  fails with `duplicate-path`. One part can need a `path` prefix.
- The Mokly part needs `dir: "examples/basic"`, so that the declared paths of
  `examples/basic/specs/design/library/metadata.ts:54` resolve.
- These consumers name the two configurations:
  `apps/mockups/package.json:12-15`, `.github/workflows/preview.yml:71` and
  `:136`, `infra/scripts/capture-catalogue.py:168-199`, and the cloud mockup
  tests that read the root configuration's top-level `stylesheets`
  (`docs/mockups/src/_tests_/emails.test.ts:128-147`,
  `docs/mockups/src/_tests_/site-stylesheets.ts:51-69`).

## Milestone 1: Documentation of the configuration contract

Depends on: none

Action: docs implementor.

Files: under `docs/protocol`, `mokly-configuration-parts.md` (new),
`mokly-configuration.md`, `mokly-root-discovery.md`, `mokly-paths.md`,
`mokly-component-stylesheets.md`, `mokly-configuration-imported-styles.md`,
`mokly-instance-ids.md`, `mokly-configuration-module-resolution.md`, and
`mokly-build-warnings.md`.

These pages state the shape, the part fields, the paths, the membership, and
the checks. Each page keeps each decision in force next to its requirement,
without history. Each page stays at or under 250 lines. Each behaviour that a
later milestone builds gets a status line below the title, which links the
heading of that milestone.

- [x] Add `mokly-configuration-parts.md` with these sections:
  - [x] The two shapes with one example each (C3, C5), and the part fields and
        the base folder (C1, C4).
  - [x] The paths and their bases (C6), and membership and configuration order
        (C9).
  - [x] The catalogue-wide fields with the reasons of C7 and C8.
  - [x] The error and the message of C3, and the setting names of C29.
  - [x] Decision E with its rejected options A to D.
  - [x] The checks of answer E of Decision 1 in "Checks And Messages": an
        empty `parts`, and a `parts[{p}].dir` that is not an existing
        directory, fail with `config-invalid` and name their setting. A part's
        `dir` gets the existence, traversal, and link rules of `roots[].dir`
        and of the Storybook folder. Give the decision with its rejected
        options A to D.
  - [x] In "Paths", the default Storybook folder of answer A of Decision 2,
        `.storybook` in the part's base folder, with a link to
        `mokly-storybook.md#storybook-folders`.
  - [x] In "Catalogue-Wide Fields", a decision with the reason of each kept
        field under answer A of Decision 8, also of `colorSchemes`, `review`,
        and `watch` (C5). Add the decision of answer A of Decision 7: `vite`
        serves every part, with its rejected options B to E.
    - [x] That decision names `compiler`, the field of answer B of Decision
          13, in place of `vite`. Option E of Decision 7 is option B after
          the merge, so the page gives the rejected options B to D.
  - [x] Link the page from `mokly-configuration.md`. Leave
        `docs/protocol/README.md`, which lists pages selectively and has 250
        lines.
- [x] Update `mokly-configuration.md`:
  - [x] The field list, with `parts`, and with `storybook`, `renderer`,
        `postcss`, and `stylesheets` as part fields.
  - [x] "Shape" with the bases of C6, and "Validation" with the `storybook`
        settings as part fields.
  - [x] "Roots" with C15, and "Layout" with one part for each product.
- [x] `mokly-configuration.md`, "Validation": an empty `parts` and a part `dir`
      that is not an existing directory, under answer E of Decision 1.
- [x] `compiler` and `compiler.config` of answer B of Decision 13 in place of
      `vite` and `vite.config` in `mokly-configuration.md:47`, `:79`, `:138`,
      and `:146`, and in `mokly-configuration-parts.md:22` and `:118`, with
      the status lines that link Milestone 3. "Validation" also rejects a
      `compiler` value outside the rules of the new compiler page (C45, C50).
- [x] Update `mokly-root-discovery.md`:
  - [x] "Root Fields" without `storybook`, with `dir` from the part's base
        folder.
  - [x] Walks in configuration order, and the overlap message with
        `parts[{p}].roots[{n}]` in the parts shape.
  - [x] "Roots From `main.*`" with the part's folder. Mokly reads each folder
        once, also when several parts name it.
- [x] Update `mokly-paths.md`: the roots table, with `dir` from the part's base
      folder and needed unless the part names a Storybook folder. The roots of
      every part merge into one catalogue.
- [x] Update `mokly-component-stylesheets.md`: a declared path resolves from
      the base folder of its component's part, and the marker and the
      placement use the rules of the document's own part (C10).
- [x] Update `mokly-configuration-imported-styles.md`: configured paths from the
      part's base folder, and the PostCSS module of each root's owner part
      (C13, C14).
  - [x] The owner part of answer A of Decision 4 for a configured or declared
        stylesheet, a renderer, and a preview file: the linking parts, the
        setup folder, the steps, the tie rule of C48, and the decision with
        the rejected options B and C.
- [x] Update the decision "one top-level list serves every root" of
      `mokly-instance-ids.md:63-66` to every part, with the reason of C8.
- [x] Read `mokly-configuration-module-resolution.md` and
      `mokly-build-warnings.md`. Change each sentence that assumes one part.
- [x] Add the status lines. Each line links the milestone that builds its
      behaviour:
  - [x] Milestone 3 for the shape, the paths, and the checks.
  - [x] Milestone 4 for the Storybook folder, and Milestone 5 for the rules.
  - [x] Milestones 6 and 8 for the renderer, and Milestone 9 for the PostCSS
        module of each part.

## Milestone 2: Documentation of rendering, Storybook, Vite, and the other pages

Depends on: 1

Action: docs implementor. The groups below touch different pages, so several
docs implementors can run them in parallel.

These pages state the behaviour of parts in rendering, stylesheets, Storybook,
the Vite adapter, the sidecar, watch, comparison, and export. A page with 250
lines splits along a section when it grows, in the same change. These pages
have 250 lines today: `mokly-imported-styles.md`, `mokly-vite-adapter.md`,
`mokly-sidecar.md`, `mokly-runtime.md`, `mokly-package.md`,
`mokly-base-preparation.md`, `mokly-sidecar-postcss.md`, and
`mokly-storybook-failures.md`. Each changed page gets status lines, as in
Milestone 1.

- [x] Rendering and stylesheets:
  - [x] `mokly-rendering.md`: the renderer of each part (C11), and one graph
        with every renderer. The stylesheet list uses the rules of the entry's
        part and the renderer stylesheets of C12, with their decision text.
    - [x] The renderer stylesheet of a story document under answer B of
          Decision 3, in `mokly-renderer-stylesheets.md`: the stylesheet of its
          own part's renderer on every path, with the decision and its
          rejected options.
    - [x] The renderer stylesheet of a document without React content under
          answer E of Decision 6: the stylesheet of its own part's renderer,
          the copy of its own part's graph under the Vite adapter.
  - [x] `mokly-imported-styles.md`: the delivery roots with the renderer of
        each part, the closure removal of C12, the owner part of C14, the
        PostCSS module of C13, and the later-graph routes of C20. Split the
        page.
    - [x] The closure removal for preview and story stylesheets under answer B
          of Decision 3: an entry module root and a stories file root drop the
          closure of their own part's renderer, and a preview root drops the
          files of C49, also under folder graphs.
    - [x] The owner part of a stylesheet that one part links and another part
          holds, or that several parts link: the link to the owner part rule
          of answer A of Decision 4.
    - [x] The renderer roots under answer E of Decision 6, in
          `mokly-imported-styles.md` and
          `mokly-imported-styles-graph-routes.md`: one root for each graph
          whose copy a document links, and the module route for the first
          such graph.
  - [x] `mokly-imported-styles-postcss.md` and `mokly-sidecar-postcss.md`: the
        module of each root's owner part, and the contexts and prepared modules
        of C28.
  - [x] `mokly-html-components.md` and `mokly-components.md`: a component of
        another part renders with its own part's renderer (C11). Put the split
        clause of C21 in `mokly-components.md:150-156`.
  - [x] Read these pages, and change each sentence that assumes one renderer,
        one PostCSS module, or one rule list:
        `mokly-imported-styles-errors.md`, `mokly-imported-styles-modules.md`,
        `mokly-imported-assets.md`, `mokly-css-attribution.md`,
        `mokly-css-attribution-rules.md`, `mokly-pages.md`,
        `mokly-public-closure.md`, `mokly-design-components.md`,
        `mokly-component-changes.md`, `mokly-component-usage-records.md`,
        `mokly-source-protection.md`, `mokly-document-safety.md`, and
        `mokly-artifact-paths.md`.
- [x] Storybook:
  - [x] `mokly-storybook.md`, "Storybook Folders": the part's folder (C15), and
        decision 9 as "a part names its Storybook folder". The rejected
        alternative is a folder for each root.
    - [x] The default folder of answer A of Decision 2, at `:31-32`: a part
          without `storybook` uses `.storybook` in its base folder, when that
          folder exists. Give the decision with its rejected options B to F.
  - [x] `mokly-storybook-links.md`: `url` in the part's `storybook` object,
        `parts[{p}].storybook.url` in the error, and keys with each part's
        effective folder.
  - [x] `mokly-storybook-main.md`: the reads before discovery for a part (C15).
  - [x] Read `mokly-storybook-setup.md` and `mokly-storybook-failures.md`.
        Change each sentence that assumes a root's folder or one renderer.
- [x] Vite adapter:
  - [x] `mokly-vite-adapter.md`: "The Setup" with the setup of each part
        (C17), the Vite root of an app setup, and React (C18). "Replaced
        Settings" with a part's `postcss` (C13). Split the page.
  - [x] `mokly-vite-adapter-folder-graphs.md`: one graph for each setup (C17).
        "The Graph Of Each File" loses the first-root rules at lines 37-39,
        41-47, and 54-58. It gains the owner part of C14 for a stylesheet that
        no graph imports, and the renderer of each part. "Workspace Package
        Aliases" gains the rule of C22.
    - [x] The setup of a stylesheet that no graph imports: the setup of its
          owner part under answer A of Decision 4.
    - [x] The rule of the graphs that need the renderer of a part, at
          `mokly-vite-adapter-folder-graphs.md:49-50`, and C17, under answer
          E of Decision 6 and answer B of Decision 3: a graph also needs the
          renderer for its CSS when the stylesheet list selects its copy.
  - [x] `mokly-vite-adapter-storybook.md`: the folders of the parts, and the
        optional file (C19).
    - [x] The default folder of answer A of Decision 2 at `:30-40`: a part
          without `storybook` uses `.storybook` in its base folder, which
          selects Storybook's merged setup.
    - [x] The `setupFolder` field of the optional file's call, under answer C
          of Decision 5 and C47, with the decision and its rejected options.
    - [x] `compiler.config` of answer B of Decision 13 in place of
          `vite.config` at `:136`.
  - [x] `mokly-vite-adapter-styles.md`: the renderer stylesheets of each part
        and graph (C12), a stylesheet that no graph imports (C14), the order of
        graphs by the first part that uses their setup, and the route of C20.
    - [x] The renderer stylesheet of a story document under answer B of
          Decision 3: the copy of its own part's graph, and the compile of a
          story-only graph for its CSS.
    - [x] The setup of a stylesheet that no graph imports: the link to the
          folder graph rule, which gives the setup of the owner part of
          answer A of Decision 4.
    - [x] The renderer stylesheet of an HTML-only part under two or more
          setups, under answer E of Decision 6: a graph bundles a copy exactly
          when a document links it, and a document without React content
          links the copy of its own part's graph.
    - [x] State the extension of C12 of 2026-12-03: a document links the
          renderer stylesheet of its own part first. Leave the copy of that
          stylesheet to Decision 6.
  - [x] `mokly-vite-adapter-inputs.md`: the candidate folders of the parts, the
        Vite config candidates of each app setup's base folder, and the base
        side with its own parts.
  - [x] `mokly-vite-adapter-graph-splits.md`: the clause of C21.
  - [x] Read `mokly-vite-adapter-storybook-mocks.md`. Change each sentence that
        assumes the folders of roots.
  - [x] State the `compiler` field of answer B of Decision 13 in place of "The
        `vite` Field" of `mokly-vite-adapter.md` (`:24-39` and `:68`), with the
        decision and its rejected options. The field moves to the new page
        `mokly-configuration-compiler.md` (C50), and the adapter page keeps
        "Selecting The Adapter" with the `config` option.
        `mokly-vite-adapter-inputs.md:124` and
        `docs/architecture/package-boundary.md:19` name the new field in place
        of `vite`, with status lines that link Milestone 3.
- [x] Sidecar, runtime, and package:
  - [x] `mokly-sidecar.md`: the `bundle` row with the parts and each file's
        part (C27), the `transformViteCss` row with the setup of the owner
        part, and the `processCss` and `prepareContext` rows (C28).
  - [x] `mokly-sidecar-modules.md`, `mokly-sidecar-pool.md`, `mokly-runtime.md`,
        `mokly-package.md`, and `mokly-authoring.md`: the renderer and the
        PostCSS module of each part.
  - [x] Read `mokly-sidecar-recipes.md`, `mokly-sidecar-plans.md`,
        `mokly-sidecar-render-records.md`, `mokly-entry-modules.md`, and
        `packed-consumer-smoke.md`. Change each sentence that assumes one
        renderer.
- [x] Watch, comparison, base, and export:
  - [x] `mokly-watch.md`: the renderer closure of the entry's part (C24), and
        the modules and stylesheets of every part.
  - [x] `mokly-comparison.md`, `mokly-comparison-reuse.md`, and
        `mokly-base-preparation.md`: each side loads its own configuration
        (C26). The keys use each part's effective folder (C23). The early
        lease follows C26.
  - [x] `mokly-export-fingerprint.md`: the renderer, the rules, and the
        modules of every part.
  - [x] Read `mokly-watch-runtime.md`, `mokly-watch-denial.md`,
        `mokly-comparison-packages.md`, `mokly-base-dependencies.md`,
        `mokly-export-public-files.md`, and `mokly-export-safety.md`. Change
        each sentence that assumes one part.
- [x] Architecture: update `docs/architecture/package-boundary.md` and
      `docs/architecture/rust-core.md` where a boundary names one renderer or
      one PostCSS module.
- [x] Cloud: read `cloud/mockup-tooling.md`, `cloud/mockups.md`,
      `cloud/mockup-baselines.md`, `cloud/site-mockups.md`,
      `cloud/shared-control-rendering.md`, `cloud/cloud-build-runner.md`,
      `cloud/design-tokens.md`, and `cloud/mockup-verification.md`. They
      describe the root configuration, which keeps the flat shape, so expect no
      change.
- [x] Rewrite each decision in force that this change replaces. Option E of
      2026-12-03 replaces the first five. Its text names
      `mokly-vite-adapter-folder-graphs.md:38`, `:45`, and `:55`, so it also
      replaces the decisions at `:94-100` and `:102-106`:
  - [x] Decision 9, `mokly-storybook.md:37-39` (C15).
  - [x] The entries of a root without a folder,
        `mokly-vite-adapter-folder-graphs.md:78-82` (C17).
  - [x] The rejected "renderer field for each folder", `:84-87` (C11).
  - [x] The file that no rule places, `:94-100`. With parts, each file that
        the adapter compiles has a part or an importer (C14, C17).
  - [x] React from the first folder, `:102-106` (C18).
  - [x] The stylesheet that no graph imports, `:90-93`, under answer A of
        Decision 4: the setup of its owner part. The decision of answer A
        stands next to the owner part rule in
        `mokly-configuration-imported-styles.md`.
  - [x] The story document rule, `mokly-renderer-stylesheets.md:63-73`, under
        answer B of Decision 3, with answer E of Decision 6 in one decision:
        every screen, component, and story document of a part links the
        stylesheet of its own part's renderer.
- [x] Add the status lines that link Milestones 4 to 11.
- [x] Under answer A of Decision 9, reword each ordinary use of "part" that
      reads as the term:
  - [x] The two parts of a Storybook id, `mokly-storybook-links.md:54-62`.
  - [x] "the unavailable part" and "the missing part", `mokly-sidecar.md:17`
        and `:216`.
  - [x] The "sidecar part" of a document, `mokly-render-store.md:49-54`.
  - [x] "the part before the first segment", `mokly-root-discovery.md:170`.
  - [x] Each other use that a search of `docs/protocol` and
        `docs/architecture` for "part" and "parts" finds. Keep the Canvas
        viewer parts of the design library pages, the CSS `::part()`
        selector, and phrases such as "part of the key", which do not read as
        the term. The search also reworded `mokly-terminal-errors.md`,
        `mokly-storybook-failures.md`, `mokly-entry-modules.md`,
        `mokly-variants.md`, and `mokly-runtime.md`. It kept the two parts of
        the repository in `repository-layout.md`, the pieces of the viewer
        and of CI reports, and phrases such as "part of".

## Milestone 3: Parts shape and path bases

Depends on: 2

Action: non-ui implementor. The external docs implementor updates the field
tables of `docs/guides/authoring/config.md`.

Files: `packages/mokly/config.schema.json`,
`crates/mokly-catalogue/src/{config_types,config,config_paths,config_inputs,config_postcss,config_validation,config_warnings,storybook_links,discovery,discovery_walk}.rs`
and a new parts module,
`crates/mokly-render/src/{declarations,stylesheets,bundle_inputs}.rs`,
`crates/mokly-graph/src/{config_key,session_proof,styles}.rs`,
`crates/mokly-cli/src/{serve_base_key,serve_changes_native,changes_base_sources}.rs`,
`packages/mokly/src/authoring/config.ts`, `packages/mokly/src/index.ts`, and a
new generated folder, `xtask/src/artifacts.rs`,
`tests/helpers/guides_reference.ts`, `docs/guides/authoring/config.md`,
`crates/mkc-mokly-contract/fixtures`, and the files that write the
configuration field `vite`.

The schema and the core accept the parts shape and the `compiler` field. Every
path of a part resolves from its base folder, and every key covers every part.
`storybook` stays on roots until Milestone 4. The renderer, the PostCSS
module, and the rules keep the temporary states of C32.

- [x] Schema: add `parts` with the part fields, and keep the flat fields at the
      top level. Reject both shapes (C3). Keep `roots[].storybook` until
      Milestone 4.
  - [x] Keep `configObjects` in `tests/helpers/guides_reference.ts` able to find
        the part fields. It follows `properties` and `items` only, not `$ref`.
  - [x] Keep `unknown configuration field: {field}` for an undeclared field in
        both shapes, also inside a part
        (`crates/mokly-catalogue/src/config_validation.rs:36-43`).
  - [x] Replace `vite` with `compiler` of answer B of Decision 13
        (`packages/mokly/config.schema.json:132`): a name, `"mokly"` or
        `"vite"`, or an object with a required `name` and, only beside
        `"name": "vite"`, `config` (C45).
- [x] Types and parsing: add the part type and `Config.parts`. Check the rule
      of C3 before the schema check, as `config_postcss::shape` does, so that
      its message wins. Check the duplicate `match` values and the root globs
      of each part.
  - [x] Compare the authored text of `roots[].dir` for a repeated directory
        only inside one part. Keep the check of the resolved directory across
        all parts. Test two parts that both write `{ "dir": "specs" }` with
        different base folders.
  - [x] Replace `Config.vite`, `ViteConfig`, and `ViteOptions`
        (`config_types.rs:38` and `:91-108`) with the `compiler` field and its
        types, and move their readers `config_inputs.rs:62` and
        `crates/mokly-graph/src/config_key.rs:14`. Name `compiler.config` in
        the messages that name `vite.config` (`config_inputs.rs:68`). The
        configuration key leaves the field out when it selects `"mokly"` with
        no options, as it leaves out `vite: false` today
        (`config_types.rs:37`), so the contract fixtures keep their keys
        (C45). The generated configuration type of C30 follows.
  - [x] Replace `ResolvedConfig::vite()` (`config_types.rs:238-241`) with an
        accessor of the selected compiler, and move its 20 readers in the
        files that the replaced ways list (C46).
- [x] Resolution: resolve the parts in configuration order, each with its base
      folder, renderer, PostCSS module, rules, and roots. Give each resolved
      root its part. Resolve the flat shape to one part (C3, C4, C9).
- [x] Path bases (C6):
  - [x] Resolve each part path from the part's base folder. Keep the
        configuration directory for `repoRoot`, `parts[].dir`, `compiler.config`,
        and `packageRoots`.
    - [x] Resolve `compiler.config` of answer B of Decision 13 in place of
          `vite.config` from the configuration directory.
  - [x] Resolve each declared stylesheet from the base folder of its
        component's part (`crates/mokly-render/src/declarations.rs:49` and
        `:76`, `crates/mokly-graph/src/styles.rs:104-139` and `:199-238`).
  - [x] Delete the configuration-directory base for part paths.
- [x] Messages (C13, C29): name `parts[{p}].{field}` in the parts shape, in
      each message and warning that names a root, the renderer, the PostCSS
      module, or a rule. Give the `stylesheet-extglob` warning for each rule of
      each part.
  - [x] Change the path message of `postcss` in
        `crates/mokly-catalogue/src/config_postcss.rs:71` from
        `config-relative` to `base-folder-relative`, and name
        `parts[{p}].postcss` in the parts shape (the extension of C29). Move
        its tests: `crates/mokly-catalogue/src/_tests_/config_postcss_tests.rs:61`,
        `:85`, and `:123`, and `crates/mokly-cli/tests/final_render_tests.rs:54`
        and `:58`.
- [x] The checks of answer E of Decision 1:
  - [x] Schema: `parts` has `minItems: 1`, as `roots` has.
  - [x] One directory check for `roots[].dir`, `parts[].dir`, and the
        Storybook folder, with the existence, traversal, and link steps of
        `root_directory` and `storybook_folder` in
        `crates/mokly-catalogue/src/config_paths.rs:18-72`. Each failure is
        `config-invalid` and names its setting.
  - [x] Tests, in `crates/mokly-catalogue`: an empty `parts` fails and names
        `parts`. Break: it loads as an empty catalogue. A `parts[1].dir` that
        does not exist fails and names `parts[1].dir`. Break: the error names
        a path below it. A `parts[1].dir` that is a link out of `repoRoot`
        fails as a root `dir` does. Break: the link rules of the two fields
        differ.
- [x] Keys (C23): include every part in `crates/mokly-graph/src/config_key.rs`,
      `crates/mokly-graph/src/session_proof.rs`,
      `crates/mokly-cli/src/serve_base_key.rs`,
      `crates/mokly-cli/src/serve_changes_native.rs`,
      `crates/mokly-render/src/stylesheets.rs:50-63`, and `cache_key` of
      `crates/mokly-render/src/bundle_inputs.rs`.
- [x] Make `configured_sidecar` in
      `crates/mokly-cli/src/changes_base_sources.rs:175-180` check every part
      (C26).
- [x] Add the first two temporary states of C32.
- [x] Generate the configuration type (C30):
  - [x] Derive `ts-rs` types for the configuration types, and generate them
        into a folder under `packages/mokly/src/generated`.
  - [x] Export them from `packages/mokly/src/index.ts`, and delete
        `packages/mokly/src/authoring/config.ts`.
  - [x] Add the folder to `generated_sources` and to its check in
        `xtask/src/artifacts.rs`.
- [x] Update the field tables of `docs/guides/authoring/config.md` with `parts`
      and the part fields, so that `tests/guides_reference.test.ts` passes.
  - [x] `compiler` in place of `vite` in the table at `:236`, in the change
        that renames the schema field.
- [x] Move each file that writes the configuration field `vite` to
      `compiler`, with every assertion: 7 Rust test files, 9 Node fixtures,
      and 16 Node test files. `.context/config-parts/vite-config-writers.txt`
      lists them. `vite: true` and `vite: {}` become `"compiler": "vite"`,
      `vite: { "config": ... }` becomes
      `"compiler": { "name": "vite", "config": ... }`, and `vite: false`
      becomes no field. The `vite` field of the `bundle` request and the npm
      package `vite` stay. A top-level `vite` then fails with
      `unknown configuration field: vite`. Update the README of
      `crates/mokly-catalogue` at `:279`.
  - [x] Tests, in `crates/mokly-catalogue`: a top-level `vite` fails with
        `unknown configuration field: vite`. Break: it loads. `config` beside
        `"name": "mokly"` fails with `config-invalid`, and the message names
        `config`. Break: it loads. `"compiler": "mokly"` and no field give the
        same configuration key. Break: the keys differ.
- [x] Tests, each at the lowest level that fails without the change:
  - [x] A configuration with both shapes fails with the message of C3, in
        `crates/mokly-catalogue`. Break: such a configuration loads.
  - [x] A part with `dir` resolves its root, renderer, PostCSS module, and
        configured stylesheet from that folder. It resolves `vite.config` and
        `packageRoots` from the configuration directory. Break: a part path
        resolves from the configuration directory.
    - [x] The test names `compiler.config` of answer B of Decision 13 in place
          of `vite.config`.
  - [x] A component of a part with `dir` declares a stylesheet relative to that
        folder, and its document links the stylesheet, in
        `crates/mokly-render/tests/integration/declaration_tests.rs`. Break:
        the declared path resolves from the configuration directory.
  - [x] An edit of the second part's renderer path moves the configuration
        key. Break: a key reads only the first part.
  - [x] An error in a part names `parts[{p}]`. Break: the message names
        `roots[{n}]` without its part.
- [x] Run `cargo xtask mokly-fixtures`. Commit its output when it changes.
- [x] Update the Key Code of the READMEs of `crates/mokly-catalogue`,
      `crates/mokly-graph`, and `crates/mokly-render`.
- [x] Remove or narrow each status line that links this milestone.

## Milestone 4: Storybook folder on the part

Depends on: 3

Action: non-ui implementor. The external docs implementor updates the field
tables of `docs/guides/authoring/config.md`. Runs in parallel with Milestone 5.

Files: `packages/mokly/config.schema.json`,
`crates/mokly-catalogue/src/{config_types,config,config_paths,config_validation,config_warnings,storybook_links,storybook_roots,discovery,discovery_walk}.rs`,
`crates/mokly-graph/src/render_preparation.rs`, the generated configuration
type, the test files below, `docs/guides/authoring/config.md`,
`crates/mkc-mokly-contract/fixtures`. This milestone does not change
`crates/mokly-render`.

The `storybook` field moves from the root to the part. Under the Vite adapter,
the folders of the parts form the graphs. The entries of a part without a
folder run in the graph of the first part with one until Milestone 10.

- [x] Schema: add `storybook` to the part and to the top level of the flat
      shape. Delete it from roots. A root without `dir` needs its part's
      `storybook` (C15).
- [x] Core:
  - [x] Delete `RootConfig.storybook`, and resolve the part's folder from its
        base folder.
  - [x] Move `url` and the story URLs to the part.
  - [x] Name `storybook`, `storybook.url`, `parts[{p}].storybook`, and
        `parts[{p}].storybook.url` in messages.
  - [x] Put each part's effective folder into the keys, without `url`
        (`storybook_links.rs:24-50`).
- [x] Reads before discovery (`storybook_roots.rs:213-286`): a root without
      `dir` reads its part's `main.*`, and a part with `url` reads `main.*` for
      the titles. Mokly reads each folder once.
- [x] Give each resolved root a copy of its part's folder (C32), so that the
      readers in `crates/mokly-graph` and `crates/mokly-render` keep working.
      Move the readers in `crates/mokly-catalogue` to the part:
      `config_warnings.rs:56-60`, `discovery.rs:137` and `:183`,
      `config_types.rs:244-255`, and `storybook_roots.rs`.
- [x] The default folder of answer A of Decision 2: a part without
      `storybook` uses `.storybook` in its base folder, when that folder
      exists, in `config.rs:164` and
      `crates/mokly-graph/src/render_preparation.rs:52-57`.
  - [x] The configuration of `tests/sidecar_storybook_folders.test.ts:40-75`
        sits in `tools/`, and its second root uses the repository's
        `.storybook` by default. Its second part then names that folder, as
        `storybook: "../.storybook"`, or sets `dir: ".."`, so that its
        assertions stay.
  - [x] Test, in `crates/mokly-catalogue`: a part whose base folder holds
        `.storybook` gets that folder without the field, and a flat
        configuration in a subfolder no longer takes the repository's
        `.storybook`. Break: the default folder is the repository's
        `.storybook`.
- [x] Move each Node file that authors `roots[].storybook` to the part's field,
      with every assertion. A configuration whose roots name several folders
      becomes one part for each folder, each with the same renderer and rules.
      `tests/fixtures/design/expectations.json` and
      `examples/basic/specs/design/canvas/stories/_folder.json` stay, because
      their `storybook` is a view fact and an entry slug, not the field.
  - [x] 18 tests under `tests/`: `sidecar_storybook_changes`,
        `sidecar_storybook_discovery_changes`, `sidecar_storybook_folders`,
        `sidecar_storybook_reads`, `sidecar_storybook_roots`,
        `sidecar_vite_folder_graph_story_uses`, `sidecar_vite_storybook_cli`,
        `storybook_base_dependencies`, `storybook_framework_links`,
        `storybook_links_serve`, `storybook_links`,
        `storybook_main_unreadable`, `storybook_mock_warning`,
        `storybook_preview_changes`, `storybook_preview_module_styles`,
        `storybook_preview_styles`, `storybook_renderer_styles`, and
        `storybook_stylesheet_setups`, each with `.test.ts`.
  - [x] The fixture builders `tests/fixtures/storybook_folder_graphs.ts`,
        `storybook_vite.ts`, `storybook_stylesheet_setups.ts`, and
        `storybook_renderer_styles.ts`, and
        `tests/browser/storybook_links_fixture.ts`.
- [x] Move the 25 Rust test files that build `RootConfig` with `storybook` or
      author `roots[].storybook`:
  - [x] 8 in `crates/mokly-catalogue`: `config_tests.rs`,
        `config_storybook_url_tests.rs`, `storybook_links_tests.rs`,
        `tests/config_storybook_tests.rs`, `declared_controls_tests.rs`,
        `discovery_tests.rs`, `protection_tests.rs`, and `reference_tests.rs`.
  - [x] 4 in `crates/mokly-cli`: `tests/build_tests.rs`,
        `tests/changes_build_tests.rs`, `_tests_/serve_base/policy_tests.rs`,
        and `serve_watch_tests.rs`.
  - [x] 4 in `crates/mokly-render`: `key_fallback_tests.rs`,
        `preview_stylesheet_tests.rs`, `storybook_cache_tests.rs`, and
        `bundle_inputs_tests.rs`.
  - [x] `crates/mokly-graph/src/_tests_/policy_paths_tests.rs`,
        `crates/mokly-html/src/_tests_/support.rs`, 5 files in
        `crates/mokly-static`, and 2 files in `crates/mokly-watch`.
- [x] Delete the old way: `RootConfig.storybook`, the root `storybook` of the
      schema and of the generated type, and the messages with
      `roots[{n}].storybook`. Search `docs/`, `plans/`, and every `README.md`
      for the old field. Record each plan edit for the pull request.
- [x] Test: two parts that name two folders give each part's stories the
      preview of their own folder, in `tests/sidecar_storybook_folders.test.ts`.
      Break: a story gets the preview of the other part.
- [x] Update the field tables of `docs/guides/authoring/config.md`: the root
      table loses `storybook`, and the part and top-level tables gain it.
- [x] Run `cargo xtask mokly-fixtures`, and commit its output.
- [x] Update the README of `crates/mokly-catalogue`.
- [x] Remove or narrow each status line that links this milestone.

## Milestone 5: Stylesheet rules of each part

Depends on: 3

Action: non-ui implementor. Runs in parallel with Milestones 4, 6, and 7.

Files: `crates/mokly-graph/src/{styles,document_composition,planning}.rs` and
`crates/mokly-render/src/declarations.rs`.

Each document uses the rules of its entry's part (C10).

- [x] Compile the matchers of each part. Link the first matching rule of the
      entry's part (`crates/mokly-graph/src/styles.rs:43-64` and `:156-255`,
      `document_composition.rs:53-71`).
- [x] Place the declared stylesheets of every rendered component at the marker
      of the entry's part, each from its own component's part.
- [x] Delete the rule state of C32.
- [x] Test: two parts have rules with the same `match` and different files.
      Each entry links only the files of its own part. Break: a rule of the
      other part applies.
- [x] Update the README of `crates/mokly-graph`.
- [x] Remove or narrow each status line that links this milestone.

## Milestone 6: Renderer of each part in the request and on the esbuild path

Depends on: 4

Action: non-ui implementor. Runs in parallel with Milestone 5. It waits for
Milestone 4, because both milestones edit
`crates/mokly-render/src/_tests_/bundle_inputs_tests.rs` and Node tests that
build both a configuration and a `bundle` request.

Files: `crates/mokly-sidecar/src/bundle_params.rs` and
`packages/mokly/src/generated/sidecar`,
`crates/mokly-render/src/{bundle_inputs,definitions}.rs`,
`crates/mokly-catalogue/src/prepare_definitions.rs`,
`packages/mokly/src/sidecar/{bundle-entry,render,render-session,bundle-recipe,vite-context,vite-entries}.ts`,
about 60 Node test files and 36 Rust test files that build a `bundle` request.

The request names the parts and each file's part. The sidecar wraps each
render with its part's renderer (C11, C27).

- [x] Replace the request field `renderer` with the list of parts, each with
      its renderer. Add the map from each entry module and stories file to its
      part. Run `cargo xtask generate-types`.
- [x] Fill both from the configuration in
      `crates/mokly-render/src/bundle_inputs.rs`.
- [x] On the esbuild path, the virtual entry imports each renderer once and
      exports it by part (`bundle-entry.ts:18-77`). A screen or component
      render uses the renderer of the part of its handle's module
      (`render.ts:57-58`).
- [x] Describe when any part names a renderer
      (`crates/mokly-render/src/definitions.rs:21`,
      `crates/mokly-catalogue/src/prepare_definitions.rs:40`).
- [x] Put the parts and the file map into the identity in `bundle-recipe.ts`.
      Classify them as setup inputs in `vite-context.ts`.
  - [x] My call of 2026-12-08: `parts` is a setup input, as `renderer` was.
        The file map is not, as the entry files and the stories folder map
        are not, so a new entry file and a `transformViteCss` setup without
        files reload no setup (`mokly-vite-adapter-inputs.md`, "Inputs And
        Serve").
- [x] Under several Vite graphs, run the first part's renderer in each graph
      until Milestone 7 (C32).
  - [x] My call of 2026-12-08: the one graph of a single setup also runs the
        first part's renderer, as C32 says for each Vite graph, so only the
        esbuild path wraps each render with the renderer of its own part.
- [x] Move each test that builds a `bundle` request with `renderer`, with
      every assertion.
- [x] Test, in `crates/mokly-render/tests/integration/renderer_path_tests.rs`,
      which runs the core and the sidecar together. Two parts with two
      renderers wrap their own screens. A component that an HTML screen of the
      other part uses renders with its own part's renderer. Break: one renderer
      wraps every entry.
- [x] Update the READMEs of `crates/mokly-sidecar` and
      `packages/mokly/src/sidecar`.
- [x] Remove or narrow each status line that links this milestone.

## Milestone 7: Renderer of each part in Vite graphs

Depends on: 6

Action: non-ui implementor. Runs in parallel with Milestone 5.

Files: `packages/mokly/src/sidecar/{vite-entries,bundle-entry,vite-fetch,vite-graph,vite-renderer,vite-evaluate,vite-recipe}.ts`,
`crates/mokly-sidecar/src/vite_folder_graph.rs` and its generated type,
`crates/mokly-render/src/vite_folder_graphs.rs`, and, from the orchestrator
design call of 2026-12-08, `crates/mokly-sidecar/src/bundle_params.rs` with the
generated `BundlePart` and `crates/mokly-render/src/bundle_inputs.rs`.

A graph runs the renderer of each part whose entries it compiles.

- [x] Defer the renderer of each such part in the graph's virtual entry. Record
      one renderer state for each renderer in each graph. A replay loads a
      renderer only when an entry of its part in that graph exports a screen or
      a component.
  - [x] My call of 2026-12-08: "each such part" is each part whose entry
        modules or stories files compile in the graph, as the virtual entry
        rule of `mokly-vite-adapter.md` says. A state belongs to a renderer
        module, so two parts that name one module share one deferred import
        and one state. A renderer that a graph does not defer has no state, so
        the state `absent` goes.
  - [x] My call of 2026-12-08: the one graph of a single setup imports the
        renderer of each part and defers none, as the esbuild path does,
        because `mokly-vite-adapter-setups.md` says that the one graph
        compiles every renderer, and `mokly-vite-adapter.md` defers renderers
        only in a folder graph. A renderer that does not compile then fails
        the bundle, as before.
  - [x] Under answer B of Decision 3, a graph whose part names a renderer
        also compiles that renderer for its CSS when the graph renders only
        stories of the part (`vite-entries.ts:47`).
    - [x] My call of 2026-12-08: the replay of a graph also fails with the
          `bundle-failed` message of a failed renderer when the graph renders
          a story of the renderer's part, because under answer B the story
          documents of the part need the CSS of that renderer. A graph that
          compiles only the pages of the part ignores the failure.
  - [x] Under answer E of Decision 6, the graph of a part also compiles the
        part's renderer for its CSS when a screen or component document of the
        part without React content links the copy of that graph, also when no
        screen or component of the part renders in that graph
        (`vite-entries.ts:47`).
    - [x] A part with an entry module or a stories file: the graph of its
          files compiles its renderer, also when the graph renders no screen
          and no component of the part, such as a graph with only its pages.
    - [x] A part without an entry module and without a stories file, such as
          a part with only HTML entries. No file of the part compiles, and
          the `bundle` request did not name the Storybook folder of a part,
          so the sidecar could not find the graph of such a part.
      - [x] Orchestrator design call of 2026-12-08: each `BundlePart` carries
            the effective Storybook folder of its part, as Milestone 4
            resolves it, and the sidecar keeps checking that the folder
            exists. Each folder graph also defers the renderer of each part
            without an entry module and without a stories file whose folder
            selects that graph. When that folder does not exist, the first
            graph defers it. A graph with only the pages or Markdown
            documents of a part ignores the failure of its renderer. This
            moves the Storybook folder half of the first TODO of Milestone 10
            into this milestone. Reason: the sidecar protocol page already
            lists the Storybook folder of each part in the `bundle` request,
            so this changes the order of the milestones, not a requirement.
      - [x] Test, in `tests/sidecar_vite_part_renderers.test.ts`: with two
            Vite setups, a part without JavaScript files and with its own
            renderer gets that renderer compiled in the graph of its folder,
            or in the first graph when its folder does not exist. Break: no
            graph compiles it.
      - [x] My call of 2026-12-08: the render environment of the keys leaves
            out the folder of a part, which reaches the keys through the
            folder graph and the selected preview of each entry, so the
            document keys and the contract fixtures stay.
- [x] Render each screen and component with its part's renderer in its graph.
- [x] Read the state of each renderer in the core. Keep the first part's
      renderer for routes until Milestone 8.
  - [x] My call of 2026-12-08: a core folder graph has the renderer of
        `ResolvedConfig::renderer` when the state of that module in the graph
        is ready. A graph without it gets no renderer route and no renderer
        closure in its keys, as a graph without a renderer did before. So the
        keys of a screen of another part hold no renderer closure until
        Milestone 8.
- [x] Delete the renderer state of C32 for Vite graphs.
- [x] Test: under the Vite adapter, two parts that name one Storybook folder
      and two renderers each wrap their own screens. Break: the graph runs one
      renderer for both parts.
  - [x] In `tests/sidecar_vite_part_renderers.test.ts`, with one setup and
        with two setups, also for a component of the second part.
- [x] Test: under the Vite adapter with two setups, a part with only stories
      has a renderer that its own setup cannot compile, and the build fails
      with `bundle-failed`. Break: the build passes, because the story-only
      graph does not compile the renderer.
  - [x] In `tests/sidecar_vite_folder_graph_renderer.test.ts`, as a case of
        the test of renderer failures in folder graphs.
- [x] Update the README of `packages/mokly/src/sidecar`.
- [x] Remove or narrow each status line that links this milestone.

Evidence: `.context/config-parts/m7/`.

## Milestone 8: Renderer of each part in keys and renderer stylesheets

Depends on: 5 and 7

Action: non-ui implementor.

Files: `crates/mokly-graph/src/{render_inputs,render_calculation,render_preparation,render_reuse,stylesheet_routes,styles}.rs`,
`crates/mokly-render/src/{graph,bundle_style_roots,vite_folder_graphs}.rs`,
`crates/mokly-catalogue/src/config_paths.rs`.

The core keys and links the renderer of each part (C12, C24).

- [x] Give the render input key of an entry module the closure of its own
      part's renderer (`render_inputs.rs:175-199`, `render_calculation.rs:154`
      and `:185-191`).
  - [x] My call of 2026-12-08: when the module graph does not name the
        renderer of a part, only the modules of that part keep the
        whole-bundle key, as every module did with one renderer. Under folder
        graphs, a key holds the closure of the renderer of its part only when
        that renderer is ready in the graph, as a graph without the renderer
        gave no renderer closure before. The reuse facts record the renderer or
        preview root of each exporter, so an edit of one renderer computes
        again only the keys of its part.
  - [x] My call of 2026-12-08: in the parts shape, the configuration key gives
        each part's renderer its resolved identity, as the flat shape does for
        its renderer. The key of the flat shape does not change, so the
        contract fixtures stay.
- [x] Make each renderer module a delivery root: once on the esbuild path, and
      under the Vite adapter once for each graph whose copy the stylesheet
      list selects (`bundle_style_roots.rs:97-151`).
  - [x] Under answer E of Decision 6 and answer B of Decision 3, a graph has
        the renderer root of a part exactly when the stylesheet list selects
        that copy for a document, also a graph that renders only stories or
        HTML entries of the part. The first graph that bundles a copy delivers
        it at the module route, so the test "a first graph with only stories
        leaves the renderer route for the next graph" in
        `tests/storybook_renderer_styles.test.ts:92-105` changes its expected
        routes.
    - [x] My call of 2026-12-08: the parts whose renderer stylesheet a
          document links are the parts with a screen, a component, or a
          story, because each other part of the React content of a document
          has a component whose own document links that stylesheet. So the
          selection needs no list of documents.
    - [x] My call of 2026-12-08: the copy of a part is in the graph of the
          part's Storybook folder, or in the first graph when that folder has
          no graph, where the entries and the renderer of the part compile
          until Milestone 10 (C32). A selected copy that its graph does not
          defer gets no root and no link. The sidecar defers the renderer of
          each part in that graph, so this does not occur.
    - [x] My call of 2026-12-08: the first graph that bundles a copy is the
          first graph whose selected copy compiled, also when the copy has no
          CSS, so a later copy keeps its prefixed route as before.
    - [x] My call of 2026-12-08: the CSS Modules preparation before
          `describe` keeps no renderer copy root under folder graphs, as
          before, because the documents are not known before the description.
          The CSS Modules of each copy get their class maps from the pass over
          the uncovered CSS Modules of each graph.
- [x] Link the renderer stylesheet of the document's own part first, then
      that of each other part of its React content, in configuration order
      (C12 and its extension of 2026-12-03, `stylesheet_routes.rs:31-112`). A
      screen or component document with no React content links its own part's
      renderer stylesheet (`stylesheet_routes.rs:103-104`). The expected links
      of the embedded screen at
      `tests/storybook_folder_graph_renderer_links.test.ts:84` then change.
  - [x] Under answer B of Decision 3, a story document links the stylesheet
        of its own part's renderer, the copy of its own part's graph, also
        under folder graphs (`stylesheet_routes.rs:92-94`). A stories file
        root then drops the closure of its own part's renderer under folder
        graphs too, and a preview root drops the files of C49
        (`bundle_style_roots.rs:40-46`). The expected links of
        `tests/storybook_preview_styles.test.ts:82-89` then hold the renderer
        stylesheet under Vite. The test "a story retains renderer files in its
        preview and entry stylesheets without a renderer link" in
        `tests/storybook_renderer_styles.test.ts:76-90` changes its expected
        links and stylesheets. Name each changed expectation in the report.
    - [x] My call of 2026-12-08: the parts with the Storybook folder of a
          preview are the parts whose folder selects that preview file. When
          one of them names no renderer, the preview root drops nothing,
          because the stories of that part link no renderer stylesheet. A
          part whose renderer has no stylesheet root in that graph counts with
          an empty closure.
  - [x] Under answer E of Decision 6, a screen or component document without
        React content links the copy of its own part's graph, not the copy at
        the module route (`stylesheet_routes.rs:103-105`). The expected links
        of `tests/storybook_folder_graph_renderer_links.test.ts:84-89` and
        `:126-139` then change.
- [x] Fail with `bundle-failed` and the message of the renderer state when
      the stylesheet list selects a renderer copy that its graph did not
      compile, under the rule of "The Graph Of Each File" in
      `mokly-vite-adapter-folder-graphs.md`. Added on 2026-12-08 by the
      orchestrator from the report of Milestone 7: the sidecar fails on a
      failed renderer only when the graph renders a screen, a component, or a
      story of the part, because it does not know the HTML documents of a
      part.
  - [x] My call of 2026-12-08: the failure is `RenderError::Renderer`, whose
        runtime code is `bundle-failed`, with the message of the renderer
        state. The CLI prints it as `build-invalid`, as every runtime failure.
  - [x] Test: under the Vite adapter with two setups, an HTML screen of a
        part whose graph cannot compile its renderer fails the build with
        `bundle-failed`. Break: the build passes, and the screen links no
        renderer stylesheet.
    - [x] In `tests/storybook_folder_graph_renderer_links.test.ts`.
- [x] Remove only the closure of the entry's own part's renderer from an entry
      root (`bundle_style_roots.rs:22-76`).
- [x] Delete `ResolvedConfig::renderer()` and `ResolvedModules.renderer`. Move
      every consumer that the replaced ways list.
  - [x] `ResolvedConfig::part_renderer` gives the renderer of one part, and
        `ResolvedConfig::file_renderers` the renderer of the part of each
        entry module and stories file.
- [x] Tests:
  - [x] An edit of one part's renderer moves only the keys of that part's
        views. Break: it moves every key, or none.
    - [x] In `crates/mokly-render/tests/integration/renderer_path_tests.rs`,
          and for the Serve reuse of keys in
          `crates/mokly-graph/src/_tests_/render_reuse_tests.rs`.
  - [x] A document links its own part's renderer stylesheet first. An HTML
        screen whose only React content is a component of the other part
        links its own part's renderer stylesheet, then that part's renderer
        stylesheet. Break: the screen links only the renderer stylesheet of its
        React content, or only the first renderer's stylesheet.
  - [x] An HTML screen of the second part with no React content links the
        second part's renderer stylesheet. Break: it links the first part's
        renderer stylesheet.
    - [x] Both in one test of
          `crates/mokly-render/tests/integration/renderer_path_tests.rs`.
  - [x] Under the Vite adapter with two setups, a story of each part links
        the copy of its own part's renderer stylesheet from its own graph, and
        its preview and stories file stylesheets leave out the renderer's
        files. Break: the story links no renderer stylesheet, or the copy of
        the other graph.
    - [x] In `tests/storybook_folder_graph_renderer_links.test.ts`, in place
          of the test "a story retains renderer files in its preview and entry
          stylesheets without a renderer link".
  - [x] Under the Vite adapter with two setups, an HTML screen of a part with
        only HTML entries links the copy of its own part's renderer stylesheet
        from its own graph, also when the other part names the same renderer
        module and its graph comes first. Break: the screen links no renderer
        stylesheet, or the copy at the module route.
    - [x] In `tests/storybook_folder_graph_renderer_links.test.ts`.
  - [x] Two parts with two renderers name one Storybook folder, and its
        preview imports a file that only the first renderer imports. A story of
        the second part keeps that file in the preview stylesheet (C49). Break:
        the preview drops the file for both parts.
    - [x] In `crates/mokly-render/tests/integration/preview_stylesheet_tests.rs`.
- [x] Update the READMEs of `crates/mokly-graph` and `crates/mokly-render`.
- [x] Remove or narrow each status line that links this milestone.

Evidence: `.context/config-parts/m8/`.

## Milestone 9: PostCSS module of each part

Depends on: 8

Action: non-ui implementor. Runs in parallel with Milestone 10.

Files: `crates/mokly-catalogue/src/config_postcss.rs` and a new helper for the
owner part,
`crates/mokly-render/src/{stylesheets,postcss,postcss_turns,stylesheet_compiler,stylesheet_cache,leases,bundle,graph}.rs`,
`crates/mokly-graph/src/styles.rs`, `crates/mokly-css/src/types.rs`,
`crates/mokly-sidecar/src/postcss_preparation.rs`,
`packages/mokly/src/sidecar/postcss.ts`.

Each stylesheet root transforms with the module of its owner part (C13, C14,
C28).

- [x] Add one helper for the owner part of C14. Milestone 11 uses it too.
  - [x] The steps of answer A of Decision 4 for a configured or declared
        stylesheet, a renderer, and a preview file: its linking parts, then
        the deepest root, the deepest setup folder, and the first linking
        part, with the tie rule of C48.
    - [x] My call of 2026-12-08: `ResolvedConfig::owner_part` takes the
          repository path of the file and its linking parts.
          `ResolvedConfig::setup_folder` gives the parent of the Storybook
          folder of a part. The default `.storybook` lies in the base folder,
          so its parent is the base folder also when the folder does not
          exist. The deepest root is the root of a linking part with the most
          path segments that holds the file, also a root that `main.*` of a
          Storybook folder gives.
- [x] Transform each root with its owner part's module. Key each transformed
      file by its module too.
  - [x] My call of 2026-12-08: each stylesheet root carries the module of its
        owner part. An entry module or a stories file root takes the module
        of its part, a renderer root the module of the owner part of the
        parts that name it, and a preview root the module of the owner part
        of the parts whose Storybook folder selects it. A renderer root, then
        a preview root, wins over an entry root at the same path, as the
        preparation of the roots treats such a path.
  - [x] My call of 2026-12-08: a CSS Module that no root reaches, which the
        core compiles only for its class map, takes the owner part rule with
        every part as a linking part. So the location of the file decides,
        and the first part owns a file that no folder of a part holds.
        Reason: such a file has no linking part, and a configuration with one
        part keeps its one module.
  - [x] My call of 2026-12-08: the result key and the failure memo of a
        PostCSS context, the record key of the stylesheet cache, and the
        recipe of the stylesheet node key hold the module of the root. The
        recipe holds it only when the root has a module, so the keys of the
        roots without a module stay.
- [x] Prepare each distinct module of the parts in the one context. Keep a
      prepared child for each pair of context and module in
      `packages/mokly/src/sidecar/postcss.ts:46-90`.
  - [x] My call of 2026-12-08: the `modules` list of the generated
        `PostcssPreparation` names each distinct module once, in
        configuration order, and the pool sends the `prepareContext` request
        of each module in that order.
- [x] Delete `ResolvedConfig::postcss()` and `ResolvedModules.postcss`. Move
      every consumer that the replaced ways list.
  - [x] `ResolvedModules::postcss_modules` holds the module of each part, and
        `ResolvedConfig::part_postcss` gives the module of one part. The
        declared stylesheets of each component carry the part of the
        component, so that the parts of its components link a declared
        stylesheet.
- [x] Name `parts[{p}].postcss` in the parts shape in the messages that a
      PostCSS module gives when it loads, under the Configuration table of
      `docs/protocol/mokly-imported-styles-errors.md` (the extension of C29).
  - [x] My call of 2026-12-08: a module that several parts name gives the
        setting of the first of these parts in configuration order. Reason: a
        load failure belongs to the module and not to a root, so one module
        gives one message.
- [x] Tests, in `crates/mokly-render/tests/integration/postcss_contract_tests.rs`:
  - [x] Two parts with two PostCSS modules transform their own entry and
        configured stylesheets. Break: one module transforms every stylesheet.
    - [x] The test also covers the renderer, stories file, and preview roots
          of each part.
  - [x] A configured stylesheet that both parts name, inside the second part's
        setup folder only, transforms with the second part's module, under
        answer A of Decision 4. Break: the first part's module wins.
  - [x] A configured stylesheet that only the second part names, inside a
        root of the first part, transforms with the second part's module,
        under answer A of Decision 4. Break: the location of the file decides.
  - [x] A module of the second part that fails to load names
        `parts[1].postcss`. Break: the message names `postcss`.
- [x] Update the READMEs of `crates/mokly-render` and
      `packages/mokly/src/sidecar`.
- [x] Remove or narrow each status line that links this milestone.

Evidence: `.context/config-parts/m9/`.

## Milestone 10: Each part's own Vite setup

Depends on: 4 and 8

Action: non-ui implementor. Runs in parallel with Milestones 9 and 12.

Files: `crates/mokly-sidecar/src/bundle_params.rs` and its generated types,
`crates/mokly-render/src/{bundle,bundle_inputs,graph,vite_folder_graphs}.rs`,
`crates/mokly-graph/src/{render_inputs,render_preparation}.rs`,
`crates/mokly-catalogue/src/{config_types,render_sources}.rs`,
`packages/mokly/src/sidecar/{storybook-folders,storybook-main,vite-project-config,vite-entries,vite-contexts,vite-context,vite-compiler,vite-recipe,vite-setup,vite-inputs,vite-owner-aliases,bundle-recipe}.ts`,
`packages/mokly/src/vite.ts`, the 21 Node test files that pass the folder maps.

Each part compiles with its own setup (C17 to C19, C21, C22, C27).

- [x] Add each part's base folder to the request, beside the Storybook
      folder candidate that Milestone 7 adds. Delete `storybookFolders`,
      `viteInputs.entryFolders`, and `viteInputs.storybookFolders`. Derive
      each file's folder from its part.
  - [x] My call of 2026-12-08: the field is `BundlePart.dir`, the
        repository-relative base folder, left out for the repository root,
        as the other paths of `BundlePart` are repository-relative. The
        request lists one part for each part of the configuration. The render
        environment of the keys leaves the base folder out, as it leaves out
        the Storybook folder of a part, because both reach the keys through
        the name of the folder graph and its setup digest. So the document
        keys and the contract fixtures stay.
- [x] Move the readers of a root's folder copy to the part, except
      `crates/mokly-render/src/vite_stylesheets.rs`, which Milestone 11
      rewrites: `crates/mokly-render/src/{bundle,bundle_inputs,graph}.rs` and
      `crates/mokly-graph/src/{render_inputs,render_preparation}.rs`.
  - [x] `bundle_inputs.rs` read the folder copy of each root for the deleted
        folder maps, and `bundle.rs` read the stories folder map of the
        request. Both now take the folder of the part. `graph.rs` and the two
        files of `crates/mokly-graph` already read the part.
  - [x] `vite_stylesheets.rs` counts the Storybook folders of the parts in
        place of the deleted folder list, so its temporary state of Milestone
        11 stays.
- [x] Open one graph for each distinct setup. A part without a folder uses the
      app setup of its base folder, with that folder as the Vite root.
  - [x] My call of 2026-12-08: the name of a graph, which
        `ViteFolderGraph.folder` carries and which keys the graph in the
        CSS Modules maps, the story registrations, and `transformViteCss`, is
        the Storybook folder of a Storybook setup, or `./` and the base folder
        of an app setup, so `./` for the repository root. Reason: these maps
        need a string key, and no normalized repository-relative path starts
        with `./`, so an app setup never takes the name of the Storybook
        folder of another part. Rejected: the base folder alone, which can
        equal the Storybook folder of another part, and a structured setup in
        each map. `TransformViteCss.storybook_folder` keeps its name and
        carries the name of the graph until Milestone 11 changes the request.
  - [x] My call of 2026-12-08: the setup of each part gets a graph, also a
        setup in which no file and no renderer of the part compiles, because
        the setup rules count the setup of each part, and Milestone 11
        transforms the stylesheets of such a part with it.
  - [x] My call of 2026-12-08: until Milestone 11, a later graph of an app
        setup delivers its renderer copy at the prefixed route of its name,
        such as `styles/x~2e/apps/site/{renderer module path}.css`. The status
        lines of the route pages say that this route does not have its form
        yet.
- [x] Select React with the setup of the first part (C18).
  - [x] My call of 2026-12-08: the files of a part that compile are its entry
        modules and stories files in the request, so a part with only HTML
        entries, also with a renderer, leaves React to the next part. With no
        such file, the setup of the first part selects React. Reason: such a
        part renders no React content, and C18 names the parts whose files
        compile.
- [x] Call the optional file once for each setup. `app()` loads the Vite config
      of the part's base folder for an app setup (C19).
  - [x] Add `setupFolder` to the call of the optional file, under answer C of
        Decision 5 and C47: the absolute path of the setup folder in the
        source root of the side, in `packages/mokly/src/vite.ts` and
        `vite-project-config.ts:96-130`.
  - [x] Test: two parts without a Storybook folder and with different base
        folders give two calls, each with the `setupFolder` of its own base
        folder, and the optional file changes one of the two setups only.
        Break: both calls get the same value.
    - [x] In `tests/sidecar_vite_app_setups.test.ts`.
- [x] Make the Vite config and env candidates of each app setup's base folder
      setup inputs, on both sides.
  - [x] The app setup starts at the base folder, so its config lookup and its
        env directory are there. Test, in
        `tests/sidecar_vite_app_setups.test.ts`, on the head and the base
        side: the screen gets the define of the base folder's Vite config and
        the value of its `.env`, and both are setup inputs. Break: the app
        setup starts at the configuration directory.
- [x] Name an app setup in the split clause (C21).
  - [x] Test, in `tests/sidecar_vite_app_setup_aliases.test.ts`, with the app
        setup in each slot of the clause. Break: the clause names the app
        setup as a Storybook folder.
- [x] Owner aliases (C22):
  - [x] Build them when two or more setups exist, also when one of them is an
        app setup (`vite-contexts.ts:55-58`).
  - [x] In the graph of an app setup, apply no owner aliases to a file of the
        workspace package that holds the setup's base folder
        (`vite-owner-aliases.ts:21-58`). Storybook graphs keep today's rule.
- [x] Delete the first-root rule for entries (`vite-entries.ts:32-34`) and for
      React (`vite-contexts.ts:52-75`). Delete the sidecar's `.storybook`
      default (`storybook-folders.ts:27-29`, `vite-project-config.ts:24-27`).
  - [x] The temporary state of C32 for the entries and the renderer of a part
        without a Storybook folder went in the sidecar and in the renderer
        copy of each part in `crates/mokly-render/src/renderer_copies.rs`,
        which now takes the graph of the part's setup. Test, in
        `crates/mokly-render/src/_tests_/renderer_copies_tests.rs`: a part
        takes the copy of its Storybook graph, or else of its app setup
        graph. Break: the first graph, or the first graph of either name.
  - [x] My call of 2026-12-08: a stories file whose part names no Storybook
        folder gets no preview. A request without parts has one part in the
        source root, and a file without a part takes the first part. Only a
        hand-built request has these cases.
  - [x] My call of 2026-12-08: until Milestone 11, the location steps of a
        stylesheet that no graph imports run over the Storybook setups, and
        their fallback is the setup of the first part, in place of the first
        folder.
- [x] Move each test that relies on the first-root rule for entries or React,
      and each test that passes the folder maps, with every assertion.
  - [x] The fixture `tests/fixtures/storybook_folder_graphs.ts` gives each
        file the part of its folder through `folderParts`, and its `loose`
        part names the central folder, so every assertion of the tests that
        relied on the first-root rule stays. Changed expectations: the test
        of a part without files in `tests/sidecar_vite_part_renderers.test.ts`
        expects the renderer in the app setup graph of the part's base
        folder, not in the first graph, and the CommonJS optional file test
        in `tests/sidecar_vite_storybook_optional.test.ts` names the base
        folder of its part, which is the configuration directory in the flat
        shape.
- [x] Tests:
  - [x] A catalogue has a part with a folder and a part without one. The
        second part's screen compiles with the alias of its own base folder's
        Vite config. The folder's preview mocks do not reach it. Break: it runs
        in the first folder's graph.
  - [x] React comes from the first part's setup. Break: another graph selects
        React.
    - [x] Both in `tests/sidecar_vite_app_setups.test.ts`. The React test
          also covers a first part without files.
  - [x] A catalogue has one Storybook part and one app setup part. An app
        screen imports the source of the component package, and `@/` in that
        package resolves with the alias of the package's Storybook folder.
        Break: Mokly builds no owner aliases for one Storybook folder.
  - [x] A repository-root `.storybook` folder has an alias, and a part with an
        app setup in its own workspace package has an alias with the same key
        in its own Vite config. A file of that package resolves the key with
        the part's own alias. Break: the alias of the repository-root
        Storybook applies first.
    - [x] Both in `tests/sidecar_vite_app_setup_aliases.test.ts`.
- [x] Update the READMEs of `crates/mokly-sidecar`,
      `packages/mokly/src/sidecar`, and `crates/mokly-render`.
- [x] Remove or narrow each status line that links this milestone.

Evidence: `.context/config-parts/m10/`.

## Milestone 11: Stylesheets and renderer routes of part setups

Depends on: 9 and 10

Action: non-ui implementor.

Files: `crates/mokly-render/src/{vite_stylesheets,bundle_style_roots}.rs`,
`crates/mokly-catalogue/src/config_types.rs`, `crates/mokly-sidecar` and its
generated `TransformViteCssParams`,
`packages/mokly/src/sidecar/vite-project-config.ts`,
`crates/mokly-css/src/{paths,types}.rs`,
`crates/mokly-graph/src/stylesheet_routes.rs`.

A stylesheet that no graph imports takes its owner part's setup, and an app
setup gets its renderer route (C14, C20).

- [x] Send the setup of the owner part with each `transformViteCss` request.
      Delete `rootStorybookFolder`, the location steps and the first-folder
      fallback of `stylesheetFolder` (`vite-project-config.ts:40-66`), and the
      `standalone_roots` of `vite_stylesheets.rs:44-86`.
  - [x] Send the owner part of answer A of Decision 4, from the helper of
        Milestone 9.
  - [x] My call of 2026-12-08: the request names the owner of the setup in
        `owner`, a `ViteCssOwner`: the graph that imports the stylesheet, by
        the name of its folder graph, or the owner part of a stylesheet that
        no graph imports, by its position in the parts of the request. It
        replaces `storybookFolder` and `rootStorybookFolder`. A stylesheet of
        the one graph of a single setup names no owner and takes the setup of
        the first part, which every part shares. Reason: the two cases
        exclude each other, and the core gives the one graph of a single
        setup no name.
  - [x] My call of 2026-12-08: the core sends the owner part, and the
        sidecar resolves the setup of that part, because the sidecar checks
        whether the Storybook folder of a part exists, as for the `bundle`
        request. The result of a request without a graph keeps the folder
        probes when two or more folders are candidates, so Serve transforms
        the stylesheet again when the folder of its owner part appears.
  - [x] My call of 2026-12-08: under the Vite adapter, each configured or
        declared root carries its owner part, so the record key of the
        stylesheet cache holds it, and the recipe of the stylesheet node key
        holds it as `vitePart`, as for the PostCSS module of Milestone 9. The
        roots of the esbuild path keep their keys. The effective roots leave
        the settings key of the stylesheet records with `standalone_roots`.
- [x] Delete the folder copy on each resolved root (C32).
  - [x] My call of 2026-12-08: `ResolvedStorybook` keeps the provenance of a
        root that the main file of its part's Storybook folder reads or
        selects, without the folder: the index of its configured root, the
        main file, and its entry. The type keeps its name.
- [x] Give a later app setup graph the route of C20.
  - [x] My call of 2026-12-08: the core takes the setup of a later graph from
        the name of the graph, and `mokly-css` writes the route from that
        typed setup, so `mokly-css` reads no graph name.
- [x] Move the test "configured and declared stylesheets use root ownership,
      folder parents, and the first folder" in
      `tests/storybook_stylesheet_setups.test.ts:31-73` to answer A of
      Decision 4. Keep each assertion that the answer keeps. The owner of
      `shared/declared.css` and of `packages/web/ui/theme/ui.css` can change,
      because the parts of the moved test replace the first folder and the
      folder parents. Name each changed expectation and its reason in the
      report.
  - [x] The four assertions of the deepest root and the deepest setup folder
        stay, also for `packages/web/ui/theme/ui.css`. `shared/declared.css`
        takes the setup of its one linking part, and `loose/loose.css` the
        app setup of its own part. The other tests of the file, which relied
        on the location steps, follow answer A of Decision 4 too, and the
        test of the location fallback of the sidecar went.
- [x] Tests:
  - [x] Under answer A of Decision 4, a stylesheet that only the second part
        links takes the second part's setup, also when it lies in the first
        part's setup folder. Break: the location of the file decides.
    - [x] In the moved test of `tests/storybook_stylesheet_setups.test.ts`.
  - [x] A renderer that a Storybook part and a later app setup part share
        delivers at the module route and at the route of C20. Break: both
        graphs use one route.
  - [x] A later app setup graph of a part whose base folder is the repository
        root delivers its renderer stylesheet at
        `styles/x~/vite-app/{renderer module path}.css` (the extension of
        C20). Break: the route has no folder segment, so it equals the module
        route of a file in a `vite-app` folder.
    - [x] Both in the new `tests/vite_app_renderer_routes.test.ts`, and the
          route form in `crates/mokly-css/src/_tests_/compiler_tests.rs`.
- [x] Update the READMEs of `crates/mokly-render` and `crates/mokly-css`.
- [x] Remove or narrow each status line that links this milestone.

Evidence: `.context/config-parts/m11/`.

## Milestone 12: Base side of a comparison

Depends on: 8 and 9

Action: non-ui implementor. Runs in parallel with Milestones 10 and 11.

Files: `crates/mokly-cli/tests/changes_build_tests.rs` or a Node
`tests/static_changes_*.test.ts` file, with its fixture.

Each side of a comparison loads its own shape (C26).

- [x] Test: a flat base configuration, and a working configuration with the
      same settings in its first part and a new second part. The entries of
      the first part show no change, and the entries of the second part are
      added. Break: Changes pairs entries by part, or one side uses the other
      side's setup.
  - [x] My call of 2026-12-08: both tests are CLI tests in
        `crates/mokly-cli/tests/changes_build_tests.rs`, with their fixture in
        `crates/mokly-cli/tests/changes_support/part_shapes.rs`. Each part has
        one HTML screen and a stylesheet rule that links the `styles.css` of
        its own base folder. Reason: HTML and CSS need no sidecar, so this is
        the cheapest level that runs the configuration load, the discovery,
        the render, and the pairing of both sides.
  - [x] My call of 2026-12-08: the base commit and the working tree hold the
        screens of both parts, so only the configuration of a side selects
        its screens. Reason: a base side that reads the working configuration
        then finds the screen of the second part, so the test fails on the
        Changes state and not on a missing `parts[1].dir`.
  - [x] My call of 2026-12-08: the first part has index 0 on both sides, so
        a pairing by part index gives the same result as a pairing by path.
        This test fails under a pairing by a part name that tells the flat
        part apart from `parts[0]`. The next test fails under a pairing by
        part index.
- [x] Test: the reverse, a parts base configuration and a flat working
      configuration. Break: the base side reads the working shape.
  - [x] My call of 2026-12-08: the base configuration lists the new part
        first and the part with the working settings second. Reason: the
        screens of that part then have another part index on each side, so
        the test also fails under a pairing by part index, and when a side
        links the stylesheets of its first part to every screen.

Evidence: `.context/config-parts/m12/`.

## Milestone 13: Guides, package README, and follow-up items

Depends on: 4

Action: external docs implementor for the guides and the READMEs, and docs
implementor for the follow-up items. Runs in parallel with Milestones 5 to 12.
It waits for Milestone 4, because Milestones 3 and 4 edit the field tables of
`docs/guides/authoring/config.md`.

The guides and the package README describe the parts shape. The guides carry
no status line.

- [x] `docs/guides/authoring/config.md`: a section on parts, the paths of each
      part, and the error of C3.
  - [x] The checks of answer E of Decision 1: an empty `parts` and a part
        `dir` that is not an existing directory fail.
  - [x] `compiler` of answer B of Decision 13 in place of `vite` at
        `:126-127`.
- [x] `docs/guides/authoring/storybook.md` (`:13-15`, `:72-115`, `:142-155`,
      `:178-199`): the folder on the part, `url`, a monorepo with one part for
      each Storybook, and no first-root rule.
  - [x] The default folder of answer A of Decision 2: `.storybook` in the
        part's base folder, when it exists.
  - [x] Under answer B of Decision 3, a story links the renderer stylesheet
        of its own part, also with several Storybook folders under the Vite
        adapter, and its preview and stories file bundles leave out the
        renderer's files (`:135-155`). Under answer E of Decision 6, a screen
        or component with no React content links the renderer stylesheet of
        its own part's setup, not that of the first folder.
- [x] `docs/guides/authoring/styles.md`: the rules of each part, the declared
      paths from the part's base folder, and the PostCSS module of each part.
  - [x] The CSS that a part's renderer imports reaches every screen,
        component, and story page of the part, under answer B of Decision 3
        and answer E of Decision 6.
- [x] `docs/guides/authoring/vite.md` (`:39-54`, `:60-69`, `:94-107`): the
      setup of each part, the app setup, React from the first part, and the
      optional file.
  - [x] `setupFolder` in the call of the optional file, under answer C of
        Decision 5.
  - [x] `compiler` and `compiler.config` of answer B of Decision 13 in place
        of `vite` and `vite.config` at `:19-29`, `:83-87`, and `:125`.
- [x] `docs/guides/start/configure.md`: paths relative to the part's base
      folder.
- [x] `docs/guides/authoring/config.md:113` and
      `docs/guides/authoring/styles.md:145` still say `config-relative` for
      `postcss`. Say that the path is relative to the part's base folder.
- [x] `docs/guides/start/upgrade.md`, "Update your configuration": a step that
      moves `roots[].storybook` to the part's `storybook`.
  - [x] A step that moves `vite` to `compiler`, under answer B of Decision
        13: `true` or `{}` becomes `"vite"`, `{ "config": ... }` becomes
        `{ "name": "vite", "config": ... }`, and `false` goes.
- [x] Read `docs/guides/authoring/{components,screens,viewports-and-color-schemes,pages}.md`,
      `docs/guides/start/your-first-screen.md`, and
      `docs/guides/catalogue/changes.md`. Change each sentence that assumes
      one part.
- [x] `packages/mokly/README.md`: the Storybook folders (`:31-35`,
      `:126-132`), the paths (`:52-56`), and the renderer and the PostCSS
      module (`:123-124`).
  - [x] `compiler.config` of answer B of Decision 13 in place of
        `vite.config` at `:61`.
- [x] Read `README.md` and `examples/basic/README.md`. Change each sentence
      that the change makes wrong.
  - [x] Under answer A of Decision 9, rename the "Part" column of
        `examples/basic/README.md:11` to a word that does not read as the
        term, such as "Area".
- [x] Under answer A of Decision 9, reword each ordinary use of "part" that
      reads as the term in the guides that this milestone edits. Keep the
      canvas parts of `docs/guides/start/upgrade.md:139` and the parts of
      Inspect in `docs/guides/catalogue/details.md:20`, which name pieces of
      the viewer.
- [x] Update each follow-up item under `plans/follow-ups` that names a
      replaced decision or an edited section, with option E of 2026-12-03 and
      the answers of 2026-12-06:
      `config-keys-hash-written-values.md`,
      `output-reservation-before-storybook-roots.md`,
      `serve-keeps-stale-dependency-usage.md`,
      `shared-preview-css-per-folder.md`,
      `storybook-release-new-project-smoke.md`,
      `storybook-url-schema-host-rule.md`, `vite-failed-dynamic-imports.md`,
      `vite-standalone-stylesheet-evidence-by-setup.md`,
      `css-root-route-diagnostic.md`, `dot-route-loses-extension.md`,
      `route-naming-strategy-review.md`, `storybook-main-selected-path.md`, and
      `vite-config-modules-own-url.md`.
  - [x] Under answer B of Decision 13, name `compiler` in each item that
        names the configuration field `vite` or `vite.config`:
        `config-keys-hash-written-values.md`, `nextjs-vite-global-window.md`,
        `plan-record-key-omits-vite.md`,
        `storybook-automock-failure-diagnostic.md`,
        `storybook-release-new-project-smoke.md`,
        `vite-base-workspace-export.md`, `vite-config-entry-confinement.md`,
        `vite-config-request-kind.md`, `vite-entry-list-stale-imports.md`,
        `vite-node-loading-rule.md`, `vite-version-range-ci.md`, and
        `workspace-import-resolution-record.md`. The `vite` field of the
        `bundle` request and the npm package `vite` are other things.
  - [x] Under answer A of Decision 9, say "sidecar inputs" in place of the
        "sidecar part" of the build identity in
        `side-specific-render-store-identity.md` and
        `serve-edit-salted-identities.md`, as
        `docs/protocol/mokly-render-store.md` now does.
- [x] Run the fresh check of rewritten items that the `plans` skill gives.
      Save its report under `.context/config-parts/`.

## Milestone 14: Verification, commit, review, and pull request

Depends on: every other milestone

Action: orchestrator.

- [x] Run the targeted tests and the complete gate named in `AGENTS.md`,
      including `cargo xtask mokly-fixtures --check`.
- [x] Run the mockup check of `AGENTS.md` for
      `examples/basic/mokly.config.json`, and build the root
      `mokly.config.json`. Both keep the flat shape.
- [x] Confirm that no status line links this plan, and that no temporary state
      of C32 remains.
- Evidence: `.context/config-parts/gate.log` and `.context/config-parts/m14/`.
- [x] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings, then
      apply the fix rule: fix the `fix now` findings, record follow-up items
      under `plans/follow-ups/` for the rest, re-review once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the plan".
- [ ] Open the pull request into `main`. Its description gives the decisions
      and the design calls of this plan with their dates, a permalink to this
      plan, the removals with their searches, and the follow-up items that the
      change adds. Every push to `main` deploys Mokly Cloud, so the pull
      request does not merge without the user.

## Post-merge follow-up (non-blocking)

This change has no post-merge task. The parent workspace merges the two
catalogues after this pull request merges.
