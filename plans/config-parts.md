# Configuration parts

Status: Active. On branch `calummoore/mokly-config-parts-jx9q`, no pull request yet. The user answered Decisions 1, 2, 7, 8, and 9 on 2026-12-04. Decisions 3 to 6 and Decisions 10 to 12 wait for the user. The pull request that completes the work deletes this plan, as the `plans` skill says.

This repository has two Mokly catalogues. The cloud catalogue uses
`mokly.config.json` at the repository root, with its sources under
`docs/mockups`. The Mokly catalogue uses `examples/basic/mokly.config.json`.
Each catalogue needs its own renderer, PostCSS module, and stylesheet rules.
A configuration holds one of each today, so one Browse cannot show both
catalogues. This change adds parts: one configuration lists several parts, and
each part has its own setup. A configuration with one product keeps its flat
shape.

Each part also chooses its compiler: Mokly's esbuild pipeline, which is the
default, or the Vite adapter. A side of a comparison then holds one generation
for each compiler that its parts use. Milestones 15 to 22 build this.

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

User decisions, 2026-12-04, Cal. The **Answer** of each decision under
"Decisions" gives the answer in full.

- [Decision 1](#1-checks-of-the-new-parts-field): E. An empty `parts` and a
  part `dir` that is not an existing directory fail with `config-invalid`. One
  directory check serves `roots[].dir`, `parts[].dir`, and the Storybook
  folder.
- [Decision 2](#2-default-storybook-folder-of-a-part): A. A part without
  `storybook` uses `.storybook` in its base folder, when that folder exists.
- [Decision 7](#7-the-compiler-of-each-part): B. `vite` moves into the part,
  with one generation for each compiler. Each side sends one `bundle` request
  for each compiler. The core routes each render to the right generation and
  merges the keys and the stylesheet lists. A module cannot use a registered
  value of the other compiler, and the existing errors report it with a new
  clause. The flat shape keeps `vite` at its top level, as every part field.
- [Decision 8](#8-other-fields-of-the-part): A. No other field moves.
  `moduleResolution`, `instanceNameProps`, `colorSchemes`, `review`, and
  `watch` stay at the top level. `vite.config` follows `vite` into the part.
- [Decision 9](#9-the-name-of-the-unit): A. The name stays `parts`. The docs
  reword each ordinary use of "part" that reads as the term.
- Decisions 3, 4, 5, and 6 stay open. The user asked for better explanations
  with illustrations.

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
  [fragment markers](../docs/protocol/mokly-sidecar-fragment-markers.md), and
  [kept base release](../docs/protocol/mokly-kept-base-release.md).
- For the compiler of each part, Milestone 15 also changes the
  [compiled recipe](../docs/protocol/mokly-sidecar-recipes.md),
  [edit plan](../docs/protocol/mokly-sidecar-plans.md),
  [registered component](../docs/protocol/mokly-components.md),
  [entry module](../docs/protocol/mokly-entry-modules.md),
  [graph split](../docs/protocol/mokly-vite-adapter-graph-splits.md), and
  [Vite adapter stylesheet](../docs/protocol/mokly-vite-adapter-styles.md)
  pages.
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
  no graph imports, and for React → each part's own setup, the owner part, and
  the first part. Moved in Milestones 4, 10, and 11. Deleted in Milestone 10
  for entries and React, and in Milestone 11 for stylesheets. Consumers:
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

The compiler of each part, answer B of Decision 7, replaces these ways:

- The catalogue-wide `vite` field → the `vite` field of each part, at the top
  level of the flat shape (C33). Moved and deleted in Milestone 16, except the
  guide text, which Milestone 13 moves. Consumers:
  - The schema, `Config.vite` and `ViteOptions` in
    `crates/mokly-catalogue/src/config_types.rs:95-112`, and the generated
    configuration type of C30.
  - The field tables of `docs/guides/authoring/config.md:236`, its text at
    `:126-127`, and `docs/guides/authoring/vite.md`.
  - The pages of Milestones 1 and 2 that call `vite` catalogue-wide:
    `mokly-configuration-parts.md:20-24` and `:117-118`,
    `mokly-configuration.md:47-48` and `:78-79`, and
    `mokly-vite-adapter.md:26-35`. Milestone 15 moves them.
- `ResolvedConfig::vite()`, one compiler for the whole side
  (`crates/mokly-catalogue/src/config_types.rs:238-241`) → the compiler of
  each part, of each generation, and of each stylesheet's owner part.
  Converter from Milestone 16, which returns whether any part uses the Vite
  adapter. Moved in Milestones 19 and 20. Deleted in Milestone 20. Consumers,
  20 reads in 11 files:
  - `crates/mokly-render/src/{bundle_inputs,graph,stylesheets,declarations}.rs`
    and `crates/mokly-graph/src/{graph,policy,styles}.rs`. Moved in
    Milestone 19, except the base warning at
    `crates/mokly-render/src/graph.rs:58`.
  - `crates/mokly-catalogue/src/{config_warnings,config_postcss}.rs`,
    `crates/mokly-cli/src/{changes_base,changes_base_sources}.rs`, and the
    base warning at `crates/mokly-render/src/graph.rs:58`. Moved in
    Milestone 20.
- `params.vite` as the switch of the whole side, with one `bundle` request for
  every part → one request for each compiler, where `vite` names the compile
  path of that request (C35). Moved in Milestone 19. Consumers:
  - `crates/mokly-render/src/bundle_inputs.rs:63-105` and its `cache_key`,
    and the callers in `crates/mokly-render/src/{bundle,graph}.rs`.
  - The sidecar readers of one request, which keep working:
    `packages/mokly/src/sidecar/session.ts:69-72`, `:120`, and `:131`,
    `compiled.ts:145` and `:150`, and `bundle-entry.ts:50`.
  - The decision at `docs/protocol/mokly-sidecar.md:138-141`, which Milestone
    15 rewrites.
- `viteInputs.config` and `ResolvedModules.vite_config`, one optional file for
  the side → the optional file of each Vite part in the Vite request (C19).
  Converter from Milestone 16, which keeps the file of the first Vite part.
  Moved and deleted in Milestone 17. Consumers:
  `crates/mokly-catalogue/src/{config_inputs,config_types}.rs`,
  `crates/mokly-render/src/bundle_inputs.rs:46`, the generated
  `ViteSetupInputs`, `packages/mokly/src/sidecar/vite-setup.ts:66`, and the
  Node tests that pass `viteInputs.config`.
- One generation for each side (`JavaScriptCatalogue.generation`,
  `crates/mokly-catalogue/src/render_sources.rs:126-134`) → one generation for
  each compiler that the parts of the side use (C35, C36). Moved and deleted
  in Milestone 18. Consumers:
  `crates/mokly-catalogue/src/{preparation,prepare_definitions}.rs`,
  `crates/mokly-graph/src/{graph,session,session_render_reuse}.rs`,
  `crates/mokly-cli/src/serve_watch_plan.rs`,
  `crates/mokly-render/src/graph.rs`, and
  `crates/mokly-compare/src/{base_freshness,ignored_modules}.rs`.
- One stylesheet compiler for each side → the compiler of each root's owner
  part (C38). Moved and deleted in Milestone 19. Consumers: the choice of the
  Vite root compiler in `crates/mokly-render/src/stylesheets.rs:59-128`, the
  `vite` flag of `ModuleRoots` in `bundle_style_roots.rs:11-20` and `:55-60`,
  `register_modules` in `crates/mokly-graph/src/styles.rs:20-31`, and the
  stylesheet check at `crates/mokly-render/src/declarations.rs:69`.

## Terms

- **Part:** one product of a catalogue, with its own base folder, roots,
  renderer, PostCSS module, stylesheet rules, and Storybook folder.
- **Flat shape:** a configuration whose part fields sit at the top level. It
  is one part.
- **Parts shape:** a configuration that lists its parts under `parts`.
- **Base folder:** the folder from which every path of a part resolves.
- **Compiler:** the compile path of a part's JavaScript and stylesheets:
  Mokly's esbuild pipeline, which is the default, or the Vite adapter, when
  the part sets `vite`. An esbuild part and a Vite part are parts with these
  compilers.
- **Generation:** the compiled JavaScript of one `bundle` request of a side.
  A side holds one generation for each compiler that its parts use.
- **Setup:** the Vite configuration that compiles a Vite part's files. It is
  Storybook's merged setup of a Storybook folder, or the app setup of a
  folder, as the part's optional file changes it.
- **Optional file:** the file that the `vite.config` of a Vite part names. Its
  default export returns the setup that Mokly uses.
- **Graph:** the module graph that one setup compiles. The protocol calls it a
  folder graph today. The esbuild generation has one module graph.
- **Owner part:** the one part whose compiler, with its PostCSS module or its
  setup, transforms a stylesheet delivery root. Each root has one. Design
  calls C14 and C38 and Decision 4 define it.
- **Configuration order:** the parts in their order, then the roots of each
  part in their order.

## Decisions

The user, Cal, answered Decisions 1, 2, 7, 8, and 9 on 2026-12-04. Each
answered decision ends with its **Answer**. Decisions 3 to 6 wait for the
user, who asked on 2026-12-04 for better explanations with illustrations.
Decisions 10 to 12 came on 2026-12-04 from answer B of Decision 7 and wait for
the user. Each recommendation is a proposal of its date.

The first options check of 2026-12-03 added options to Decisions 1 and 2 and
raised Decisions 3 and 5. The second options check of the same day added
options to Decisions 3 and 5 and raised Decision 4. Their reports are in
`.context/config-parts/options-check-report.md` and
`.context/config-parts/options-check-2-report.md`. The combine round of
Milestone 2, on the same day, raised Decision 6. Decisions 7 to 9 are the
items of the investigation of 2026-12-03 into the user's request of that day.
Its report is `.context/config-parts/per-part-builder-report.md`. The
re-assessment of 2026-12-04 under answer B of Decision 7 changed Decisions 3
to 6, and each of them says what changed under its title. The fourth options
check, of 2026-12-04, checked Decisions 5, 10, 11, and 12 and design calls
C33 to C44. It added options to Decisions 5, 10, 11, and 12, changed the
recommendation of Decision 11, and changed C35, C36, and C43. Its report is
`.context/config-parts/options-check-4-report.md`. Decisions 1 to 5
follow their severity, Medium before Low. Each later decision keeps the number
that it got when it came. The TODOs that a decision affects say so.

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
  without a field. Milestones 2, 4, 10, and 13 build it.

### 3. Renderer stylesheet of a story document

Changed on 2026-12-04: under answer B of Decision 7, one catalogue can hold
esbuild parts and Vite parts, so the rule in force now differs between the
parts of one catalogue, and option A must say how it counts the esbuild
generation. The recommendation stays D.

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
  with another setup gives several graphs (C17). Under answer B of Decision 7,
  each part chooses its compiler, so one side can hold an esbuild generation,
  which is one module graph, and the Vite graphs of its Vite parts.
- **Problem:** The rule counts the graphs of the whole catalogue, and it
  differs between the two compile paths. So under the Vite adapter, a part
  with its own setup that joins the catalogue removes the renderer stylesheet
  from the story pages of every other part. With both compilers in one
  catalogue, the story pages of esbuild parts and of Vite parts can then
  differ in one catalogue.
- **Impact if no action:** The stories of an existing part lose their renderer
  CSS, such as global fonts and tokens, when another part joins the catalogue.
  The same catalogue keeps that CSS on the esbuild path. In a catalogue with
  both compilers, the story pages of two parts get different renderer CSS only
  because their compilers differ.
- **Root question:** Which renderer stylesheet does a story document link, in
  a catalogue with one part or with several parts?
- **Shared assumptions:**
  - A story document links the bundled stylesheet of its preview file.
    Source: the decision in force,
    `docs/protocol/mokly-renderer-stylesheets.md:63-65`.
  - Each part has its own renderer, and a story renders without one. Source:
    user decision E, and `docs/protocol/mokly-rendering.md:75-76`.
  - Each part compiles with its own compiler, and the esbuild generation of a
    side bundles every renderer of its esbuild parts. Source: answer B of
    Decision 7, and C11.
- **Options:**
  - **A.** Keep the rule in force. With one graph, a story document links the
    stylesheet of its own part's renderer. Under several graphs, no story
    document links one. Today's difference stays: with two Storybook folders,
    story pages link the renderer stylesheet on the esbuild path and none
    under the Vite adapter. Under answer B of Decision 7, the rule must also
    say whether the esbuild generation counts as a graph. When it counts, an
    esbuild part that joins a Vite catalogue removes the link from every story
    page. When it does not count, the story pages of esbuild parts keep the
    link and those of Vite parts lose it. Effort: Small.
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
    loses the renderer CSS when another part joins. The esbuild generation
    always bundles the renderers of its parts, so the story pages of an
    esbuild part always keep the link. Effort: Small.
  - **D.** No story document links a renderer stylesheet, on any path, with
    any compiler, and with any number of parts, as in its own Storybook.
    Preview and story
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
- **Wider fix:** D, because one rule then holds on both compile paths, for
  both compilers of one catalogue, and for any number of parts.
- **Previous examples:** Answer F of 18e-7 of PR #664, of 2026-11-30, chose
  that a story document links no renderer stylesheet under folder graphs.
  `crates/mokly-graph/src/stylesheet_routes.rs:92-94` gives a story no renderer
  route under folder graphs.
- **Related:** Decision 6, the same compile trade-off for HTML documents.
  Decision 7, whose answer B puts both compilers in one catalogue.
- **Recommendation:** D, changed from B by the second options check of
  2026-12-03. A story page then renders as in its own Storybook, on both
  compile paths and with any number of parts. No graph compiles a renderer
  only for its CSS, and the module route of renderer CSS keeps its rule.
  Preview and story stylesheets keep the renderer's files, and a part's rules
  can still link global CSS to story pages. Under answer B of Decision 7, D
  also gives the story pages of every part of one catalogue one rule, whatever
  the compiler of each part. B keeps more of today's story pages, but it adds
  a compile that can fail.
- **Action:** ask the user, because D removes the link that
  `docs/protocol/mokly-renderer-stylesheets.md:66-67` keeps outside several
  graphs.

### 4. Setup of a stylesheet that another part holds

Changed on 2026-12-04: under answer B of Decision 7, the owner part also
chooses the compiler of the file, so a foreign owner can now give the file
another compiler, not only another setup. The recommendation stays A.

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
  the file can lie in the folders of another part. Under answer B of Decision
  7, each part also has its compiler. So the owner part of such a file chooses
  its compiler too: its PostCSS module when it is an esbuild part, or its
  setup when it is a Vite part (C38).
- **Problem:** When one part links a stylesheet that lies in a root or a setup
  root of another part, the location rule gives it the other part's setup, or
  its PostCSS module and its compiler. The documents that link the file then
  get CSS from a transform that none of them uses.
- **Impact if no action:** Milestones 9, 11, and 19 cannot build the owner of
  such a file. Under the location rule, the documents of a part can get a
  stylesheet that the PostCSS module or the Tailwind setup of another part
  transformed, so styles can be missing. When the two parts use different
  compilers, the file also misses each transform that the compiler of the
  linking part applies.
- **Root question:** Which part's compiler and setup transform a stylesheet
  that one part links and another part holds, or that several parts link?
- **Shared assumptions:**
  - An entry module root or a stories file root belongs to its own part.
    Source: C9.
  - The first-folder step goes. Source: the text of user decision E names it,
    at `docs/protocol/mokly-vite-adapter-folder-graphs.md:45`.
  - Each such file bundles once, at one route. Source: answer F of 18e-7 of PR
    #664. Option C drops it.
  - Each such file has a linking part, because only the parts name
    stylesheets, renderers, and Storybook folders. Source: user decision E.
  - The owner part gives the file its compiler as well as its PostCSS module
    or its setup. Source: answer B of Decision 7 and C38.
- **Options:**
  - **A.** Linking parts first. A file that one part links takes that part's
    compiler and setup. Among several linking parts, the deepest root that
    holds the file decides, then the deepest setup root that holds it, then the
    first linking part. Effort: Medium.
  - **B.** Location first, with parts in place of folders. The part of the
    deepest root, of any part, that holds the file decides, then the part with
    the deepest setup root that holds it, then the first linking part, in
    place of the first folder that user decision E removes. This keeps
    today's location steps, so a part can get a stylesheet that the setup, or
    the compiler, of another part transformed. Effort: Medium.
  - **C.** One build for each linking setup. Each part that links the file gets
    its own transform with its own compiler, and each later setup gets its own
    route. This changes the route rules and drops one build for each file,
    which the user chose on 2026-11-30, so it is blocked until the user changes
    that answer. Effort: Large.
- **Left out:** The first part's setup for every such file, because PR #664
  rejected it: a package's stylesheet would then compile with the setup of
  another package. A field that maps folders to parts, because PR #664
  rejected a field that maps directories to folders, and each part already
  names its files.
- **Wider fix:** None, because each option is one rule for every such file.
- **Previous examples:** Answer D of 18c, of 2026-11-26, design call H7, and
  answer F of 18e-7, of 2026-11-30, all of PR #664.
  `tests/storybook_stylesheet_setups.test.ts:31-73` tests the location rule.
- **Related:** Decision 7, whose answer B makes the compiler a choice of the
  owner part.
- **Recommendation:** A. A file that one part links compiles with the compiler
  and the setup of the documents that link it. Among several linking parts,
  the location steps still give a package's stylesheet the setup of its own
  package. B keeps today's location steps, but the documents of a part can
  then get a foreign transform, also from another compiler.
- **Action:** ask the user, because A changes answer D of 18c, which PR #664
  kept in design call H7, for a file that one part links.

### 5. Which setup a call of the optional file builds

Changed on 2026-12-04: answer A of Decision 8 gives each Vite part its own
optional file, so option E is withdrawn, the problem holds only for a file
that two parts name, and the recommendation changed from C to A. The fourth
options check of the same day gave the root question in the words of the goal
and added option F.

- **Severity:** Low. **Effort:** Small.
- **Source:** Design, raised by the first options check of 2026-12-03.
- **Category:** Docs or spec.
- **Location:** `packages/mokly/src/vite.ts:3-7`,
  `packages/mokly/src/sidecar/vite-project-config.ts:96-130`, and
  `docs/protocol/mokly-vite-adapter-storybook.md:134-156`.
- **Terms:**
  - **Optional file:** the file that the `vite.config` of a Vite part names.
    Its default export returns the Vite setup that Mokly uses, and Mokly calls
    it once for each setup of the parts that name it, with `storybookFolder`,
    `app()`, and `storybook()`.
- **Background:** Under C17, each Vite part without a Storybook folder gets
  the app setup of its base folder. Under answer A of Decision 8, `vite.config`
  follows `vite` into the part, so each Vite part names its own optional file.
  Two parts without a Storybook folder that name one file, with different base
  folders, give that file two calls, each with `storybookFolder` set to
  `undefined`. `app()` loads the right Vite config in each call.
- **Problem:** An optional file that two parts name cannot tell their two app
  setups apart, so it can change them only in the same way.
- **Impact if no action:** A project that wants different Vite changes for two
  parts without a Storybook folder names one optional file for each part. It
  cannot give them different changes from one shared file.
- **Root question:** How does a project give two Vite parts different Vite
  changes, now that each part names its own optional file? Changed by the
  fourth options check of 2026-12-04, from "How does the optional file know
  which setup a call builds?".
- **Shared assumptions:**
  - Mokly calls an optional file once for each setup of the parts that name
    it. Source: `docs/protocol/mokly-vite-adapter-storybook.md:136-141`, and
    answer A of Decision 8.
  - A Vite part without a Storybook folder gets the app setup of its base
    folder. Source: C17.
  - Each Vite part names its own optional file. Source: answer A of Decision 8
    of 2026-12-04. It replaces the assumption that one optional file serves
    the whole catalogue.
- **Options:**
  - **A.** No new field, as C19 first said. A file that only returns `app()`
    works. A project gives two parts different changes with one file for each
    part, and a file that two parts name changes both app setups in the same
    way. Effort: Small.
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
    Withdrawn on 2026-12-04: answer A of Decision 8 already gives each part
    its own optional file, and Decision 11 decides the file of a setup that
    several parts share.
  - **F.** A part field, `vite.options`, whose value Mokly passes to each call
    of the part's optional file. One shared file then reads the options of
    each part. This is new public API of the configuration. Effort: Medium.
    Added by the fourth options check of 2026-12-04.
- **Left out:** A process environment value that names the setup, because the
  call already passes one object, and a field of that object has a type.
- **Wider fix:** C, because it names every setup, of both kinds, with one
  field.
- **Previous examples:** `storybookFolder` already names a Storybook setup
  (`docs/protocol/mokly-vite-adapter-storybook.md:143-144`).
- **Related:** Decision 8, whose answer A moves `vite.config` into the part.
  Decision 11, which decides the parts of one setup that name different
  optional files.
- **Recommendation:** A, changed from C on 2026-12-04, for answer A of
  Decision 8. Each part can now name its own optional file, so a project gives
  each part its own changes with no new public API. C still lets one shared
  file tell its setups apart, at the cost of a new field of
  `@mokly/mokly/vite`.
- **Action:** ask the user, because the user asked on 2026-12-04 to decide
  this item with a better explanation.

### 6. An HTML-only part loses its renderer CSS under Vite

Changed on 2026-12-04: under answer B of Decision 7, the problem holds only
for an HTML-only Vite part when the Vite parts have two or more setups, and an
esbuild part that shares the renderer module now holds its route under C39.
The options and the recommendation stay.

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
  - Under answer B of Decision 7, each part chooses its compiler. An esbuild
    part adds no Vite setup, and the esbuild generation bundles the renderer of
    each esbuild part once. So an HTML-only esbuild part keeps the CSS of its
    renderer. When an esbuild part names the same renderer module as a Vite
    part, the esbuild copy holds the route of the renderer module (C39).
- **Problem:** Under the Vite adapter with two or more setups, an HTML-only
  Vite part with its own renderer that imports CSS gets no renderer
  stylesheet, because no graph needs that renderer. When parts share a
  renderer module, the same link rule gives a document without React content
  the copy at the route of the renderer module. That copy can come from the
  graph of another part, with the setup of that part, or from the esbuild
  generation, with the PostCSS module of an esbuild part. On the esbuild path
  and with one setup, each such document gets the CSS of its own part's
  renderer.
- **Impact if no action:** The HTML screens and components of such a part lose
  their global CSS, such as fonts and tokens, or get it with the transforms of
  another part's setup or compiler, when the catalogue has two or more Vite
  setups. The two compile paths then give different pages for one catalogue.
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
  - The esbuild path bundles every renderer of the esbuild parts. Source: C11,
    answer B of Decision 7, and
    `docs/protocol/mokly-imported-styles.md:107-112`.
  - Under the Vite adapter, every local stylesheet of a Vite part goes through
    a setup. Source: the decision in force in "Catalogues Without JavaScript"
    of `docs/protocol/mokly-vite-adapter-styles.md`, and C38.
- **Options:**
  - **A.** Accept C12 as written. Under two or more setups, an HTML-only Vite
    part gets no renderer stylesheet. Its stylesheet rules or the declared
    stylesheets of its components must link its global CSS, and the two
    compile paths keep different pages. A project can also give such a part
    the esbuild compiler, whose renderer CSS then goes through the part's
    PostCSS module and not through a setup. Effort: Small.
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
  its CSS, as B and E here do for an HTML-only part. Design call C39 gives the
  route of the renderer module to the esbuild copy of a shared renderer.
- **Recommendation:** E, changed from B by the third options check of
  2026-12-03. A document without React content then gets the CSS of its own
  part's renderer with the setup of its own part, as on the esbuild path,
  which already compiles every renderer. A graph then compiles a renderer for
  its CSS only when a document links that copy. Under answer B of Decision 7,
  E also keeps a Vite part's document from linking the esbuild copy of a
  shared renderer.
- **Action:** ask the user, because E, like B, adds a compile that the decision
  in force rejected for story graphs.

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
- **Answer:** B, chosen by the user, Cal, on 2026-12-04. The flat shape keeps
  `vite` at its top level, as every part field. Rejected: A, C, D, and E.
  Reason, from the option: each compile path keeps its cache, its edit plans,
  and its recipe rules. Design calls C33 to C44 and Milestones 15 to 22 build
  it. Decisions 10 to 12 hold the questions that it leaves open.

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
    `vite`, `review`, and `watch` at the top level (C5, C7, C8). Answer B of
    Decision 7 moves `vite` into the part.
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
  - **A.** No other field moves. `vite.config` follows `vite` into the part.
    Effort: Small.
  - **B.** `colorSchemes` for each part. The read model and the cloud contract
    fixtures then need a scheme set for each part. Effort: Medium.
  - **C.** `instanceNameProps` for each part. One use can then get two names,
    as C8 says. Effort: Medium.
  - **D.** `moduleResolution` for each part. The esbuild path then needs one
    program for each setting, and a use across parts fails. Effort: Large.
- **Left out:** Not recorded.
- **Answer:** A, chosen by the user, Cal, on 2026-12-04. `moduleResolution`,
  `instanceNameProps`, `colorSchemes`, `review`, and `watch` stay at the top
  level, and `vite.config` follows `vite` into the part. Rejected: B, C, and D.
  Reason: the reason of each kept field in the background above. The parts
  page records a reason for each kept field, in Milestone 15.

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
  already uses. Milestones 13 and 15 reword the ordinary uses. This plan has
  no ordinary use of the word.

### 10. React runtime of a side with two compilers

Changed on 2026-12-04: the fourth options check of that day added options D
and E, and E came back from **Left out**. The recommendation stays B.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design, raised on 2026-12-04 by answer B of Decision 7. It is the
  first open question of the investigation report.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-sidecar.md:130-131`,
  `docs/protocol/mokly-vite-adapter.md:144-158`,
  `docs/protocol/mokly-vite-adapter-folder-graphs.md:53-57` and `:102-108`,
  `docs/protocol/mokly-configuration-parts.md:125-127`,
  `packages/mokly/src/sidecar/plugins.ts:160-173`,
  `packages/mokly/src/sidecar/vite-contexts.ts:52-76`,
  `packages/mokly/src/sidecar/vite-node-peers.ts:17-44`, and
  `packages/mokly/src/sidecar/vite-evaluate.ts:41`.
- **Terms:**
  - **React runtime:** the `react` and `react-dom` files that the renders of a
    generation load.
- **Background:**
  - A side has one React runtime today. On the esbuild path, the lookup from
    the configuration directory under `moduleResolution` selects it. Under the
    Vite adapter, the setup of the first part whose files compile in a graph
    selects it for every graph, and a setup alias of `react` counts (C18).
  - Under answer B of Decision 7, a side can hold an esbuild generation and a
    Vite generation. The two lookups can select different files, for example
    when a Vite setup aliases `react`, or when its root finds another
    installed React.
  - A render runs in one generation. A module cannot use a registered value
    of the other compiler, so no render crosses compilers. Inside the Vite
    generation, renders do cross graphs, so all Vite graphs keep one React.
  - Node keeps each module that it loads for the whole process. A worker
    already refuses a second Vite generation with other React files, and a
    fresh worker takes it (`vite-node-peers.ts:17-44`). Only the evaluation
    of a Vite generation runs this check (`vite-evaluate.ts:41`). The esbuild
    path keeps only React, React DOM, and Mokly's runtime external
    (`plugins.ts:130-173`).
- **Problem:** No rule says whether the esbuild generation and the Vite
  generation of a side use one React runtime or one each, or which lookup
  selects it.
- **Impact if no action:** Milestone 19 cannot build the second request. If
  the side forces one React, a part whose own lookup selects another React,
  such as through a `react` alias, renders with a React that it did not
  choose.
- **Root question:** Which React runtime does each compiler of a side render
  with?
- **Shared assumptions:**
  - One render uses one React runtime, so hooks and contexts work. Source:
    `docs/protocol/mokly-vite-adapter-folder-graphs.md:102-108`.
  - All Vite graphs of a side share one React runtime, which the setup of the
    first Vite part selects. Source: C18, and the rule in force at
    `mokly-vite-adapter-folder-graphs.md:53-57`.
  - No render crosses compilers. Source: answer B of Decision 7.
- **Options:**
  - **A.** One React runtime for the side. The first part in configuration
    order, of either compiler, selects it with its own lookup. The other
    compiler takes those files as an input of its request, and its own React
    aliases have no effect. Cost: the two requests depend on each other. When
    a Vite part comes first, the esbuild compile waits for that setup to load,
    and a change to its React alias moves the esbuild generation. Effort:
    Medium.
  - **B.** One React runtime for each compiler. The esbuild generation keeps
    the esbuild lookup, and the Vite graphs keep C18 among the Vite parts.
    Each path keeps its own rule, and the two requests stay independent. Cost:
    when the two lookups select different files, one process loads two copies
    of React, and the rule that a side has one React runtime changes. Effort:
    Medium.
  - **C.** One React runtime for the side from the esbuild lookup, when the
    side has an esbuild part. The Vite request takes those files, and the
    React aliases of the setups have no effect. A side without an esbuild part
    keeps C18. Cost: it changes the decision in force that a setup alias
    selects React, and the first esbuild part of a catalogue can change the
    React of its Vite parts. Effort: Small.
  - **D.** One React runtime for the side from the Vite rule. The setup of the
    first Vite part selects it, and the esbuild request takes those files.
    Cost: the esbuild compile waits for that setup to load, and a change to
    its React alias moves the esbuild generation. Effort: Medium. Added by the
    fourth options check of 2026-12-04.
  - **E.** One React runtime required. Each path keeps its own lookup, and
    `bundle` fails with `bundle-failed` when the two lookups select different
    files. Cost: a new build error, which only the user approves, and which
    the decision in force rejects for two setups that select different React
    files (`mokly-vite-adapter-folder-graphs.md:102-108`). Effort: Small. The
    fourth options check of 2026-12-04 brought it back from **Left out**.
- **Left out:** A React runtime for each part or for each Vite graph, because
  a render of one Vite graph can render a value of another graph, and its
  hooks then fail. A sidecar process for each compiler, and a configuration
  field that names the React files, because the fourth options check found
  that neither is a real choice of the runtime that a render uses.
- **Wider fix:** None, because each option is one rule for the side.
- **Previous examples:** C18, and the decision in force that one React serves
  every graph (`mokly-vite-adapter-folder-graphs.md:102-108`). A worker that
  loaded other React files gives way to a fresh worker
  (`vite-node-peers.ts:17-44`).
- **Related:** Decision 7, whose answer B gives a side two generations.
- **Recommendation:** B, which the fourth options check of 2026-12-04 kept. No
  render crosses compilers, so one React for each compiler keeps hooks
  working, keeps the React rule of each path, and keeps the two requests
  independent. The worker check for other React files runs only for Vite
  generations, so an esbuild generation does not trip it. A and D keep one
  React in each process, at the cost of a dependency between the two requests.
- **Action:** ask the user, because B changes the rule in force that a side
  has one React runtime, at `docs/protocol/mokly-sidecar.md:130-131`, and
  answer B of Decision 7 does not cover React.

### 11. Parts that share a folder but compile differently

Changed on 2026-12-04: the fourth options check of that day gave a new root
question, raised the effort of A to Large, and added options D, E, and F. The
recommendation changed from C to D, and the wider fix from C to E. The title
says "folder" in place of "setup", because an esbuild part has no setup.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design, raised on 2026-12-04 by answer B of Decision 7 and answer
  A of Decision 8. It widens the third open question of the investigation
  report.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-configuration.md:220-222`,
  `docs/protocol/mokly-vite-adapter-setups.md:22-28`,
  `docs/protocol/mokly-vite-adapter-storybook.md:134-156`,
  `packages/mokly/src/sidecar/compiled.ts:103-107`,
  `packages/mokly/src/sidecar/render-session.ts:11-24`,
  `packages/mokly/src/sidecar/vite-evaluate.ts:112`, and
  `plans/follow-ups/shared-preview-css-per-folder.md`.
- **Terms:**
  - **Setup source:** the folder from which a part takes its Storybook
    preview and, as a Vite part, its setup: its Storybook folder, or its base
    folder when it has no Storybook folder.
- **Background:**
  - Two parts can name one Storybook folder, or get it as the default
    `.storybook` of one base folder under answer A of Decision 2. They then
    share its preview, its read of `main.*`, and, under the Vite adapter, its
    setup and its graph (C15). Vite parts without a Storybook folder that have
    one base folder share its app setup (C17).
  - Each part without `dir` has the configuration directory as its base
    folder (C1). So all such parts share the `.storybook` of that directory,
    and answer A of Decision 2 has no switch that turns the default off. A
    shared folder is then a common case, not a corner case.
  - Under answer B of Decision 7, each part chooses its compiler. Under answer
    A of Decision 8, each Vite part names its own optional file. An esbuild
    part has no setup (C17), so only two optional files can give one setup
    source two setups.
  - So two parts with one setup source can differ in compiler or in optional
    file. An esbuild part compiles the folder's preview without the
    `sb.mock()` mocks, and a Vite part compiles it with Storybook's merged
    setup. Two optional files can change one setup in two ways.
  - The folder is the key of a Vite graph in the sidecar
    (`compiled.ts:103-107`, `render-session.ts:11-24`,
    `vite-evaluate.ts:112`). Two compiles of one folder in the Vite generation
    then need another key.
  - A preview file has one stylesheet route. The shared preview CSS item
    records that two graphs that select one preview file already link one
    sheet of its CSS, and that item waits for the user.
- **Problem:** No rule says what each part gets from a folder that it shares
  with a part of another compiler or of another optional file: the preview,
  the preview CSS, and the setup.
- **Impact if no action:** Milestones 16, 17, and 19 cannot build such a
  configuration. The stories of one part can get preview CSS that another
  compiler or another optional file transformed.
- **Root question:** When parts that share a Storybook folder or a base folder
  differ in compiler or in optional file, what does each part get from that
  folder: its preview, its preview CSS, and its setup? Changed by the fourth
  options check of 2026-12-04, from "Can the parts that share one setup
  source compile it in different ways?".
- **Shared assumptions:**
  - Each part compiles its files with its own compiler. Source: answer B of
    Decision 7.
  - Each Vite part names its own optional file. Source: answer A of
    Decision 8.
  - Each part has at most one Storybook folder, and its default is
    `.storybook` in its base folder. Source: user decision E, and answer A of
    Decision 2.
- **Options:**
  - **A.** Each part's choice applies. A setup source compiles once for each
    distinct pair of compiler and optional file among its parts. The preview
    then runs in each compile, and each later copy of the preview stylesheet
    takes a route that names its compile, as a later copy of a renderer
    stylesheet does. Cost: a new route rule for preview copies, which overlaps
    the open shared preview CSS item, and a second route form for two app
    setups of one base folder. Two compiles of one folder in the Vite
    generation also need a graph key beyond the folder. Effort: Large, raised
    from Medium by the fourth options check of 2026-12-04.
  - **B.** One compile for each setup source. The first part in configuration
    order that uses the source sets the compiler and the optional file of the
    source's stories and setup for every part that shares it. Cost: the `vite`
    or `vite.config` of the other parts then has no effect on some of their own
    files, against answers B of Decision 7 and A of Decision 8, unless a new
    warning says so. Effort: Small.
  - **C.** Reject the configuration. Parts that share a Storybook folder must
    use one compiler, and Vite parts that share a setup source must name one
    optional file. Otherwise the configuration fails with `config-invalid`,
    and the message names both parts and the folder. Cost: a new rejection.
    Two parts with one base folder and a default `.storybook` then need one
    compiler, also when one of them has no stories. Effort: Small.
  - **D.** A for a difference in compiler, and C for a difference in optional
    file. Parts of both compilers can share a folder. The preview then runs in
    each generation. The esbuild copy of the preview stylesheet keeps the
    route of the preview module, and the Vite copy takes the route of a later
    graph, as under C39. Each story links the sheet of its own generation. The
    stories of an esbuild part get no `sb.mock()` mocks, and
    `storybook-mock-without-vite` names the preview. Vite parts that share a
    setup source and name different optional files fail with
    `config-invalid`, and the message names both parts and the source. Cost:
    a route rule for a later preview copy, which overlaps the shared preview
    CSS item, and a new rejection for two optional files. Effort: Medium.
    Added by the fourth options check of 2026-12-04.
  - **E.** A or D, with option C of the shared preview CSS item. Each module
    root gets an identity of module and compile, so the later sheet of every
    module, not only of a preview or a renderer, takes the folder-prefixed
    route form. Cost: a new route form for the later sheets of every module,
    the widest change of these options. Effort: Large. Added by the fourth
    options check of 2026-12-04.
  - **F.** C, narrowed for compilers. The configuration fails only when the
    stories files of parts of both compilers use one folder, so this check
    runs after discovery. The rule of C for two optional files stays. Cost: a
    new rejection, which fires less often than C. Effort: Small. Added by the
    fourth options check of 2026-12-04.
- **Left out:** A compile of the stories of the folder with both compilers,
  because each stories file belongs to one part and compiles with its
  compiler.
- **Wider fix:** E, changed from C by the fourth options check of 2026-12-04,
  because one identity of module and compile serves the compile, the
  delivery, and the links of every module sheet that differs by compile.
- **Previous examples:** Storybook builds one folder with one builder. Answer
  F of 18e-7 of PR #664 keeps one build for each file. The shared preview CSS
  item records the same two-sheet problem for two folders that select one
  preview file.
- **Related:**
  - Overlap with the follow-up item
    `plans/follow-ups/shared-preview-css-per-folder.md`, which waits for the
    user. A and D add a route for a later copy of a preview sheet, and E
    applies option C of that item, so one answer can serve both.
  - Decision 5, the call of a shared optional file. Decisions 7 and 8, whose
    answers make the case possible.
- **Recommendation:** D, changed from C by the fourth options check of
  2026-12-04. D keeps the compiler of each part, as answer B of Decision 7
  wants, also in the common configuration whose parts share the `.storybook`
  of the configuration directory. It rejects only two optional files on one
  setup source, which no rule can merge into one setup. E is the wider fix,
  at a Large cost.
- **Action:** ask the user, because D adds a new rejection for two optional
  files on one setup source, and a route rule for a later preview copy, which
  no requirement covers.

### 12. Story component uses across compilers

Changed on 2026-12-04: the fourth options check of that day added options D
and E, and the reason of **Action** now rests on the trade-offs of the
options. The recommendation stays A.

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design, raised on 2026-12-04 by answer B of Decision 7.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-story-component-uses.md:14-21`,
  `docs/protocol/mokly-vite-adapter-graph-values.md:12-14`, `:55-57`, and
  `:68`, and `packages/mokly/src/sidecar/vite-evaluate.ts:174-176`.
- **Terms:**
  - **Story component:** the `component` of a stories meta. A rendered JSX
    element whose type is that component is a use, and Mokly records it as an
    instance of the stories entry.
- **Background:**
  - A registered value is a definition that Mokly registers, or a story
    component (`mokly-vite-adapter-graph-values.md:12-14`). Across Vite graphs,
    its copies match one entry by declaring keys. Only the Vite path records
    these keys (`vite-evaluate.ts:174-176`).
  - Under answer B of Decision 7, each generation compiles only the stories
    files of its own parts, so it knows only their story components.
  - Answer B of Decision 7 says that a module cannot use a registered value of
    the other compiler, and that the existing errors report it. The
    `Component` wrapper and a definition link fail with those errors (C40). A
    story component has no wrapper and no link, so no error sees its use.
- **Problem:** A screen, a component, or a story of one compiler that renders
  the story component of a stories file of the other compiler renders it as a
  plain component. Mokly records no instance and gives no message.
- **Impact if no action:** The usage records, the component pages, and
  Changes of such a stories entry miss these uses, with no message.
- **Root question:** What does Mokly do with a use of a story component whose
  stories file compiles with the other compiler?
- **Shared assumptions:**
  - Each generation compiles only the entry modules and stories files of its
    own parts, with their imports. Source: answer B of Decision 7.
  - Only the Vite path records declaring keys. Source: the code,
    `vite-evaluate.ts:174-176`.
- **Options:**
  - **A.** State a limit. The use renders and records no instance, as a value
    without a key does today, and the protocol pages name the limit. Effort:
    Small.
  - **B.** A new build warning when a module of one compiler imports a module
    that exports a story component of the other compiler. The core sees the
    import, not the use, so the warning can name a module that renders no
    use. It adds a warning code, which only the user approves. Effort: Medium.
  - **C.** Record the use across compilers. The esbuild path records declaring
    keys, and the core matches the rendered types of each generation with the
    story components of the other. It is close to option D of Decision 7,
    which the user did not choose. Effort: Large.
  - **D.** An identity that the author gives, such as a Mokly id on the story
    component, which ties its copies in both generations. Cost: new public
    API, and it reverses the decision in force that rejects an authoring field
    for an explicit identity (`mokly-vite-adapter-graph-values.md:68`).
    Effort: Medium. Added by the fourth options check of 2026-12-04.
  - **E.** A, and a note on the page of the component that its uses from parts
    of the other compiler are not recorded. Cost: the note changes the read
    model, `@mokly/ui`, and the cloud contract fixtures. Effort: Large. Added
    by the fourth options check of 2026-12-04.
- **Left out:** A compile of every stories file in both generations, for its
  meta only, because a stories file that only one compiler can compile, such
  as one with a Vite plugin import, then fails the other generation.
- **Wider fix:** C, because it removes the missing records for every use.
- **Previous examples:** A value without a key matches its entry only in the
  graph that registered it (`mokly-vite-adapter-graph-values.md:55-57`). A use
  of a story component from the other file of a split gives no message
  (`mokly-vite-adapter-graph-splits.md:33-34`).
- **Related:** Decision 7, whose answer gives the limit for definitions.
- **Recommendation:** A, which the fourth options check of 2026-12-04 kept. No
  error can see such a use without keys on both paths, and the limit follows
  answer B of Decision 7, which supports no registered value across
  compilers. The guide of Milestone 13 states the limit and its workaround:
  one compiler for the parts whose components another part renders. C records
  every use, at a Large cost.
- **Action:** ask the user, because the options have real trade-offs and no
  option is clearly best. A leaves records that miss uses with no message. B
  warns about imports, not uses. C and E are Large, and D adds public API that
  a decision in force rejects.

## Design

Each item below is my design call, made on 2026-12-03, unless it names a user
decision. A call that changed on 2026-12-04, for the answers of that day, says
so with the words "Changed on 2026-12-04", and each such change is my call of
that date. Design calls C33 to C44, under "The compiler of each part", are my
calls of 2026-12-04. The documentation milestones write the requirements, and
the code milestones build them.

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
  `stylesheets`, `storybook`, and `vite`. The flat shape holds `roots`,
  `renderer`, `postcss`, `stylesheets`, `storybook`, and `vite` at the top
  level. Its base folder is the directory of the configuration file, and `dir`
  exists only inside `parts`. A configuration with `parts` and a top-level part
  field fails with `config-invalid`. The message is
  `{field}: a configuration with parts sets this field in a part, not at the top level`.
  It names the first such field in the order `roots`, `renderer`, `postcss`,
  `stylesheets`, `storybook`, `vite`. The schema rejects the same combination,
  so that editors show it. Reason: user decision E. The order gives one message
  for each configuration. Changed on 2026-12-04: `vite` joins the part fields
  and the end of the order, under answer B of Decision 7.
- **C4.** A part without `roots` has the root `specs` in its base folder.
  Reason: a flat configuration without `roots` has the same default.
- **C5.** The catalogue-wide fields are `$schema`, `repoRoot`, `colorSchemes`,
  `instanceNameProps`, `moduleResolution`, `review`, and `watch`. They sit at
  the top level in both shapes, and no part has them. Reason: user decision E
  says that the top level keeps only the settings for the whole catalogue, and
  answer A of Decision 8 keeps each of these fields there. `colorSchemes` stays
  because the read model and the cloud contract fixtures hold one scheme set,
  and an entry can opt out of a scheme. `review` stays because each side has
  one base, and `watch` stays because one watcher serves the catalogue, with
  repository-relative paths. C7 and C8 give the reasons for `moduleResolution`
  and `instanceNameProps`. Changed on 2026-12-04: `vite` left this list for
  the part, under answer B of Decision 7.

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
  `storybook` folder, its `vite.config`, and the stylesheet paths that the
  components of the part declare. The default Storybook folder, `.storybook`,
  also resolves from the part's base folder, under answer A of Decision 2.
  These paths resolve from the configuration directory: `repoRoot`,
  `parts[].dir`, and `moduleResolution.packageRoots`. These rules stay:
  `roots[].files` from the root, `watch.rules[].paths` from the repository
  root, and `sourcePackages` folders from the package root. Vite and the first
  `@storybook/react` lookup keep resolving from the configuration directory,
  so one side loads one Vite package for every Vite part. React and React DOM
  keep the start of their lookup there too, and Decision 10 decides whether
  the two compilers of a side share one React runtime. Reason: user decision E
  for part paths. One Vite package serves the setups of a side, as today.
  Changed on 2026-12-04: `vite.config` resolves from the part's base folder,
  because answer A of Decision 8 makes it a path of the part, and user
  decision E resolves every path of a part from its base folder. A flat
  configuration has the configuration directory as its base folder, so its
  `vite.config` keeps today's base.
- **C7.** `moduleResolution` stays at the top level, under answer A of
  Decision 8. Reason, changed on 2026-12-04: every esbuild part of a side
  compiles into one esbuild program, with one set of resolution options.
  Settings for each part would need one program for each setting, and a module
  that two esbuild parts import would then compile in two programs, so a
  registered value of one part could not reach a screen of the other. The two
  repository catalogues differ only in the order of `.js` and `.jsx` in
  `resolveExtensions` and in `packageRoots`. Under the Vite adapter, each setup
  replaces all of these settings except `packageRoots` and `sourcePackages`.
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
  renders without a renderer, as today. On the esbuild path, the renderer of
  every esbuild part bundles into the one esbuild program of the side. Reason:
  the folder graph rule in force already renders a component with the renderer
  of its own graph. Changed on 2026-12-04: the esbuild program holds the
  renderers of the esbuild parts only, under answer B of Decision 7, and each
  component renders in the generation of its own part's compiler (C36).
- **C12.** A screen or component document links the bundled stylesheet of the
  renderer of each part of its React content, in configuration order. A screen
  or component document with no React content links the stylesheet of its own
  part's renderer, at the route of that renderer module, when that route
  exists. Today such a document links the one renderer's stylesheet
  (`crates/mokly-graph/src/stylesheet_routes.rs:103-104`,
  `docs/protocol/mokly-vite-adapter-styles.md:163-165`). Decision 3 decides
  which renderer stylesheet a story document links. An entry root drops only
  the closure of its own part's renderer. A renderer module that several parts
  name delivers one stylesheet for each graph that runs it, under the route
  rule of folder graphs. Reason: this extends the decision in force for folder
  graphs, PR #664 decision 18e-7 F, from graphs to parts.
  Orchestrator design call of 2026-12-03, extending C12: a screen or component
  document links the renderer stylesheet of its own part first, then that of
  each other part of its React content, in configuration order. Reason: the
  document belongs to its own part, so it keeps its part's global CSS also
  when its only React content is a component of another part. Decision 6
  decides which copy of its own part's renderer stylesheet such a document
  links under two or more Vite setups.
  Changed on 2026-12-04: a renderer module that parts of both compilers name
  also delivers one stylesheet from the esbuild generation, which takes the
  route of the renderer module under C39. The stylesheet of each part of the
  React content comes from the generation and the graph where that content
  renders.

### PostCSS modules and shared files

- **C13.** Each stylesheet delivery root transforms with the PostCSS module of
  its owner part. An entry module root and a stories file root belong to their
  own part. Under the Vite adapter, the setup takes the place of the module, as
  today. A message names a part's field, such as `parts[1].postcss` in the
  `vite-replaced-setting` warning. Reason: user decision E gives each part its
  PostCSS module. One module for each root keeps one route for each file.
  Changed on 2026-12-04: the owner part's compiler chooses between its PostCSS
  module and its setup (C38), so "under the Vite adapter" means "when the
  owner part is a Vite part".
- **C14.** Every stylesheet delivery root has one owner part. An entry module
  root or a stories file root belongs to its own part. Decision 4 decides the
  owner part of a configured or declared stylesheet, a renderer, or a preview
  file. When the owner part is an esbuild part, its module transforms the file
  once, at its one route. When the owner part is a Vite part, a configured or
  declared stylesheet takes the owner part's setup and bundles once. A
  renderer follows C12, and a preview file runs in the one graph of its
  folder. Reason: each root needs one module or setup, and answer F of 18e-7
  of PR #664 keeps one build for each file. User decision E removes the
  first-folder step of today's location rule
  (`docs/protocol/mokly-vite-adapter-folder-graphs.md:45`). Changed on
  2026-12-04: the compiler of the owner part decides, not the compiler of the
  side (C38).

### Storybook folders

- **C15.** Each part has at most one Storybook folder: its `storybook` field,
  or the default of answer A of Decision 2, `.storybook` in its base folder
  when that folder exists. `storybook` keeps its string and object forms, and
  `url` stays in the object form. A root without `dir` needs its part to name
  a Storybook folder. It takes its directories from that folder's `main.*`.
  Two parts can name one folder. They then share its preview, its read of
  `main.*`, and, when both are Vite parts, its setup and its graph. The
  stories of a part get the story URLs of that part's `url`. Reason: user
  decision E moves the field to the part, and decision 9 keeps its goal.
  Changed on 2026-12-04: Decision 11 decides whether parts that share a folder
  can differ in compiler or in optional file.
- **C16.** A configuration that still has `roots[].storybook` fails with
  `unknown configuration field: storybook`, with no warning and no migration.
  The upgrade guide gives the migration step. Reason: the configuration page
  has no warning or migration for a removed field
  (`docs/protocol/mokly-configuration.md:117-120`).

### Vite setups

- **C17.** Each Vite part has one setup: the merged setup of its Storybook
  folder, or else the app setup of its base folder, whose Vite root is that
  base folder, as the part's optional file changes it. An esbuild part has no
  setup. Vite parts with one setup share one graph. A side whose Vite parts
  have one setup keeps one graph. The files of a Vite part run in the graph of
  its setup, and each Vite part's renderer runs in that graph. The Vite graphs
  of a side form its Vite generation. Reason: user decision E, "each part has
  its own setup". One graph for each setup keeps the folder graph rules in
  force. Changed on 2026-12-04: `vite` and `vite.config` moved into the part
  under answers B of Decision 7 and A of Decision 8, so only Vite parts have a
  setup. Decision 11 decides the parts of one setup source that differ in
  compiler or in optional file.
- **C18.** The setup of the first Vite part, in configuration order, whose
  files compile in a graph selects the one React runtime of every Vite graph.
  Reason: one render needs one React, and a render of one Vite graph can render
  a value of another graph. User decision E removes the first-root rule for
  React (`docs/protocol/mokly-vite-adapter-folder-graphs.md:55`), and the first
  part takes its place. Changed on 2026-12-04: the rule covers the Vite parts
  and the Vite graphs only. Decision 10 decides whether the esbuild generation
  shares that runtime.
- **C19.** The optional file of each Vite part runs once for each setup of the
  parts that name it. `app()` loads the Vite config of the folder's parent, or
  of the part's base folder for an app setup. Decision 5 decides whether the
  call also names its setup. Reason: an app setup of a part loads the Vite
  config of its own base folder. Changed on 2026-12-04: each Vite part names
  its own optional file under answer A of Decision 8, and Decision 11 decides
  the parts of one setup source that name different files.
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
  central Storybook folder and has no rule for a tie. Changed on 2026-12-04:
  only the setups of Vite parts count, because an esbuild part has no setup
  and no graph of the Vite generation.

### Keys, fixtures, and the base side

- **C23.** These keys include the settings of every part, with each part's
  effective Storybook folder, its `vite` field, and its optional file, and
  without `url`: the configuration key, the comparison policy, the kept-base
  key, the comparison fence, the stylesheet settings key, and the bundle cache
  key. One configuration key covers all parts. Reason: configuration edits are
  rare, and a key for each part adds complexity for no measured need. Changed
  on 2026-12-04: the `vite` field and the optional file are now settings of
  each part. The bundle cache key belongs to the esbuild generation only,
  because the bundle cache never stores a Vite compile.
- **C24.** The render input key of an entry includes the closure of its own
  part's renderer only, in the module graph of its own generation and graph.
  Reason: an edit of one part's renderer then moves only the keys of that
  part's views. Changed on 2026-12-04: the closure comes from the generation
  of the part's compiler (C37).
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
  PostCSS module as an esbuild part, or a local stylesheet as a Vite part.
  Reason: the comparison rules already read each side's own configuration.
  Changed on 2026-12-04: the compiler of each part decides, not the compiler
  of the side, and C42 gives the rest of the base side.

### The sidecar request

- **C27.** Each `bundle` request of a side lists the parts of its compiler in
  configuration order. It maps each of its entry modules and stories files to
  its part. Milestone 6 adds each part's renderer. Milestone 10 adds each
  part's Storybook folder candidate and base folder. Milestone 17 adds the
  optional file of each Vite part. A screen or component render uses the
  renderer of the part of its handle's module. These fields go: `renderer`,
  `storybookFolders`, `viteInputs.entryFolders`, `viteInputs.storybookFolders`,
  `viteInputs.config`, and `TransformViteCssParams.rootStorybookFolder`.
  Reason: the file map turns the folder maps into derived values, which the
  replaced-way rule deletes. Changed on 2026-12-04: a side sends one request
  for each compiler under answer B of Decision 7 (C35), in place of one request
  for every part. The reason "one request keeps one generation and one React
  runtime" no longer holds.
- **C28.** A side keeps one PostCSS context for each attempt. Each
  `processCss` call names the module of its root's owner part. The sidecar keeps
  a prepared child for each pair of context and module. Reason: the sidecar
  already keys its children by context and module
  (`packages/mokly/src/sidecar/postcss.ts:125`), and each module then starts
  warm. Changed on 2026-12-04: only a root whose owner part is an esbuild part
  goes through `processCss` (C38).

### Errors, types, and the cloud

- **C29.** The existing errors cover the collisions between parts:
  `duplicate-path`, `case-collision`, `duplicate-folder`, the root overlap, the
  duplicate root directory, and the route collision. A message names a setting
  by its JSON path, such as `parts[1].roots[0].dir`. A flat configuration keeps
  today's names. This change adds no error beyond the error of C3, the checks
  of answer E of Decision 1, and the answer of Decision 11. Reason: these
  errors already apply to every root of one catalogue, and parts have no names
  that can collide. Changed on 2026-12-04: the clause of C40 joins two existing
  errors, and C36 keeps `duplicate-export` inside one generation. Neither adds
  an error code or a rejection.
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
  `instanceNameProps`, and `$schema`. Changed on 2026-12-04: the generated type
  has `vite` on the part (C33).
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

- **C32.** Milestones 3 to 11 build the behaviour of parts area by area, and
  Milestones 16 to 21 build the compiler of each part. Until its milestone, an
  area keeps a temporary state from the list below. The status lines of the
  protocol pages say which behaviour is not built. Reason: this keeps each
  milestone small, it adds no temporary error, and no temporary state reaches
  `main`. Changed on 2026-12-04: the last three states belong to the compiler
  of each part. The temporary states:
  - `ResolvedConfig::renderer()` and `postcss()` return the first part, in
    configuration order, that names a module. Milestones 8 and 9 delete them.
  - A document uses the rules of every part in configuration order.
    Milestone 5 deletes this.
  - Each Vite graph runs the first part's renderer. Milestone 7 deletes this.
  - Each resolved root keeps a copy of its part's Storybook folder.
    Milestone 11 deletes it.
  - The entries of a part without a Storybook folder run in the graph of the
    first part with one. Milestone 10 deletes this.
  - From Milestone 16, `ResolvedConfig::vite()` returns whether any part uses
    the Vite adapter, so a side compiles every part with the Vite adapter when
    one part asks for it. Milestone 19 deletes this for the compile and the
    stylesheets. Until Milestone 20, the configuration warnings, the `postcss`
    check, and the base side still read it, and Milestone 20 deletes it.
  - From Milestone 16, a side uses the optional file of the first Vite part,
    in configuration order, for every setup. Milestone 17 deletes this.
  - From Milestone 19, a source edit that reaches one generation of a side
    reaches every generation of the side. Milestone 21 deletes this.

### The compiler of each part

These calls build answer B of Decision 7 and answer A of Decision 8, from the
facts of the investigation report,
`.context/config-parts/per-part-builder-report.md`. Each is my call of
2026-12-04.

- **C33.** `vite` is a part field. The flat shape keeps it at its top level,
  and the parts shape sets it in each part. A parts configuration with a
  top-level `vite` fails with the error of C3. A part whose `vite` is `true` or
  an object is a Vite part. Every other part is an esbuild part, so esbuild
  stays the default. `vite.config` stays the optional `config` field of the
  `vite` object, and it names the part's own optional file. The parts shape
  has no default `vite` at the top level. Reason: answers B of Decision 7 and
  A of Decision 8. A default at the top level would give `vite` two places,
  which user decision E rejected with its option D.

Example of a parts shape with two compilers:

```json
{
  "parts": [
    { "dir": "apps/site", "renderer": "src/render.tsx" },
    {
      "dir": "packages/ui",
      "renderer": "renderer.tsx",
      "vite": { "config": "mokly.vite.ts" }
    }
  ]
}
```

- **C34.** The compiler of each file:
  - An entry module and a stories file compile with the compiler of their
    part.
  - An import compiles with the compiler of its importer, as an import
    resolves in the graph of its importer today. So a module that entries of
    both compilers import compiles in both generations, and an edit to it
    rebuilds both.
  - The renderer of a part compiles with the compiler of the part. A renderer
    module that parts of both compilers name compiles in both generations,
    and each render uses the copy of its own part's compiler.
  - The selected preview file of a Storybook folder compiles with the
    compiler of the parts that use the folder. Decision 11 decides parts of
    both compilers.
  - A stylesheet delivery root takes the compiler of its owner part (C38).

  Reason: answer B of Decision 7 gives each part its compiler, and the import
  rule of folder graphs already compiles an import in the graph of its
  importer.

- **C35.** A side holds one generation for each compiler that its parts use.
  The core sends one `bundle` request for each such compiler, and none for a
  compiler that no part uses. A side whose parts use one compiler sends one
  request, as today. Each request holds the parts of its compiler, its own
  entry modules and stories files with their parts, and the settings of the
  side: the resolution settings, `instanceNameProps`, the source root, the
  configuration directory, and the repository roots. Only the Vite request
  holds `viteInputs` and the optional file of each Vite part. `vite` in a
  request names the compile path of that request. The two requests can run at
  the same time, unless the answer of Decision 10 makes one wait for the
  other. Each generation keeps the rules of its compile path. The esbuild
  generation keeps the bundle cache, the edit plans, and its recipe, and the
  Vite generation keeps its recipe and its input rules. A failure of one
  request fails only the renders and the routes that need its generation,
  each with its typed code and its presentation. The routes of the other
  generation stay available. Reason: answer B of Decision 7 gives each
  compiler its own generation, and the rule in force says that a sidecar
  failure fails only the request that needs it, while other routes stay
  available (`docs/protocol/mokly-sidecar-pool.md:20-22`). Changed on
  2026-12-04 after the fourth options check: the first text failed the whole
  side.
- **C36.** The core describes each generation and keeps the definitions of
  each generation apart. Each handle belongs to the generation of its entry
  module, and two handles never collide, because each entry module belongs to
  one part and so to one generation. The core lists the entries, the story
  registrations, and the diagnostics of both generations in one catalogue.
  `duplicate-export` keeps its scope: one definition object that two entry
  modules of one generation export. An entry module of each compiler can
  export one definition, for example through a re-export. Each generation
  then holds its own copy, so the definition gives one entry in each
  generation, with the path that its own exporting module derives. When the
  two entries get one path, the existing `duplicate-path` rule fails them, as
  it fails any two entries with one path. The core sends `bindings` and
  `cssModules` to each generation with its own handles and class maps. It
  sends each render to the generation of the compiler of its part: the part
  of the handle's module for a screen, a component, or a page, and the part
  of the stories file for a story. An HTML screen that uses components of both
  compilers renders each component in its own generation, as C11 says.
  Reason: answer B of Decision 7 routes each render to the right generation.
  A definition takes its identity from the entry module that exports it
  (`docs/protocol/mokly-entry-modules.md:55-61`), so keeping each generation
  apart adds no rejection. It also needs no match by title, which the
  decision in force rejects (`mokly-vite-adapter-graph-values.md:65-66`).
  Changed on 2026-12-04 after the fourth options check: the first text
  matched the copies of two generations by defining module and title, and so
  failed two different definitions with one title from one helper module with
  `duplicate-export`, a new rejection.
- **C37.** The render input key of an entry comes from the module graph of its
  own generation and, for a Vite part, of its own graph. The core builds the
  keys of each generation by the rules of its path: the esbuild generation
  with the edit reuse of Serve, and the Vite generation from its graphs. It
  merges the two key maps, whose entries never overlap. The bundle settings
  that the keys of a generation share hold only the settings of its own
  request. The configuration key of C23 still covers every part. The
  whole-bundle key of the watch contract holds the id of each generation of
  the side. Reason: answer B of Decision 7 merges the keys, and each
  generation keeps the key rules of its path.
- **C38.** Each stylesheet delivery root takes the compiler of its owner part
  (C14). A root whose owner part is an esbuild part transforms with that
  part's PostCSS module, through `processCss`. A root whose owner part is a
  Vite part transforms with that part's setup, in its graph or through
  `transformViteCss`. The local stylesheets of a Vite part go through its
  setup also when the part has no JavaScript, under the rule in force for a
  catalogue without JavaScript. Each generation keeps its own CSS Module class
  maps, and the core registers the scoped names of the esbuild generation
  only, as the esbuild path does today. A module stylesheet that entries of
  both compilers import gets a class map in each generation, and each render
  uses the map of its own generation. The stylesheet attempt of a side holds
  the PostCSS compiler and the Vite transform when the side has parts of both
  compilers. Reason: Milestones 9 and 11 already choose the module and the
  setup by owner part, so the compiler becomes one more choice of the owner
  part, and one build for each file stays, under answer F of 18e-7 of PR
  #664.
- **C39.** A renderer module that parts of both compilers name compiles in
  both generations. Its esbuild copy delivers at the route of the renderer
  module. Each Vite graph that runs it to render a screen or a component
  delivers its copy at the route of a later graph, which names its setup
  (C20). So the esbuild generation comes first in the order of graphs, before
  the Vite graphs in the configuration order of their first part. A document
  links the copy from the generation and the graph where each part of its
  React content renders (C12). Cost: when an esbuild part names the renderer
  module of a Vite part, the copy of the first Vite graph moves to the route
  of a later graph. Reason: the esbuild path has no route form for a later
  copy, and the routes of later graphs already name each Vite setup. So no
  new route form is needed, and the routes of an esbuild part never move when
  a Vite part joins. This answers the second open question of the
  investigation report without a decision. The other order, the first part in
  configuration order, also moves a route when a part joins, and it needs a
  new route form for a later esbuild copy, so this order is better on every
  point.
- **C40.** A module cannot use a registered value of the other compiler, under
  answer B of Decision 7. The existing errors report it:
  - The `Component` wrapper of a registered component fails with
    `render-failed` and
    `{module} export {name} ({viewport}, {colorScheme}): unexported component {title} from {definedIn}`
    (`docs/protocol/mokly-components.md:148-152`).
  - A definition reference in metadata or in a link fails with
    `unknown-link-definition` and
    `{location}: referenced definition {title} from {definedIn} is not exported by an entry module`
    (`docs/protocol/mokly-entry-modules.md:174`).

  When `{definedIn}` is an entry module of a part of the other compiler, the
  message ends with this clause:

  ```text
  ; {definedIn} belongs to parts[{p}], which compiles with {compiler}, and definitions do not cross compilers
  ```

  `{definedIn}` is the JSON-quoted repository-relative path, as in the split
  clause. `parts[{p}]` is the JSON path of the part (C2, C29), and
  `{compiler}` is `esbuild` or `Vite`. The core adds the clause, because only
  the core knows the part and the compiler of every entry module of both
  generations. The sidecar gives the defining module of these two errors as
  data, so no request carries the files of the other compiler. A split clause
  and this clause never meet, because a split lies inside the Vite
  generation. Only the parts shape can give the clause, because one part has
  one compiler. A definition that an imported helper creates in a module that
  is not an entry module gets no clause, as the split clause has the same
  limit. Decision 12 decides a story component of the other compiler. Reason:
  the user's answer says that the existing errors report the limit with a new
  clause. The clause names the part and its compiler, which the author needs
  to move the use or to change the part.

- **C41.** In Serve, an edit reaches each generation whose module graph or
  inputs hold the changed file, and the generation of the compiler of each
  part whose file list changes. The esbuild generation keeps its edit plans
  and its `serveEdit` requests, and the Vite generation rebuilds under the
  Vite input rules. An edit to a module that both generations compile rebuilds
  both. A change to a setup input of a Vite part, such as a Vite config file,
  replaces the sidecar process before the setup loads again, under the rule in
  force. The new process restores the esbuild generation from its recipe,
  without a compile. A change to the `vite` field of a part is a change of the
  configuration. It moves the part's files to the other generation, so both
  generations rebuild. Reason: answer B of Decision 7 keeps the edit plan
  rules of each path, and its option text accepts two rebuilds for a module
  that both compilers use.
- **C42.** Each side loads its own configuration, so each part keeps its
  compiler on each side, and a part can change its compiler between the
  sides. Changes pairs entries by path, so such an entry shows the differences
  of its two renders. Each side holds one generation for each compiler that
  its own parts use. The bundle cache stores the esbuild generation of the
  base side only, as it never stores a Vite compile. The early lease follows
  C26, with the compiler of each part. The base side reads the env files of
  the working tree for its Vite setups when any part of the base configuration
  is a Vite part (`crates/mokly-cli/src/changes_base.rs:167`). One dependency
  installation serves both compilers of a side. Reason: the comparison rules
  already read each side's own configuration, and one installation already
  serves the whole side.
- **C43.** The diagnostics:
  - `vite-replaced-setting` warns once for the `postcss` of each Vite part,
    named `postcss` or `parts[{p}].postcss`.
  - The `moduleResolution` fields `aliases`, `conditions`, `mainFields`,
    `resolveExtensions`, and `loaders` give the warning only when no part is
    an esbuild part, because these fields apply to the esbuild parts.
  - `storybook-mock-without-vite` names the selected preview of each
    Storybook folder whose stories compile with esbuild, with its text of
    today.
  - The lexical-only check of `postcss` applies to the `postcss` of each Vite
    part, and the `postcss` of an esbuild part keeps the full check
    (`crates/mokly-catalogue/src/config_postcss.rs:44`).
  - A side that cannot load `vite` fails its Vite request with
    `bundle-failed`, as today. Only the renders and the routes that need the
    Vite generation fail, under C35, and the esbuild generation keeps
    rendering. Changed on 2026-12-04 after the fourth options check: the
    first text failed the whole side.

  Reason: a warning names a setting that has no effect, and these settings
  keep their effect on the parts of the other compiler. No warning code and no
  error code is new.

- **C44.** No `mkc-` crate reads `vite`, and the cloud build runner passes
  only `--config` (C31). The root configuration and the example configuration
  set no `vite`, so each of their sides keeps one esbuild generation. Only the
  document keys of the contract fixtures can change, and
  `cargo xtask mokly-fixtures` regenerates them in each milestone that moves
  them. A customer configuration in the flat shape keeps its top-level
  `vite`. Reason: these are the cloud's only links to the configuration and to
  the compiler.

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

- [ ] Add `mokly-configuration-parts.md` with these sections:
  - [x] The two shapes with one example each (C3, C5), and the part fields and
        the base folder (C1, C4).
  - [x] The paths and their bases (C6), and membership and configuration order
        (C9).
  - [x] The catalogue-wide fields with the reasons of C7 and C8.
  - [x] The error and the message of C3, and the setting names of C29.
  - [x] Decision E with its rejected options A to D.
  - [ ] The checks of answer E of Decision 1 in "Checks And Messages": an
        empty `parts`, and a `parts[{p}].dir` that is not an existing
        directory, fail with `config-invalid` and name their setting. A part's
        `dir` gets the existence, traversal, and link rules of `roots[].dir`
        and of the Storybook folder. Give the decision with its rejected
        options A to D.
  - [ ] In "Paths", the default Storybook folder of answer A of Decision 2,
        `.storybook` in the part's base folder, with a link to
        `mokly-storybook.md#storybook-folders`.
  - [x] Link the page from `mokly-configuration.md`. Leave
        `docs/protocol/README.md`, which lists pages selectively and has 250
        lines.
- [x] Update `mokly-configuration.md`:
  - [x] The field list, with `parts`, and with `storybook`, `renderer`,
        `postcss`, and `stylesheets` as part fields.
  - [x] "Shape" with the bases of C6, and "Validation" with the `storybook`
        settings as part fields.
  - [x] "Roots" with C15, and "Layout" with one part for each product.
- [ ] `mokly-configuration.md`, "Validation": an empty `parts` and a part `dir`
      that is not an existing directory, under answer E of Decision 1.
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
- [ ] Update `mokly-configuration-imported-styles.md`: configured paths from the
      part's base folder, and the PostCSS module of each root's owner part
      (C13, C14).
  - [ ] Waits for Decision 4: the owner part of a stylesheet that one part
        links and another part holds, or that several parts link.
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

Depends on: 1, except its TODOs that wait for a decision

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

- [ ] Rendering and stylesheets:
  - [ ] `mokly-rendering.md`: the renderer of each part (C11), and one graph
        with every renderer. The stylesheet list uses the rules of the entry's
        part and the renderer stylesheets of C12, with their decision text.
    - [ ] Waits for Decision 3: the renderer stylesheet of a story document,
          now in `mokly-renderer-stylesheets.md`.
    - [ ] Waits for Decision 6: the renderer stylesheet of a document without
          React content of an HTML-only part.
  - [ ] `mokly-imported-styles.md`: the delivery roots with the renderer of
        each part, the closure removal of C12, the owner part of C14, the
        PostCSS module of C13, and the later-graph routes of C20. Split the
        page.
    - [ ] Waits for Decision 3: the closure removal for preview and story
          stylesheets.
    - [ ] Waits for Decision 4: the owner part of a stylesheet that one part
          links and another part holds, or that several parts link.
    - [ ] Waits for Decision 6: the renderer roots of an HTML-only part under
          two or more Vite setups, in `mokly-imported-styles.md` and
          `mokly-imported-styles-graph-routes.md`.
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
- [ ] Storybook:
  - [ ] `mokly-storybook.md`, "Storybook Folders": the part's folder (C15), and
        decision 9 as "a part names its Storybook folder". The rejected
        alternative is a folder for each root.
    - [ ] The default folder of answer A of Decision 2, at `:31-32`: a part
          without `storybook` uses `.storybook` in its base folder, when that
          folder exists. Give the decision with its rejected options B to F.
  - [x] `mokly-storybook-links.md`: `url` in the part's `storybook` object,
        `parts[{p}].storybook.url` in the error, and keys with each part's
        effective folder.
  - [x] `mokly-storybook-main.md`: the reads before discovery for a part (C15).
  - [x] Read `mokly-storybook-setup.md` and `mokly-storybook-failures.md`.
        Change each sentence that assumes a root's folder or one renderer.
- [ ] Vite adapter:
  - [x] `mokly-vite-adapter.md`: "The Setup" with the setup of each part
        (C17), the Vite root of an app setup, and React (C18). "Replaced
        Settings" with a part's `postcss` (C13). Split the page.
  - [ ] `mokly-vite-adapter-folder-graphs.md`: one graph for each setup (C17).
        "The Graph Of Each File" loses the first-root rules at lines 37-39,
        41-47, and 54-58. It gains the owner part of C14 for a stylesheet that
        no graph imports, and the renderer of each part. "Workspace Package
        Aliases" gains the rule of C22.
    - [ ] Waits for Decision 4: the setup of a stylesheet that no graph
          imports.
    - [ ] Waits for Decision 6: align the rule of the graphs that need the
          renderer of a part, at `mokly-vite-adapter-folder-graphs.md:49-50`,
          and C17 with the answer.
  - [ ] `mokly-vite-adapter-storybook.md`: the folders of the parts, and the
        optional file (C19).
    - [ ] The default folder of answer A of Decision 2 at `:30-40`: a part
          without `storybook` uses `.storybook` in its base folder, which
          selects Storybook's merged setup.
    - [ ] Waits for Decision 5: the fields of the optional file's call, and
          under answer F the part field `vite.options`.
  - [ ] `mokly-vite-adapter-styles.md`: the renderer stylesheets of each part
        and graph (C12), a stylesheet that no graph imports (C14), the order of
        graphs by the first part that uses their setup, and the route of C20.
    - [ ] Waits for Decision 3: the renderer stylesheet of a story document.
    - [ ] Waits for Decision 4: the setup of a stylesheet that no graph
          imports.
    - [ ] Waits for Decision 6: the renderer stylesheet of an HTML-only part
          under two or more setups.
    - [x] State the extension of C12 of 2026-12-03: a document links the
          renderer stylesheet of its own part first. Leave the copy of that
          stylesheet to Decision 6.
  - [x] `mokly-vite-adapter-inputs.md`: the candidate folders of the parts, the
        Vite config candidates of each app setup's base folder, and the base
        side with its own parts.
  - [x] `mokly-vite-adapter-graph-splits.md`: the clause of C21.
  - [x] Read `mokly-vite-adapter-storybook-mocks.md`. Change each sentence that
        assumes the folders of roots.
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
- [ ] Rewrite each decision in force that this change replaces. Option E of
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
  - [ ] Waits for Decision 4: the stylesheet that no graph imports, `:90-93`.
  - [ ] Waits for Decision 3: the story document rule,
        `mokly-renderer-stylesheets.md:63-73`.
- [x] Add the status lines that link Milestones 4 to 11.

## Milestone 3: Parts shape and path bases

Depends on: 2, except its TODOs that wait for a decision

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
`crates/mkc-mokly-contract/fixtures`.

The schema and the core accept the parts shape. Every path of a part resolves
from its base folder, and every key covers every part. `storybook` stays on
roots until Milestone 4. The renderer, the PostCSS module, and the rules keep
the temporary states of C32.

- [ ] Schema: add `parts` with the part fields, and keep the flat fields at the
      top level. Reject both shapes (C3). Keep `roots[].storybook` until
      Milestone 4.
  - [ ] Keep `configObjects` in `tests/helpers/guides_reference.ts` able to find
        the part fields. It follows `properties` and `items` only, not `$ref`.
  - [ ] Keep `unknown configuration field: {field}` for an undeclared field in
        both shapes, also inside a part
        (`crates/mokly-catalogue/src/config_validation.rs:36-43`).
- [ ] Types and parsing: add the part type and `Config.parts`. Check the rule
      of C3 before the schema check, as `config_postcss::shape` does, so that
      its message wins. Check the duplicate `match` values and the root globs
      of each part.
  - [ ] Compare the authored text of `roots[].dir` for a repeated directory
        only inside one part. Keep the check of the resolved directory across
        all parts. Test two parts that both write `{ "dir": "specs" }` with
        different base folders.
- [ ] Resolution: resolve the parts in configuration order, each with its base
      folder, renderer, PostCSS module, rules, and roots. Give each resolved
      root its part. Resolve the flat shape to one part (C3, C4, C9).
- [ ] Path bases (C6):
  - [ ] Resolve each part path from the part's base folder. Keep the
        configuration directory for `repoRoot`, `parts[].dir`, `vite.config`,
        and `packageRoots`.
  - [ ] Resolve each declared stylesheet from the base folder of its
        component's part (`crates/mokly-render/src/declarations.rs:49` and
        `:76`, `crates/mokly-graph/src/styles.rs:104-139` and `:199-238`).
  - [ ] Delete the configuration-directory base for part paths.
- [ ] Messages (C13, C29): name `parts[{p}].{field}` in the parts shape, in
      each message and warning that names a root, the renderer, the PostCSS
      module, or a rule. Give the `stylesheet-extglob` warning for each rule of
      each part.
  - [ ] Change the path message of `postcss` in
        `crates/mokly-catalogue/src/config_postcss.rs:71` from
        `config-relative` to `base-folder-relative`, and name
        `parts[{p}].postcss` in the parts shape (the extension of C29). Move
        its tests: `crates/mokly-catalogue/src/_tests_/config_postcss_tests.rs:61`,
        `:85`, and `:123`, and `crates/mokly-cli/tests/final_render_tests.rs:54`
        and `:58`.
- [ ] The checks of answer E of Decision 1:
  - [ ] Schema: `parts` has `minItems: 1`, as `roots` has.
  - [ ] One directory check for `roots[].dir`, `parts[].dir`, and the
        Storybook folder, with the existence, traversal, and link steps of
        `root_directory` and `storybook_folder` in
        `crates/mokly-catalogue/src/config_paths.rs:18-72`. Each failure is
        `config-invalid` and names its setting.
  - [ ] Tests, in `crates/mokly-catalogue`: an empty `parts` fails and names
        `parts`. Break: it loads as an empty catalogue. A `parts[1].dir` that
        does not exist fails and names `parts[1].dir`. Break: the error names
        a path below it. A `parts[1].dir` that is a link out of `repoRoot`
        fails as a root `dir` does. Break: the link rules of the two fields
        differ.
- [ ] Keys (C23): include every part in `crates/mokly-graph/src/config_key.rs`,
      `crates/mokly-graph/src/session_proof.rs`,
      `crates/mokly-cli/src/serve_base_key.rs`,
      `crates/mokly-cli/src/serve_changes_native.rs`,
      `crates/mokly-render/src/stylesheets.rs:50-63`, and `cache_key` of
      `crates/mokly-render/src/bundle_inputs.rs`.
- [ ] Make `configured_sidecar` in
      `crates/mokly-cli/src/changes_base_sources.rs:175-180` check every part
      (C26).
- [ ] Add the first two temporary states of C32.
- [ ] Generate the configuration type (C30):
  - [ ] Derive `ts-rs` types for the configuration types, and generate them
        into a folder under `packages/mokly/src/generated`.
  - [ ] Export them from `packages/mokly/src/index.ts`, and delete
        `packages/mokly/src/authoring/config.ts`.
  - [ ] Add the folder to `generated_sources` and to its check in
        `xtask/src/artifacts.rs`.
- [ ] Update the field tables of `docs/guides/authoring/config.md` with `parts`
      and the part fields, so that `tests/guides_reference.test.ts` passes.
- [ ] Tests, each at the lowest level that fails without the change:
  - [ ] A configuration with both shapes fails with the message of C3, in
        `crates/mokly-catalogue`. Break: such a configuration loads.
  - [ ] A part with `dir` resolves its root, renderer, PostCSS module, and
        configured stylesheet from that folder. It resolves `vite.config` and
        `packageRoots` from the configuration directory. Break: a part path
        resolves from the configuration directory.
  - [ ] A component of a part with `dir` declares a stylesheet relative to that
        folder, and its document links the stylesheet, in
        `crates/mokly-render/tests/integration/declaration_tests.rs`. Break:
        the declared path resolves from the configuration directory.
  - [ ] An edit of the second part's renderer path moves the configuration
        key. Break: a key reads only the first part.
  - [ ] An error in a part names `parts[{p}]`. Break: the message names
        `roots[{n}]` without its part.
- [ ] Run `cargo xtask mokly-fixtures`. Commit its output when it changes.
- [ ] Update the Key Code of the READMEs of `crates/mokly-catalogue`,
      `crates/mokly-graph`, and `crates/mokly-render`.
- [ ] Remove or narrow each status line that links this milestone.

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

- [ ] Schema: add `storybook` to the part and to the top level of the flat
      shape. Delete it from roots. A root without `dir` needs its part's
      `storybook` (C15).
- [ ] Core:
  - [ ] Delete `RootConfig.storybook`, and resolve the part's folder from its
        base folder.
  - [ ] Move `url` and the story URLs to the part.
  - [ ] Name `storybook`, `storybook.url`, `parts[{p}].storybook`, and
        `parts[{p}].storybook.url` in messages.
  - [ ] Put each part's effective folder into the keys, without `url`
        (`storybook_links.rs:24-50`).
- [ ] Reads before discovery (`storybook_roots.rs:213-286`): a root without
      `dir` reads its part's `main.*`, and a part with `url` reads `main.*` for
      the titles. Mokly reads each folder once.
- [ ] Give each resolved root a copy of its part's folder (C32), so that the
      readers in `crates/mokly-graph` and `crates/mokly-render` keep working.
      Move the readers in `crates/mokly-catalogue` to the part:
      `config_warnings.rs:56-60`, `discovery.rs:137` and `:183`,
      `config_types.rs:244-255`, and `storybook_roots.rs`.
- [ ] The default folder of answer A of Decision 2: a part without
      `storybook` uses `.storybook` in its base folder, when that folder
      exists, in `config.rs:164` and
      `crates/mokly-graph/src/render_preparation.rs:52-57`.
  - [ ] The configuration of `tests/sidecar_storybook_folders.test.ts:40-75`
        sits in `tools/`, and its second root uses the repository's
        `.storybook` by default. Its second part then names that folder, as
        `storybook: "../.storybook"`, or sets `dir: ".."`, so that its
        assertions stay.
  - [ ] Test, in `crates/mokly-catalogue`: a part whose base folder holds
        `.storybook` gets that folder without the field, and a flat
        configuration in a subfolder no longer takes the repository's
        `.storybook`. Break: the default folder is the repository's
        `.storybook`.
- [ ] Move each Node file that authors `roots[].storybook` to the part's field,
      with every assertion. A configuration whose roots name several folders
      becomes one part for each folder, each with the same renderer and rules.
      `tests/fixtures/design/expectations.json` and
      `examples/basic/specs/design/canvas/stories/_folder.json` stay, because
      their `storybook` is a view fact and an entry slug, not the field.
  - [ ] 18 tests under `tests/`: `sidecar_storybook_changes`,
        `sidecar_storybook_discovery_changes`, `sidecar_storybook_folders`,
        `sidecar_storybook_reads`, `sidecar_storybook_roots`,
        `sidecar_vite_folder_graph_story_uses`, `sidecar_vite_storybook_cli`,
        `storybook_base_dependencies`, `storybook_framework_links`,
        `storybook_links_serve`, `storybook_links`,
        `storybook_main_unreadable`, `storybook_mock_warning`,
        `storybook_preview_changes`, `storybook_preview_module_styles`,
        `storybook_preview_styles`, `storybook_renderer_styles`, and
        `storybook_stylesheet_setups`, each with `.test.ts`.
  - [ ] The fixture builders `tests/fixtures/storybook_folder_graphs.ts`,
        `storybook_vite.ts`, `storybook_stylesheet_setups.ts`, and
        `storybook_renderer_styles.ts`, and
        `tests/browser/storybook_links_fixture.ts`.
- [ ] Move the 25 Rust test files that build `RootConfig` with `storybook` or
      author `roots[].storybook`:
  - [ ] 8 in `crates/mokly-catalogue`: `config_tests.rs`,
        `config_storybook_url_tests.rs`, `storybook_links_tests.rs`,
        `tests/config_storybook_tests.rs`, `declared_controls_tests.rs`,
        `discovery_tests.rs`, `protection_tests.rs`, and `reference_tests.rs`.
  - [ ] 4 in `crates/mokly-cli`: `tests/build_tests.rs`,
        `tests/changes_build_tests.rs`, `_tests_/serve_base/policy_tests.rs`,
        and `serve_watch_tests.rs`.
  - [ ] 4 in `crates/mokly-render`: `key_fallback_tests.rs`,
        `preview_stylesheet_tests.rs`, `storybook_cache_tests.rs`, and
        `bundle_inputs_tests.rs`.
  - [ ] `crates/mokly-graph/src/_tests_/policy_paths_tests.rs`,
        `crates/mokly-html/src/_tests_/support.rs`, 5 files in
        `crates/mokly-static`, and 2 files in `crates/mokly-watch`.
- [ ] Delete the old way: `RootConfig.storybook`, the root `storybook` of the
      schema and of the generated type, and the messages with
      `roots[{n}].storybook`. Search `docs/`, `plans/`, and every `README.md`
      for the old field. Record each plan edit for the pull request.
- [ ] Test: two parts that name two folders give each part's stories the
      preview of their own folder, in `tests/sidecar_storybook_folders.test.ts`.
      Break: a story gets the preview of the other part.
- [ ] Update the field tables of `docs/guides/authoring/config.md`: the root
      table loses `storybook`, and the part and top-level tables gain it.
- [ ] Run `cargo xtask mokly-fixtures`, and commit its output.
- [ ] Update the README of `crates/mokly-catalogue`.
- [ ] Remove or narrow each status line that links this milestone.

## Milestone 5: Stylesheet rules of each part

Depends on: 3

Action: non-ui implementor. Runs in parallel with Milestones 4, 6, and 7.

Files: `crates/mokly-graph/src/{styles,document_composition,planning}.rs` and
`crates/mokly-render/src/declarations.rs`.

Each document uses the rules of its entry's part (C10).

- [ ] Compile the matchers of each part. Link the first matching rule of the
      entry's part (`crates/mokly-graph/src/styles.rs:43-64` and `:156-255`,
      `document_composition.rs:53-71`).
- [ ] Place the declared stylesheets of every rendered component at the marker
      of the entry's part, each from its own component's part.
- [ ] Delete the rule state of C32.
- [ ] Test: two parts have rules with the same `match` and different files.
      Each entry links only the files of its own part. Break: a rule of the
      other part applies.
- [ ] Update the README of `crates/mokly-graph`.
- [ ] Remove or narrow each status line that links this milestone.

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

- [ ] Replace the request field `renderer` with the list of parts, each with
      its renderer. Add the map from each entry module and stories file to its
      part. Run `cargo xtask generate-types`.
- [ ] Fill both from the configuration in
      `crates/mokly-render/src/bundle_inputs.rs`.
- [ ] On the esbuild path, the virtual entry imports each renderer once and
      exports it by part (`bundle-entry.ts:18-77`). A screen or component
      render uses the renderer of the part of its handle's module
      (`render.ts:57-58`).
- [ ] Describe when any part names a renderer
      (`crates/mokly-render/src/definitions.rs:21`,
      `crates/mokly-catalogue/src/prepare_definitions.rs:40`).
- [ ] Put the parts and the file map into the identity in `bundle-recipe.ts`.
      Classify them as setup inputs in `vite-context.ts`.
- [ ] Under several Vite graphs, run the first part's renderer in each graph
      until Milestone 7 (C32).
- [ ] Move each test that builds a `bundle` request with `renderer`, with
      every assertion.
- [ ] Test, in `crates/mokly-render/tests/integration/renderer_path_tests.rs`,
      which runs the core and the sidecar together. Two parts with two
      renderers wrap their own screens. A component that an HTML screen of the
      other part uses renders with its own part's renderer. Break: one renderer
      wraps every entry.
- [ ] Update the READMEs of `crates/mokly-sidecar` and
      `packages/mokly/src/sidecar`.
- [ ] Remove or narrow each status line that links this milestone.

## Milestone 7: Renderer of each part in Vite graphs

Depends on: 6

Action: non-ui implementor. Runs in parallel with Milestone 5.

Files: `packages/mokly/src/sidecar/{vite-entries,bundle-entry,vite-fetch,vite-graph,vite-renderer,vite-evaluate,vite-recipe}.ts`,
`crates/mokly-sidecar/src/vite_folder_graph.rs` and its generated type,
`crates/mokly-render/src/vite_folder_graphs.rs`.

A graph runs the renderer of each part whose entries it compiles.

- [ ] Defer the renderer of each such part in the graph's virtual entry. Record
      one renderer state for each renderer in each graph. A replay loads a
      renderer only when an entry of its part in that graph exports a screen or
      a component.
  - [ ] Waits for Decision 3: under answer B, E, or F, a graph whose part
        names a renderer also compiles that renderer for its CSS when the graph
        renders only stories (`vite-entries.ts:47`).
  - [ ] Waits for Decision 6: under answer B, the graph of a part also
        compiles the part's renderer for its CSS when the part has a document
        without React content, also when no screen or component of the part
        renders in that graph (`vite-entries.ts:47`).
- [ ] Render each screen and component with its part's renderer in its graph.
- [ ] Read the state of each renderer in the core. Keep the first part's
      renderer for routes until Milestone 8.
- [ ] Delete the renderer state of C32 for Vite graphs.
- [ ] Test: under the Vite adapter, two parts that name one Storybook folder
      and two renderers each wrap their own screens. Break: the graph runs one
      renderer for both parts.
- [ ] Update the README of `packages/mokly/src/sidecar`.
- [ ] Remove or narrow each status line that links this milestone.

## Milestone 8: Renderer of each part in keys and renderer stylesheets

Depends on: 5, and 7 except its TODOs that wait for a decision

Action: non-ui implementor.

Files: `crates/mokly-graph/src/{render_inputs,render_calculation,render_preparation,render_reuse,stylesheet_routes,styles}.rs`,
`crates/mokly-render/src/{graph,bundle_style_roots,vite_folder_graphs}.rs`,
`crates/mokly-catalogue/src/config_paths.rs`.

The core keys and links the renderer of each part (C12, C24).

- [ ] Give the render input key of an entry module the closure of its own
      part's renderer (`render_inputs.rs:175-199`, `render_calculation.rs:154`
      and `:185-191`).
- [ ] Make each renderer module a delivery root: once on the esbuild path, and
      once for each graph that runs it under the Vite adapter
      (`bundle_style_roots.rs:97-151`).
  - [ ] Waits for Decision 6: the renderer root of an HTML-only part under
        two or more setups, with its test.
- [ ] Link the renderer stylesheet of the document's own part first, then
      that of each other part of its React content, in configuration order
      (C12 and its extension of 2026-12-03, `stylesheet_routes.rs:31-112`). A
      screen or component document with no React content links its own part's
      renderer stylesheet (`stylesheet_routes.rs:103-104`). The expected links
      of the embedded screen at
      `tests/storybook_folder_graph_renderer_links.test.ts:84` then change.
  - [ ] Waits for Decision 3: the renderer stylesheet of a story document
        (`stylesheet_routes.rs:92-94`), with its test. Under answer D,
        preview and story stylesheets keep the renderer's files on every path
        (`bundle_style_roots.rs:40-46`), and
        `tests/storybook_preview_styles.test.ts:82-89` and `:203-218` change
        their expected links.
  - [ ] Waits for Decision 6: the renderer stylesheet of a document without
        React content of an HTML-only part under two or more setups.
- [ ] Remove only the closure of the entry's own part's renderer from an entry
      root (`bundle_style_roots.rs:22-76`).
- [ ] Delete `ResolvedConfig::renderer()` and `ResolvedModules.renderer`. Move
      every consumer that the replaced ways list.
- [ ] Tests:
  - [ ] An edit of one part's renderer moves only the keys of that part's
        views. Break: it moves every key, or none.
  - [ ] A document links its own part's renderer stylesheet first. An HTML
        screen whose only React content is a component of the other part
        links its own part's renderer stylesheet, then that part's renderer
        stylesheet. Break: the screen links only the renderer stylesheet of its
        React content, or only the first renderer's stylesheet.
  - [ ] An HTML screen of the second part with no React content links the
        second part's renderer stylesheet. Break: it links the first part's
        renderer stylesheet.
- [ ] Update the READMEs of `crates/mokly-graph` and `crates/mokly-render`.
- [ ] Remove or narrow each status line that links this milestone.

## Milestone 9: PostCSS module of each part

Depends on: 8, except its TODOs that wait for a decision

Action: non-ui implementor. Runs in parallel with Milestone 10.

Files: `crates/mokly-catalogue/src/config_postcss.rs` and a new helper for the
owner part,
`crates/mokly-render/src/{stylesheets,postcss,postcss_turns,stylesheet_compiler,stylesheet_cache,leases,bundle,graph}.rs`,
`crates/mokly-graph/src/styles.rs`, `crates/mokly-css/src/types.rs`,
`crates/mokly-sidecar/src/postcss_preparation.rs`,
`packages/mokly/src/sidecar/postcss.ts`.

Each stylesheet root transforms with the module of its owner part (C13, C14,
C28).

- [ ] Add one helper for the owner part of C14. Milestone 11 uses it too.
  - [ ] Waits for Decision 4: the steps for a stylesheet that one part links
        and another part holds, or that several parts link.
- [ ] Transform each root with its owner part's module. Key each transformed
      file by its module too.
- [ ] Prepare each distinct module of the parts in the one context. Keep a
      prepared child for each pair of context and module in
      `packages/mokly/src/sidecar/postcss.ts:46-90`.
- [ ] Delete `ResolvedConfig::postcss()` and `ResolvedModules.postcss`. Move
      every consumer that the replaced ways list.
- [ ] Name `parts[{p}].postcss` in the parts shape in the messages that a
      PostCSS module gives when it loads, under the Configuration table of
      `docs/protocol/mokly-imported-styles-errors.md` (the extension of C29).
- [ ] Tests, in `crates/mokly-render/tests/integration/postcss_contract_tests.rs`:
  - [ ] Two parts with two PostCSS modules transform their own entry and
        configured stylesheets. Break: one module transforms every stylesheet.
  - [ ] A configured stylesheet that both parts name, inside the second part's
        setup root only, transforms with the second part's module, under
        answer A or B of Decision 4. Break: the first part's module wins.
- [ ] Update the READMEs of `crates/mokly-render` and
      `packages/mokly/src/sidecar`.
- [ ] Remove or narrow each status line that links this milestone.

## Milestone 10: Each part's own Vite setup

Depends on: 4, and 8 except its TODOs that wait for a decision

Action: non-ui implementor. Runs in parallel with Milestones 9 and 12.

Files: `crates/mokly-sidecar/src/bundle_params.rs` and its generated types,
`crates/mokly-render/src/{bundle,bundle_inputs,graph,vite_folder_graphs}.rs`,
`crates/mokly-graph/src/{render_inputs,render_preparation}.rs`,
`crates/mokly-catalogue/src/{config_types,render_sources}.rs`,
`packages/mokly/src/sidecar/{storybook-folders,storybook-main,vite-project-config,vite-entries,vite-contexts,vite-context,vite-compiler,vite-recipe,vite-setup,vite-inputs,vite-owner-aliases,bundle-recipe}.ts`,
`packages/mokly/src/vite.ts`, the 21 Node test files that pass the folder maps.

Each part compiles with its own setup (C17 to C19, C21, C22, C27).

- [ ] Add each part's Storybook folder candidate and base folder to the
      request. Delete `storybookFolders`, `viteInputs.entryFolders`, and
      `viteInputs.storybookFolders`. Derive each file's folder from its part.
- [ ] Move the readers of a root's folder copy to the part, except
      `crates/mokly-render/src/vite_stylesheets.rs`, which Milestone 11
      rewrites: `crates/mokly-render/src/{bundle,bundle_inputs,graph}.rs` and
      `crates/mokly-graph/src/{render_inputs,render_preparation}.rs`.
- [ ] Open one graph for each distinct setup. A part without a folder uses the
      app setup of its base folder, with that folder as the Vite root.
- [ ] Select React with the setup of the first part (C18).
- [ ] Call the optional file once for each setup. `app()` loads the Vite config
      of the part's base folder for an app setup (C19).
  - [ ] Waits for Decision 5: under answer B, C, or D, the field of the call
        that names the setup, in `packages/mokly/src/vite.ts` and
        `vite-project-config.ts:96-130`. Under answer F, the part field
        `vite.options` in the schema, and its value in each call.
- [ ] Make the Vite config and env candidates of each app setup's base folder
      setup inputs, on both sides.
- [ ] Name an app setup in the split clause (C21).
- [ ] Owner aliases (C22):
  - [ ] Build them when two or more setups exist, also when one of them is an
        app setup (`vite-contexts.ts:55-58`).
  - [ ] In the graph of an app setup, apply no owner aliases to a file of the
        workspace package that holds the setup's base folder
        (`vite-owner-aliases.ts:21-58`). Storybook graphs keep today's rule.
- [ ] Delete the first-root rule for entries (`vite-entries.ts:32-34`) and for
      React (`vite-contexts.ts:52-75`). Delete the sidecar's `.storybook`
      default (`storybook-folders.ts:27-29`, `vite-project-config.ts:24-27`).
- [ ] Move each test that relies on the first-root rule for entries or React,
      and each test that passes the folder maps, with every assertion.
- [ ] Tests:
  - [ ] A catalogue has a part with a folder and a part without one. The
        second part's screen compiles with the alias of its own base folder's
        Vite config. The folder's preview mocks do not reach it. Break: it runs
        in the first folder's graph.
  - [ ] React comes from the first part's setup. Break: another graph selects
        React.
  - [ ] A catalogue has one Storybook part and one app setup part. An app
        screen imports the source of the component package, and `@/` in that
        package resolves with the alias of the package's Storybook folder.
        Break: Mokly builds no owner aliases for one Storybook folder.
  - [ ] A repository-root `.storybook` folder has an alias, and a part with an
        app setup in its own workspace package has an alias with the same key
        in its own Vite config. A file of that package resolves the key with
        the part's own alias. Break: the alias of the repository-root
        Storybook applies first.
- [ ] Update the READMEs of `crates/mokly-sidecar`,
      `packages/mokly/src/sidecar`, and `crates/mokly-render`.
- [ ] Remove or narrow each status line that links this milestone.

## Milestone 11: Stylesheets and renderer routes of part setups

Depends on: 9 and 10, except their TODOs that wait for a decision

Action: non-ui implementor.

Files: `crates/mokly-render/src/{vite_stylesheets,bundle_style_roots}.rs`,
`crates/mokly-catalogue/src/config_types.rs`, `crates/mokly-sidecar` and its
generated `TransformViteCssParams`,
`packages/mokly/src/sidecar/vite-project-config.ts`,
`crates/mokly-css/src/{paths,types}.rs`,
`crates/mokly-graph/src/stylesheet_routes.rs`.

A stylesheet that no graph imports takes its owner part's setup, and an app
setup gets its renderer route (C14, C20).

- [ ] Send the setup of the owner part with each `transformViteCss` request.
      Delete `rootStorybookFolder`, the location steps and the first-folder
      fallback of `stylesheetFolder` (`vite-project-config.ts:40-66`), and the
      `standalone_roots` of `vite_stylesheets.rs:44-86`.
  - [ ] Waits for Decision 4: the owner part that the core sends.
- [ ] Delete the folder copy on each resolved root (C32).
- [ ] Give a later app setup graph the route of C20.
- [ ] Waits for Decision 4: move the test "configured and declared
      stylesheets use root ownership, folder parents, and the first folder" in
      `tests/storybook_stylesheet_setups.test.ts:31-73` to the answer. Keep
      each assertion that the answer keeps. The owner of `shared/declared.css`
      and of `packages/web/ui/theme/ui.css` can change, because the parts of
      the moved test replace the first folder and the folder parents. Name
      each changed expectation and its reason in the report.
- [ ] Tests:
  - [ ] Waits for Decision 4: under answer A, a stylesheet that only the
        second part links takes the second part's setup, also when it lies in
        the first part's setup root. Break: the location of the file decides.
  - [ ] A renderer that a Storybook part and a later app setup part share
        delivers at the module route and at the route of C20. Break: both
        graphs use one route.
  - [ ] A later app setup graph of a part whose base folder is the repository
        root delivers its renderer stylesheet at
        `styles/x~/vite-app/{renderer module path}.css` (the extension of
        C20). Break: the route has no folder segment, so it equals the module
        route of a file in a `vite-app` folder.
- [ ] Update the READMEs of `crates/mokly-render` and `crates/mokly-css`.
- [ ] Remove or narrow each status line that links this milestone.

## Milestone 12: Base side of a comparison

Depends on: 8 and 9, except their TODOs that wait for a decision

Action: non-ui implementor. Runs in parallel with Milestones 10 and 11.

Files: `crates/mokly-cli/tests/changes_build_tests.rs` or a Node
`tests/static_changes_*.test.ts` file, with its fixture.

Each side of a comparison loads its own shape (C26).

- [ ] Test: a flat base configuration, and a working configuration with the
      same settings in its first part and a new second part. The entries of
      the first part show no change, and the entries of the second part are
      added. Break: Changes pairs entries by part, or one side uses the other
      side's setup.
- [ ] Test: the reverse, a parts base configuration and a flat working
      configuration. Break: the base side reads the working shape.

## Milestone 15: Documentation of the compiler of each part

Depends on: 1 and 2, except their TODOs that wait for a decision

Action: docs implementor. The groups below touch different pages, so several
docs implementors can run them in parallel.

These pages state the compiler of each part: the `vite` field of a part, the
generations of a side, the routing of each render, the compiler of each
stylesheet, the limit across compilers, Serve, the base side, and the
diagnostics (C33 to C44). Each rule says whether it applies to a part, a
graph, or a stylesheet. Each page keeps each decision in force next to its
requirement, without history. Each page is under `docs/protocol` unless its
path says otherwise. A page that passes 250 lines splits along a section, in
the same change. These pages have 240 lines or more today:
`mokly-configuration.md`, `mokly-vite-adapter.md`, `mokly-sidecar.md`,
`mokly-sidecar-recipes.md`, `mokly-imported-styles.md`, `mokly-components.md`,
`mokly-imported-assets.md`, `mokly-story-component-uses.md`,
`mokly-package.md`, and `docs/architecture/rust-core.md`. Each changed page
gets status lines that link Milestones 16 to 21.

- [ ] Configuration:
  - [ ] `mokly-configuration-parts.md`:
    - [ ] "Shapes" and "Part Fields": `vite` as a part field, at the top level
          of the flat shape and in each part of `parts`, with an example part
          that sets `vite` (C33).
    - [ ] "Paths": `vite.config` from the part's base folder (C6).
    - [ ] "Catalogue-Wide Fields": the list without `vite`, and a decision
          with the reason for each kept field, under answer A of Decision 8
          (C5, C7, C8).
    - [ ] "Checks And Messages": the order of the C3 message, with `vite`
          last.
    - [ ] The decision of answer B of Decision 7, with its rejected options
          A, C, D, and E.
    - [ ] Waits for Decision 10: the reason "one side has one React runtime"
          at `:125-127`.
  - [ ] `mokly-configuration.md`: the field list at `:22-55`, with `vite`
        among the part fields, "Shape" with the base of `vite.config` at
        `:78-79`, and "Validation" with the `vite.config` of each part.
    - [ ] Waits for Decision 11: under answer C, D, or F, the check of the
          parts that share a setup source, as the answer gives it.
  - [ ] `mokly-configuration-module-resolution.md`: the settings apply to the
        esbuild parts, and a Vite part keeps only `packageRoots` and
        `sourcePackages`.
  - [ ] `mokly-build-warnings.md`: the scope of `vite-replaced-setting` and of
        `storybook-mock-without-vite` for each part (C43).
- [ ] Vite adapter:
  - [ ] `mokly-vite-adapter.md`: "Boundary" with the compiler of each part;
        "The `vite` Field" as a part field, in place of one field for every
        part; "Loading Vite" with one Vite package for every Vite part of a
        side (C6), and a failure to load it that fails only the renders and
        routes of the Vite generation (C35, C43); "Recipes And Reuse" for the
        Vite generation of a side; and
        "Replaced Settings" with the `postcss` of each Vite part and the
        `moduleResolution` warnings only when no part is an esbuild part
        (C43). Split the page.
    - [ ] Waits for Decision 10: "Evaluation And One React Runtime".
  - [ ] `mokly-vite-adapter-setups.md`: the setup of each Vite part, as its
        optional file changes it, and no setup for an esbuild part (C17).
    - [ ] Waits for Decision 10: the React sentence at `:34-38`.
    - [ ] Waits for Decision 11: the parts of one setup source that differ in
          compiler or in optional file.
  - [ ] `mokly-vite-adapter-folder-graphs.md`: the graphs of the Vite parts.
        In "The Graph Of Each File", an import compiles with the compiler of
        its importer, and a stylesheet that no graph imports takes the
        compiler of its owner part (C34, C38).
    - [ ] Waits for Decision 10: the React bullet at `:53-57` and its
          decision at `:102-108`.
  - [ ] `mokly-vite-adapter-storybook.md`, "The Optional File": the optional
        file of each Vite part (C19).
    - [ ] Waits for Decision 11: a Storybook folder that parts with different
          compilers or optional files share.
  - [ ] `mokly-vite-adapter-storybook-mocks.md`: the mocks reach the stories
        of Vite parts, and the warning names the preview of each folder whose
        stories compile with esbuild (C43).
  - [ ] `mokly-vite-adapter-styles.md`: the transforms of the stylesheets of
        Vite owner parts (C38), "Catalogues Without JavaScript" for each Vite
        part, and in "Folder Graphs" the esbuild copy of a shared renderer
        first (C39).
  - [ ] `mokly-vite-adapter-inputs.md`: the inputs of the Vite generation, the
        rebuilds of each generation in Serve (C41), and the base side with its
        own parts and compilers (C42).
  - [ ] `mokly-vite-adapter-graph-values.md`: a registered value matches its
        entry only in the generation of its compiler (C40).
    - [ ] Waits for Decision 12: the story component of the other compiler.
- [ ] Sidecar, rendering, and stylesheets:
  - [ ] `mokly-sidecar.md`: the `bundle` row with one request for each
        compiler, each with the parts of its compiler and, for the Vite
        request, the optional file of each Vite part (C35). A failed request
        fails only the renders and routes that need its generation, under the
        rule of `mokly-sidecar-pool.md` (C35). In "Bundling",
        replace the decision at `:138-141`, one request for every part, with
        one request for each compiler and the reason of answer B of
        Decision 7.
    - [ ] Waits for Decision 10: the React sentence at `:130-131`.
  - [ ] `mokly-sidecar-recipes.md`: the recipe and the reuse rules of each
        generation, and the bundle cache for the esbuild generation only.
  - [ ] `mokly-sidecar-plans.md`: the edit plans of the esbuild generation,
        and the resolution settings of a request with the parts of its
        compiler.
  - [ ] `mokly-rendering.md`: one generation for each compiler, each with the
        renderers of its parts, and each render in the generation of its
        part's compiler (C36).
    - [ ] Waits for Decision 10: the React sentence of "Rendering Boundary".
  - [ ] `mokly-renderer-stylesheets.md`: the renderer stylesheet of each part
        of the React content, from its own generation and graph (C39).
  - [ ] `mokly-imported-styles-graph-routes.md`: the esbuild copy of a
        renderer stylesheet at the route of the renderer module, and each Vite
        copy at the route of its setup (C39).
    - [ ] Waits for Decision 11: under answer A, D, or E, the routes of the
          later copies of a preview stylesheet, and under answer E the route
          form of the later sheet of every module.
  - [ ] `mokly-imported-styles.md`: the delivery roots with the compiler of
        their owner part (C38).
  - [ ] `mokly-imported-styles-modules.md`: the class maps of each generation,
        and Mokly's scoped names for esbuild owner parts only (C38).
  - [ ] `mokly-configuration-imported-styles.md`: the compiler of the owner
        part chooses its PostCSS module or its setup (C38).
  - [ ] `mokly-components.md`, "Registry": the clause of C40 after the
        unexported component message.
  - [ ] `mokly-entry-modules.md`, "Diagnostics": the clause of C40 after the
        `unknown-link-definition` text. In "Export Collection", the scope of
        `duplicate-export`, one generation, and the entry in each generation
        of a definition that entry modules of both compilers export (C36).
  - [ ] Waits for Decision 12: `mokly-story-component-uses.md`, a use of a
        story component of the other compiler.
  - [ ] Waits for Decision 11: `mokly-storybook.md`, "Storybook Folders", the
        parts of one folder with different compilers or optional files.
  - [ ] Read `mokly-sidecar-modules.md`, `mokly-vite-adapter-graph-splits.md`,
        `mokly-imported-styles-errors.md`, `mokly-imported-assets.md`,
        `mokly-storybook-main.md`, `mokly-comparison-packages.md`,
        `mokly-source-protection.md`, `mokly-package.md`,
        `mokly-sidecar-pool.md`, `mokly-git.md`, and `mokly-timings.md`.
        Change each sentence that assumes one compiler for the side.
- [ ] Watch and base:
  - [ ] `mokly-watch.md`: the whole-bundle key with the id of each
        generation, and an edit that reaches each generation whose module
        graph or inputs hold the file (C37, C41).
  - [ ] `mokly-base-preparation.md`: the early lease and the sidecar by the
        compiler of each part, and one dependency installation for both
        compilers (C42).
- [ ] Architecture: `docs/architecture/rust-core.md:31-37`, and
      `docs/architecture/package-boundary.md:19` and `:44-45`, where a
      boundary names one compiler for the side.
- [ ] Rewrite each decision in force that answer B of Decision 7 replaces:
  - [ ] One `bundle` request carries every part, `mokly-sidecar.md:138-141`.
  - [ ] The `vite` field serves every part, `mokly-vite-adapter.md:26-29`.
  - [ ] `moduleResolution` is catalogue-wide because the esbuild path compiles
        a side with one set of options, `mokly-configuration-parts.md:145-149`.
        Give the reason of C7.
  - [ ] Waits for Decision 10: one React serves every graph of a side,
        `mokly-vite-adapter-folder-graphs.md:102-108`.
- [ ] Under answer A of Decision 9, reword each ordinary use of "part" that
      reads as the term:
  - [ ] The two parts of a Storybook id, `mokly-storybook-links.md:54-62`.
  - [ ] "the unavailable part" and "the missing part", `mokly-sidecar.md:17`
        and `:216`.
  - [ ] The "sidecar part" of a document, `mokly-render-store.md:49-54`.
  - [ ] "the part before the first segment", `mokly-root-discovery.md:170`.
  - [ ] Each other use that a search of `docs/protocol` and
        `docs/architecture` for "part" and "parts" finds. Keep the Canvas
        viewer parts of the design library pages, the CSS `::part()`
        selector, and phrases such as "part of the key", which do not read as
        the term.
- [ ] Add the status lines that link Milestones 16 to 21.

## Milestone 16: The compiler field of each part

Depends on: 4, and 15 except its TODOs that wait for a decision

Action: non-ui implementor. The external docs implementor updates the field
tables of `docs/guides/authoring/config.md`.

Files: `packages/mokly/config.schema.json`,
`crates/mokly-catalogue/src/{config_types,config,config_inputs,config_validation}.rs`
and the parts module of Milestone 3, the generated configuration type,
`tests/helpers/guides_reference.ts`, `docs/guides/authoring/config.md`, and
`crates/mkc-mokly-contract/fixtures`.

`vite` becomes a field of each part (C33), and `vite.config` resolves from the
part's base folder (C6). A side still compiles with one compiler until
Milestone 19, under the temporary states of C32.

- [ ] Schema: move `vite` into the part, and keep it at the top level of the
      flat shape. A parts configuration with a top-level `vite` fails with the
      error of C3, which names `vite` after `storybook`. Keep `configObjects`
      in `tests/helpers/guides_reference.ts` able to find the field.
- [ ] Types and resolution: give each resolved part its compiler and its
      optional file. Resolve `vite.config` from the part's base folder, with
      the traversal and file checks, and name `vite.config` or
      `parts[{p}].vite.config` in messages.
- [ ] Add the temporary states of C32: `ResolvedConfig::vite()` returns
      whether any part is a Vite part, and the side uses the optional file of
      the first Vite part.
- [ ] Waits for Decision 11: under answer C, D, or F, the check of the parts
      that share a setup source, as the answer gives it, with its test. Under
      answer F, the check runs after discovery.
- [ ] Update the field tables of `docs/guides/authoring/config.md`: `vite`
      moves from the table of the catalogue-wide fields to the part table.
- [ ] Tests, in `crates/mokly-catalogue`:
  - [ ] A parts configuration with a top-level `vite` fails with the message
        of C3 for `vite`. Break: it loads.
  - [ ] A part with `dir` resolves its `vite.config` from that folder. Break:
        it resolves from the configuration directory.
  - [ ] A flat configuration keeps `vite` at its top level, and resolves
        `vite.config` from the configuration directory. Break: the flat shape
        rejects `vite`, or its base moves.
  - [ ] In a parts configuration, a part that sets `vite` is a Vite part, and
        a part without it is an esbuild part. Break: both parts get one
        compiler.
- [ ] Run `cargo xtask mokly-fixtures`. Commit its output when it changes.
- [ ] Update the README of `crates/mokly-catalogue`.
- [ ] Remove or narrow each status line that links this milestone.

## Milestone 17: The optional file of each Vite part

Depends on: 10 and 16, except their TODOs that wait for a decision

Action: non-ui implementor.

Files: `crates/mokly-sidecar/src/bundle_params.rs` and its generated types,
`crates/mokly-render/src/bundle_inputs.rs`,
`crates/mokly-catalogue/src/{config_inputs,config_types}.rs`,
`packages/mokly/src/sidecar/{vite-setup,vite-project-config,vite-context,vite-inputs}.ts`,
and the Node tests that pass `viteInputs.config`.

The setup of each Vite part uses the part's own optional file (C19, C33).

- [ ] Give each part of the request its optional file. Delete
      `viteInputs.config` and `ResolvedModules.vite_config`, with the
      temporary state of C32 for the optional file. Run
      `cargo xtask generate-types`.
- [ ] Call the optional file of the parts of each setup once for that setup
      (`vite-setup.ts:66`, `vite-project-config.ts:96-130`). Make each
      optional file and its imports inputs of the setups that use it.
  - [ ] Waits for Decision 11: under answer A, or E built on A, the parts of
        one setup source that name different optional files get one setup for
        each file.
- [ ] Move each Node test that passes `viteInputs.config`, with every
      assertion.
- [ ] Test, in `tests/sidecar_vite_storybook_optional.test.ts`: two Vite parts
      without a Storybook folder, with different base folders and different
      optional files, each add their own `define` value. The screen of each
      part renders its own value. Break: one optional file serves both setups.
- [ ] Update the READMEs of `packages/mokly/src/sidecar` and
      `crates/mokly-render`.
- [ ] Remove or narrow each status line that links this milestone.

## Milestone 18: Generations of a side by compiler

Depends on: 9, 10, and 16, except their TODOs that wait for a decision

Action: non-ui implementor.

Files: `crates/mokly-catalogue/src/{render_sources,preparation,prepare_definitions}.rs`,
`crates/mokly-graph/src/{graph,session,session_render_reuse,render_calculation}.rs`,
`crates/mokly-cli/src/serve_watch_plan.rs`, `crates/mokly-render/src/graph.rs`
and its render paths, and
`crates/mokly-compare/src/{base_freshness,ignored_modules}.rs`.

The core keeps one generation for each compiler, and it routes each render
(C36, C37). Each side still sends one request until Milestone 19, so a side
holds one generation in this milestone, and the product behaves as before.

- [ ] Replace `JavaScriptCatalogue.generation` with one generation for each
      compiler. Move each consumer that the replaced ways list.
- [ ] Keep the definitions of each generation apart, and list the entries,
      the story registrations, and the diagnostics of both generations in one
      catalogue. Keep `duplicate-export` inside one generation (C36).
- [ ] Send `bindings` and `cssModules` to each generation with its own handles
      and class maps. Send each render to the generation of the compiler of
      its part.
- [ ] Build the keys of each generation by the rules of its path, and merge
      them. Put the id of each generation in the whole-bundle key (C37).
- [ ] Tests, at the lowest level that fails without the change, with two
      generations that the test builds:
  - [ ] A render of a handle goes to the generation of its part's compiler.
        Break: it goes to the other generation.
  - [ ] The render keys of two generations merge, and an edit of a module of
        one generation moves only the keys of the entries of that
        generation. Break: a key of one generation is lost, or it moves.
  - [ ] A definition that an entry module of each generation exports gives
        one entry in each generation, with the path of its own exporting
        module, and no `duplicate-export`. When both copies declare one
        `path`, the build fails with `duplicate-path`. Break: one copy hides
        the other, or the two copies fail with `duplicate-export`.
- [ ] Update the READMEs of `crates/mokly-catalogue`, `crates/mokly-graph`,
      and `crates/mokly-render`.
- [ ] Remove or narrow each status line that links this milestone.

## Milestone 19: One request for each compiler

Depends on: 11, 17, and 18, except their TODOs that wait for a decision, and the answer to Decision 10

Action: non-ui implementor.

Files: `crates/mokly-render/src/{bundle_inputs,bundle,graph,stylesheets,declarations,bundle_style_roots,vite_folder_graphs}.rs`,
`crates/mokly-graph/src/{graph,policy,styles,stylesheet_routes}.rs`,
`crates/mokly-css/src/types.rs`, `crates/mokly-sidecar/src/bundle_params.rs`,
`packages/mokly/src/sidecar/{session,compiled,bundle-entry,plugins,vite-contexts}.ts`,
and `crates/mkc-mokly-contract/fixtures`.

Each side sends one `bundle` request for each compiler that its parts use, and
each stylesheet takes the compiler of its owner part (C34, C35, C38, C39).

- [ ] Build one request for each compiler, with the parts of that compiler
      and their files, in `crates/mokly-render/src/bundle_inputs.rs:63-105`.
      Send no request for a compiler that no part uses. Delete the temporary
      state of C32 for the compile.
- [ ] A failed request fails only the renders and the routes that need its
      generation, with its typed code and its presentation (C35).
  - [ ] Test: an esbuild part and a Vite part, where the Vite setup fails to
        load. The screens of the esbuild part render, and the routes of the
        Vite part fail with `bundle-failed`. Break: the routes of the esbuild
        part fail too.
- [ ] React, under the answer of Decision 10:
  - [ ] Under answer A, the request of the second compiler takes the React
        files of the first part's compiler as an input of its identity.
  - [ ] Under answer B, each request keeps the React rule of its path, and
        one worker can hold a generation of each compiler.
  - [ ] Under answer C, the Vite request takes the React files of the esbuild
        lookup when the side has an esbuild part.
  - [ ] Under answer D, the esbuild request takes the React files that the
        setup of the first Vite part selects.
  - [ ] Under answer E, each request keeps the React rule of its path, and
        `bundle` fails with `bundle-failed` when the two lookups select
        different files.
  - [ ] Test, in `tests/sidecar_vite_react_alias.test.ts`: an esbuild part,
        and a Vite part whose setup aliases `react` to a second installed
        copy. Each render uses the React that the answer gives, or, under
        answer E, the bundle fails. Break: a render uses the React of another
        rule.
- [ ] Give each stylesheet delivery root the compiler of its owner part
      (C38). Move the stylesheet choice of the side in
      `crates/mokly-render/src/stylesheets.rs:59-128`, the `vite` flag of
      `bundle_style_roots.rs:11-20`, `register_modules` in
      `crates/mokly-graph/src/styles.rs:20-31`, and `declarations.rs:69`.
- [ ] Deliver the esbuild copy of a shared renderer at the route of the
      renderer module, and each Vite copy at the route of its setup (C39).
- [ ] Move the other readers of `ResolvedConfig::vite()` in
      `crates/mokly-render/src/graph.rs` and
      `crates/mokly-graph/src/{graph,policy}.rs` to the compiler of each
      generation or part.
- [ ] Waits for Decision 11: under answer A, D, or E, the preview of a folder
      in each generation or compile, with the routes of its later copies.
      Under answer E, the identity of module and compile for every module
      root.
- [ ] Waits for Decision 12: under answer C, D, or E, add the milestones that
      the answer needs after this one. Answer E changes a screen, so its first
      new milestone is a mockup milestone.
- [ ] Tests, at the lowest level that fails without the change:
  - [ ] A side with esbuild parts only sends one esbuild request, and a side
        with Vite parts only sends one Vite request. Break: a side sends a
        request without files.
  - [ ] In one catalogue, a configured stylesheet whose owner part is an
        esbuild part transforms with its PostCSS module, and one whose owner
        part is a Vite part transforms with its setup, in
        `crates/mokly-render/tests/integration/postcss_contract_tests.rs`.
        Break: one compiler transforms both.
  - [ ] A renderer that an esbuild part and a Vite part share delivers its
        esbuild copy at the route of the renderer module and its Vite copy at
        the route of the setup. Break: both copies take one route.
- [ ] Run `cargo xtask mokly-fixtures`. Commit its output when it changes.
- [ ] Update the READMEs of `crates/mokly-render`, `crates/mokly-graph`, and
      `packages/mokly/src/sidecar`.
- [ ] Remove or narrow each status line that links this milestone.

## Milestone 20: Messages, diagnostics, and the base side of each compiler

Depends on: 19, except its TODOs that wait for a decision

Action: non-ui implementor. Runs in parallel with Milestone 21.

Files: `crates/mokly-catalogue/src/{config_warnings,config_postcss,config_types}.rs`,
`crates/mokly-cli/src/{changes_base,changes_base_sources}.rs`,
`crates/mokly-render/src/graph.rs`, the presentation of `render-failed` and of
the definition diagnostics in `crates/mokly-render` and
`crates/mokly-catalogue`,
`packages/mokly/src/sidecar/{render-session,describe}.ts`,
`packages/mokly/src/authoring/components.ts`, and their generated types.

The errors across compilers get the clause of C40. The warnings, the `postcss`
check, and the base side follow the compiler of each part (C42, C43).
`ResolvedConfig::vite()` goes.

- [ ] Give the defining module of the unexported component error and of
      `unknown-link-definition` as data. In the core, add the clause of C40
      when that module is an entry module of a part of the other compiler.
- [ ] `vite-replaced-setting` for the `postcss` of each Vite part, the
      `moduleResolution` warnings only when no part is an esbuild part, and
      `storybook-mock-without-vite` for each folder whose stories compile with
      esbuild (`config_warnings.rs:40-75`).
- [ ] The lexical-only check of `postcss` for each Vite part, and the full
      check for each esbuild part (`config_postcss.rs:44`).
- [ ] The base side (C42): the early lease by the compiler of each part
      (`changes_base_sources.rs:175-180`), the base env files when any base
      part is a Vite part (`changes_base.rs:167`), and the base warning at
      `crates/mokly-render/src/graph.rs:58`.
- [ ] Delete `ResolvedConfig::vite()` and the temporary state of C32 that it
      gives.
- [ ] Tests, at the lowest level that fails without the change:
  - [ ] In `crates/mokly-catalogue`: a configuration with an esbuild part and
        a Vite part, each with `postcss`, warns for the `postcss` of the Vite
        part only, and gives no `moduleResolution` warning. Break: it warns
        for both parts, or for `moduleResolution`.
  - [ ] An error whose defining module is an entry module of a part of the
        other compiler ends with the clause of C40. An error whose defining
        module is not an entry module has no clause. Break: the clause is
        missing, or it appears for a helper module.
  - [ ] In `crates/mokly-cli/src/_tests_/changes_base_sources_tests.rs`: a
        base side whose only Vite part has a local stylesheet takes the early
        lease. Break: the lease reads the compiler of the side.
- [ ] Update the READMEs of `crates/mokly-catalogue` and `crates/mokly-cli`.
- [ ] Remove or narrow each status line that links this milestone.

## Milestone 21: Serve edits of each generation

Depends on: 19, except its TODOs that wait for a decision

Action: non-ui implementor. Runs in parallel with Milestone 20.

Files: `crates/mokly-cli/src/{serve_watch_plan,serve_changes_native}.rs` and
the watch code that classifies an edit,
`crates/mokly-graph/src/session_render_reuse.rs`, and
`crates/mokly-render/src/graph.rs`.

An edit reaches only the generations that hold the changed file (C41).

- [ ] Classify each changed path by the module graph and the inputs of each
      generation. Rebuild only the generations that hold it, and the
      generation of each part whose file list changes. Delete the temporary
      state of C32 for edits.
- [ ] Keep the `serveEdit` requests and the edit plans of the esbuild
      generation.
- [ ] When a Vite setup input replaces the sidecar process, restore the
      esbuild generation from its recipe without a compile.
- [ ] Tests, at the lowest level that fails without the change:
  - [ ] An edit to a module that only the Vite generation compiles leaves the
        esbuild generation in place. Break: the esbuild generation compiles
        again.
  - [ ] An edit to a module that both generations compile rebuilds both.
        Break: one generation keeps the old module.
- [ ] Update the READMEs of `crates/mokly-cli` and `crates/mokly-graph`.
- [ ] Remove or narrow each status line that links this milestone.

## Milestone 22: Tests of two compilers in one catalogue

Depends on: 20 and 21

Action: non-ui implementor.

Files: a new Node test file, `tests/part_compilers.test.ts`, with its fixture
under `tests/fixtures`, a Serve test next to
`tests/sidecar_vite_folder_graph_serve.test.ts`, and
`crates/mokly-cli/tests/changes_build_tests.rs`.

These tests cover Milestones 16 to 21 across the core and the sidecar, with
one fixture that holds an esbuild part and a Vite part.

- [ ] Each part renders with its own compiler. The screen of the esbuild part
      uses a `moduleResolution` alias that the Vite setup lacks, and the
      screen of the Vite part uses an alias that only its Vite config has. An
      HTML screen of the esbuild part embeds a component of the Vite part,
      which renders in the Vite generation with its own part's renderer.
      Break: both parts compile with one compiler.
- [ ] A screen of the esbuild part renders the `Component` wrapper of a
      registered component of the Vite part. The build fails with
      `render-failed`, the unexported component message, and the clause of
      C40. A link from the esbuild part to a screen of the Vite part fails
      with `unknown-link-definition` and the clause. Break: the render passes,
      or a message has no clause.
- [ ] In Serve, an edit to a module of the esbuild part sends a `serveEdit`
      request with its edit plan to the esbuild generation, and the Vite
      generation stays in place. Break: the edit compiles the esbuild
      generation in full, or it rebuilds the Vite generation.
- [ ] The base side: a base configuration whose part compiles with esbuild,
      and a working configuration that moves that part to the Vite adapter.
      Each side renders the part with its own compiler, and Changes pairs the
      entries by path. Break: the base side uses the working compiler.

## Milestone 13: Guides, package README, and follow-up items

Depends on: 4, 16, and 22, and the answers to Decisions 3, 5, 10, 11, and 12

Action: external docs implementor for the guides and the READMEs, and docs
implementor for the follow-up items. It waits for Milestones 4 and 16, because
Milestones 3, 4, and 16 edit the field tables of
`docs/guides/authoring/config.md`. It waits for Milestone 22, because the
guides describe the released product, so they describe the compiler of each
part only when it works.

The guides and the package README describe the parts shape and the compiler of
each part. The guides carry no status line.

- [ ] `docs/guides/authoring/config.md`: a section on parts, the paths of each
      part, and the error of C3.
  - [ ] The checks of answer E of Decision 1: an empty `parts` and a part
        `dir` that is not an existing directory fail.
  - [ ] `vite` as a part field, at `:126-127`, with `vite.config` relative to
        the part's base folder (C6, C33).
- [ ] `docs/guides/authoring/storybook.md` (`:13-15`, `:72-115`, `:142-155`,
      `:178-199`): the folder on the part, `url`, a monorepo with one part for
      each Storybook, and no first-root rule.
  - [ ] The default folder of answer A of Decision 2: `.storybook` in the
        part's base folder, when it exists.
  - [ ] Waits for Decision 3: the renderer stylesheet of story pages
        (`:142-155`).
  - [ ] Waits for Decision 11: parts that share a Storybook folder with
        different compilers or optional files.
- [ ] `docs/guides/authoring/styles.md`: the rules of each part, the declared
      paths from the part's base folder, the PostCSS module of each part, and
      the compiler of the owner part of each stylesheet (C38).
  - [ ] Waits for Decision 3: the renderer CSS of story pages.
- [ ] `docs/guides/authoring/vite.md` (`:39-54`, `:60-69`, `:94-107`): the
      setup of each part, the app setup, React from the first part, and the
      optional file.
  - [ ] The `vite` field of each part, a catalogue with esbuild parts and Vite
        parts, and the optional file of each Vite part (C33, C34).
  - [ ] The limit across compilers, with the clause of C40 and how to move a
        use or a part.
  - [ ] Waits for Decision 5: the fields of the optional file's call, or the
        part field of answer F.
  - [ ] Waits for Decision 10: the React runtime of each compiler.
  - [ ] Waits for Decision 12: under answer A or E, state the limit: a use of
        a story component of the other compiler records no instance. Give its
        workaround: one compiler for the parts whose components another part
        renders.
- [ ] `docs/guides/start/configure.md`: paths relative to the part's base
      folder.
- [ ] `docs/guides/authoring/config.md:113` and
      `docs/guides/authoring/styles.md:145` still say `config-relative` for
      `postcss`. Say that the path is relative to the part's base folder.
- [ ] `docs/guides/start/upgrade.md`, "Update your configuration": a step that
      moves `roots[].storybook` to the part's `storybook`.
- [ ] Read `docs/guides/authoring/{components,screens,viewports-and-color-schemes,pages}.md`,
      `docs/guides/start/your-first-screen.md`, and
      `docs/guides/catalogue/changes.md`. Change each sentence that assumes
      one part.
- [ ] `packages/mokly/README.md`: the Storybook folders (`:31-35`,
      `:126-132`), the paths (`:52-56`), the renderer and the PostCSS module
      (`:123-124`), and the Vite adapter of each part (C33).
- [ ] Read `README.md` and `examples/basic/README.md`. Change each sentence
      that the change makes wrong.
  - [ ] Under answer A of Decision 9, rename the "Part" column of
        `examples/basic/README.md:11` to a word that does not read as the
        term, such as "Area".
- [ ] Under answer A of Decision 9, reword each ordinary use of "part" that
      reads as the term in the guides that this milestone edits. Keep the
      canvas parts of `docs/guides/start/upgrade.md:139` and the parts of
      Inspect in `docs/guides/catalogue/details.md:20`, which name pieces of
      the viewer.
- [ ] Search `plans/follow-ups` for the catalogue-wide `vite` field, for one
      React runtime of a side, and for the decision that one `bundle` request
      carries every part. Update each item that names one of them, with answer
      B of Decision 7 of 2026-12-04.
- [ ] Update each follow-up item under `plans/follow-ups` that names a
      replaced decision or an edited section, with option E of 2026-12-03:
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
- [ ] Run the fresh check of rewritten items that the `plans` skill gives.
      Save its report under `.context/config-parts/`.

## Milestone 14: Verification, commit, review, and pull request

Depends on: every other milestone, Milestones 15 to 22 included

Action: orchestrator.

- [ ] Run the targeted tests and the complete gate named in `AGENTS.md`,
      including `cargo xtask mokly-fixtures --check`.
- [ ] Run the mockup check of `AGENTS.md` for
      `examples/basic/mokly.config.json`, and build the root
      `mokly.config.json`. Both keep the flat shape and the esbuild compiler.
- [ ] Confirm that no status line links this plan, that no temporary state
      of C32 remains, and that `ResolvedConfig::vite()`,
      `viteInputs.config`, and `JavaScriptCatalogue.generation` are gone.
- [ ] Commit with Conventional Commits and push the branch.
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
