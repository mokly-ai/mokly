# A `stories` function in `main.*` fails discovery

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-25, from the Milestone 20 documentation pass of the
  branch `calummoore/storybook-track-e-storybook-folders-87sk`.
- **Location:** `packages/mokly/src/sidecar/storybook-main-worker.ts`, which
  reads the `stories` field of `main.*`. `docs/protocol/mokly-root-discovery.md`,
  whose status line names this gap, and whose section "Roots From `main.*`"
  states the final `stories` list. `docs/protocol/mokly-storybook-main.md`,
  whose status line names the same gap, and whose decision in the section
  "Reads Before Discovery" says that Mokly reads every form of `stories`.
- **Reason:** Storybook projects seldom write `stories` as a function, and
  the fix needs a preset load before discovery, which no Mokly code has yet.

- **Source:** Implementation.
- **Category:** Product bug.
- **Terms:**
  - **Root without `dir`:** a configuration root without a directory, in a
    part that sets `storybook`. A part is one product of the configuration,
    and since 2026-12-03 the `storybook` field sits on the part, not on each
    root. Mokly runs the `main.*` of the part's Storybook folder before
    discovery and turns each `stories` entry into a root.
  - **Presets:** Storybook's chain of configuration modules, from the
    framework, the addons, and `main.*`. Storybook applies them in order to
    compute fields such as `stories`.
- **Background:**
  - A user decision of the Storybook work chose to run `main.*` with Storybook's
    loader, so that Mokly reads every form of `stories`. The user answered it
    on 2026-11-20.
  - A design call of the same work, made on 2026-11-06, says that Mokly
    loads `main.*` and Storybook's presets with Storybook's loaders. The
    section "The Main File" of `docs/protocol/mokly-storybook-main.md` states
    that rule.
  - Storybook 10.6.2 accepts `stories` as an array, or as a function that
    receives the entries of earlier presets and returns the final list.
  - Mokly reads the `stories` field of the loaded module directly. A
    function value fails discovery with `config-invalid` and "expected a
    stories array".
  - The section "Roots From `main.*`" of
    `docs/protocol/mokly-root-discovery.md` states the end state. A root
    without `dir` takes its directories from the final `stories` list that
    Storybook computes from `main.*` and its presets.
  - The decision in the section "Reads Before Discovery" of
    `docs/protocol/mokly-storybook-main.md` says that Mokly reads every form
    of `stories`.
  - So both pages and the code disagree. A status line below the title of
    each page names the two missing behaviours, a `stories` function and the
    entries that presets add, and links this item.
- **Problem:** A `main.*` whose `stories` is a function, or whose addons add
  `stories` entries through presets, gives Mokly another list than
  Storybook, or fails.
- **Impact if no action:** Such a project must set `dir` and `files` on its
  root, so its globs live in two places.
- **Root question:** How does Mokly get the final `stories` list that
  Storybook computes for a folder?
- **Options:**
  - **A.** Keep the array rule. State it in place of the final-list rule of
    `docs/protocol/mokly-root-discovery.md` and of the decision of
    `docs/protocol/mokly-storybook-main.md`, remove the status lines of both
    pages, and state in the Storybook guide that a root without `dir` needs a
    `stories` array. This drops the user's choice of 2026-11-20 to read every
    form of `stories`, so it needs a user decision. Effort: Small.
  - **B.** Load Storybook's presets for the folder with Storybook's own
    loader, and apply them to get `stories`, as Storybook's CLI does, with
    `presets.apply("stories", [], options)`. This
    also covers addons that add entries. A preset that fails to load fails
    discovery with `config-invalid` that names `main.*`. Effort: Medium.
    - Under the Vite adapter, Mokly already loads the presets with
      Storybook's `loadAllPresets`, through `storybookPresets` in
      `packages/mokly/src/sidecar/storybook-vite-presets.ts`.
      `packages/mokly/src/sidecar/storybook-vite.ts:105` calls it.
    - That function fails for a framework without Storybook's Vite builder.
      So the load before discovery cannot call it as it is.
    - Storybook's `loadPreset` copies the fields of `main.*` with an object
      rest pattern, so B as written runs the `framework` getter in a read
      before discovery. The rule in **Related** then asks the user first.
  - **C.** Call a function `stories` with an empty list, without presets.
    Entries that presets add stay out. Effort: Small.
- **Left out:** Parsing `main.*` without running it: the user decision of 2026-11-20 rejected it.
- **Wider fix:** B, because it reads every form that Storybook reads, also in
  later Storybook versions.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/vite-version-range-ci.md`: a weak link. Its clause
    shares the status line of `docs/protocol/mokly-storybook-main.md` with
    this item. Neither item waits for the other.
  - `plans/follow-ups/storybook-main-selected-path.md`: options that
    conflict. Storybook's `loadAllPresets` selects `main.*` again with
    `getInterpretedFile`. Under the option that item recommends, the preset
    load of B must give the selected `main.*` path to `getPresets`.
  - `plans/follow-ups/storybook-main-read-coverage.md`: the same read
    records. A preset load reads more files, and the coverage rule of that
    item applies to those reads too.
  - `plans/follow-ups/storybook-main-exit-loses-inputs.md`: the same worker
    file. Its option C makes the parent of the worker own each read record.
    The preset load of B must then send its reads to the parent too.
  - `plans/follow-ups/storybook-discovery-reads-framework.md`: options that
    conflict. That item stops each read before discovery from reading the
    `framework` field of `main.*`. Storybook 10.6.2's `loadPreset` copies
    the fields of `main.*` with an object rest pattern, which runs a
    `framework` getter. Rule: the preset load of B must not run the
    `framework` getter in a read before discovery, or the work must ask the
    user first.
  - [storybook-guide-passes-300-lines.md](./storybook-guide-passes-300-lines.md): a weak link, the same page, `docs/guides/authoring/storybook.md`. Option A here adds text to the Storybook guide, and that item splits the guide into pages by concept. The text then goes to the page that takes its section. Neither item waits for the other.
- **Recommendation:** B. It meets the user decision of 2026-11-20 and the design call of 2026-11-06, and it
  gives the same list as Storybook.
- **Action:** fix after merge, apply B, because the form is rare and the
  preset load before discovery is new work for a later branch.
- **Done when:** Mokly reads a `stories` function and the `stories` entries
  that Storybook presets add. The parts of the status lines of
  `docs/protocol/mokly-root-discovery.md` and
  `docs/protocol/mokly-storybook-main.md` that link this item, the Storybook
  stories function item, are gone. Each part that links another item stays,
  and a line that then holds nothing else is gone.
