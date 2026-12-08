# Standalone CSS misses a new Storybook folder

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-08, from the follow-up item update of Milestone 11 of `plans/config-parts.md` on the branch `calummoore/mokly-config-parts-jx9q`. The Milestone 11 implementor saw the rule, and a Serve run of 2026-12-08 confirmed the problem.
- **Location:** `packages/mokly/src/sidecar/vite-compiler.ts:147-150`, where the `stylesheet` method keeps the folder probes only for two or more candidates, and `:176-182`, where it checks and returns them. `crates/mokly-render/src/vite_stylesheets.rs:80-86`, where `record_inputs` adds the returned probes to the stamp of the stylesheet record. `crates/mokly-render/src/input_stamp.rs:169-170`, where the stamp checks the probes. `crates/mokly-render/src/stylesheet_cache.rs:99`, where `CachedStylesheets::lookup` reuses a record whose stamp matches. `crates/mokly-sidecar/src/results.rs:165`, the `storybook_setups` field of the `ViteCss` result. `crates/mokly-sidecar/README.md:728-731` and `packages/mokly/src/sidecar/README.md:1186-1188`, which describe the rule of two or more candidates. `tests/storybook_stylesheet_setups.test.ts:184-221`, the Serve test with three candidates, which asserts `navy` at line 219. `docs/protocol/mokly-vite-adapter-inputs.md:22-24`, the rule that each candidate Storybook folder is an input. The line numbers are those of the working tree of the branch `calummoore/mokly-config-parts-jx9q` on 2026-12-08.
- **Reason:** The rule came with the Storybook support of #664 on 2026-12-03, before the configuration parts branch, and that branch only kept it while it moved the owner of each stylesheet setup.

- **Source:** Implementation. The Milestone 11 implementor found the rule.
- **Category:** Product bug.
- **Terms:**
  - **Part:** one product of a catalogue, with its own base folder, roots,
    stylesheet rules, and Storybook folder. A flat configuration is one
    part. The user chose parts on 2026-12-03, option E, "parts as the unit
    of setup".
  - **Candidate Storybook folder:** the Storybook folder of a part: the
    folder that its `storybook` field names, or else `.storybook` in its
    base folder. The core gives each part its folder, at
    `crates/mokly-render/src/bundle_inputs.rs:76`. `partStorybookFolders`, at
    `packages/mokly/src/sidecar/vite-setups.ts:49-57`, lists the folder of
    each part once, and `probeStorybookSetups`, at
    `packages/mokly/src/sidecar/vite-project-config.ts:24-33`, probes each of
    them, present or absent. Parts that name the same folder share one
    candidate. So one part always gives exactly one candidate.
  - **Standalone stylesheet:** a configured or declared stylesheet that no
    module imports.
  - **Folder probe:** the record of one candidate folder and the directory
    that it selects, or its absence. A compile or a stylesheet result that
    holds the probe stays valid only while the folder stays the same.
  - **Stylesheet record:** the cached result of one stylesheet root, with
    the stamp of its inputs. Serve reuses the record while its stamp
    matches the files.
- **Background:**
  - Under the Vite adapter, the setup of a part is the merged setup of its
    Storybook folder when that folder exists, or else the app setup of its
    base folder. The sidecar's `stylesheetSetup`, at
    `packages/mokly/src/sidecar/vite-setups.ts:107-113`, takes the setup of
    the owner part of a standalone stylesheet. So the setup of a
    standalone stylesheet changes when its part's default `.storybook`
    folder appears or goes.
  - `docs/protocol/mokly-vite-adapter-inputs.md:22-24` makes each candidate
    Storybook folder an input of a Vite compile, also the default
    `.storybook` when it is absent. A change of an input makes Serve compile
    again.
  - The `stylesheet` method of the sidecar returns the probes as
    `storybookSetups` only when the request names no graph and
    `Object.keys(probes).length > 1`, at `vite-compiler.ts:147-150`.
    `record_inputs` puts the returned probes in the stamp of the stylesheet
    record, and only then does the record stop matching when the folder
    changes.
  - The bundle path keeps the probes for any number of candidates, at
    `vite-compiler.ts:105` and in `viteRecipe`, so the JavaScript of the
    side sees the new folder.
  - The Serve test at `tests/storybook_stylesheet_setups.test.ts:184-221`
    has three parts, so three candidates. It renames
    `.context/new-storybook` to the `.storybook` folder of the third part,
    `loose`, and asserts `color: navy` at line 219. It passes. Its files come
    from the helpers of `tests/fixtures/storybook_stylesheet_setups.ts`:
    `folderStylesheets` writes the folders of the first two parts,
    `postcss(color)` writes a `postcss.config.cjs` that sets the color, and
    `postcssMain(color)` writes a Storybook `main.ts` whose `viteFinal` sets
    the color.
- **Problem:**
  - With one candidate, the record of a standalone stylesheet holds no
    probe, so Serve keeps the old transform when the folder appears.
  - A Serve run of 2026-12-08 showed it. The configuration had one part with
    the root `loose`, `compiler` `vite`, and the configured stylesheet
    `loose/site.css`. A root `postcss.config.cjs` wrote `color: olive`, and
    the `main.ts` of a folder that a rename made `.storybook` wrote
    `color: navy` through `viteFinal`. Before the rename, the stylesheet was
    olive. Ten seconds after the rename, the running Serve still delivered
    `color: olive`, and the screen got no new revision. A new Serve on the
    same files delivered `color: navy`. The three-part test above passed in
    the same build.
  - Nobody checked the removal of the folder, or a stylesheet that a module
    of a single setup imports. The same rule covers both, because such a
    request names no graph either.
- **Screenshot:** None, because the Serve run read the CSS over HTTP and
  took no picture.
- **Impact if no action:** A user who adds a Storybook folder to a one-part
  catalogue while Serve runs sees the old CSS of each configured stylesheet
  until Serve restarts. The JavaScript of the same screens uses the new
  setup.
- **Root question:** How does the record of a standalone stylesheet follow
  each candidate Storybook folder, also when there is only one?
- **Options:**
  - **A.** Return the probes whenever the request names no graph, for any
    number of candidates. Change the test at `vite-compiler.ts:148` to
    `Object.keys(probes).length > 0`, or drop the length test. Update the
    two README sentences. Add a Serve test to
    `tests/storybook_stylesheet_setups.test.ts` with one part and a default
    folder that appears, modelled on the three-part test. Break: the new
    test fails when the `> 1` length test comes back, so it guards the
    change. Cost: one directory check for each record check of a standalone
    stylesheet. Effort: Small.
  - **B.** Keep the sidecar rule, and let the core add the probes of the
    bundle recipe, from the `storybook_setups` of the bundle stamp, to the
    stamp of each Vite stylesheet record. A catalogue without JavaScript,
    such as the HTML-only catalogue of the Serve run above, may run no
    bundle, so B can miss it. Effort: Medium.
  - **C.** Make Serve restart the side when a candidate Storybook folder
    appears or goes. It drops every cached record of the side, also those
    that the change does not touch. Effort: Medium.
- **Left out:** Fail or warn when the default folder appears during Serve.
  The protocol makes the folder an input, so a warning fails the goal.
- **Wider fix:** A. With it, every result whose setup depends on a folder
  probe carries that probe, as the bundle result already does.
- **Previous examples:** Commit `e7631becf` of #664 added the rule.
  Commit `2d23325a1` of 2026-12-08 kept it when the request got its `owner`
  field.
  [vite-stylesheet-keys-copy-lookups.md](./vite-stylesheet-keys-copy-lookups.md),
  added on 2026-11-25, is an earlier case of the class: a Vite stylesheet
  record lacks an input.
- **Related:**
  - [vite-standalone-stylesheet-evidence-by-setup.md](./vite-standalone-stylesheet-evidence-by-setup.md):
    the same `stylesheet` method and the same `ViteCssResult` type. Its
    option E adds fields to that result. Neither item waits for the other.
  - [vite-stylesheet-keys-copy-lookups.md](./vite-stylesheet-keys-copy-lookups.md):
    the same class. There, the directories that the package lookup of a
    stylesheet transform probes are not inputs of its record. Neither item
    waits for the other.
  - [vite-tailwind-scan-scopes.md](./vite-tailwind-scan-scopes.md): the same
    class. There, a file that joins a Tailwind scan scope is not an input of
    the stylesheet record. Both records fail at the same stamp check, in
    `CachedStylesheets::lookup` at
    `crates/mokly-render/src/stylesheet_cache.rs:99`. Neither item waits for
    the other.
- **Recommendation:** A. It is the smallest change, and it makes the record
  follow the rule that the protocol already states.
- **Action:** fix after merge, apply A, because the protocol already
  requires the behaviour and A changes no type.
- **Done when:** The record of a standalone stylesheet follows the candidate
  folder also with one candidate, and the status line at
  `docs/protocol/mokly-vite-adapter-inputs.md:3` no longer names this item.
  Remove the sentences of the status line that describe this gap, and keep
  the sentences about the Next.js env files.
