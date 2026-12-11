# A style registry's resets reach the documents of other parts

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-09, from a trial build of the combined catalogue on the
  branch `calummoore/merge-mockups-into-single-mokly-clhp`.
- **Location:** `packages/mokly/src/sidecar/styles.ts:55-70`, where a render
  reads the style adapters of its graph and the React Native Web sheet.
  `packages/mokly/src/sidecar/style-adapters-plugin.ts:17`, the libraries
  whose registry the bundle captures. `docs/protocol/mokly-sidecar.md:152-170`,
  section "Style Collection", which returns the registry's element-level
  resets for every render.
- **Reason:** The change is in the Mokly sidecar, outside the branch that
  found it. The recommended fix changes the style collection rule in force,
  which waits for the user.

- **Source:** Implementation.
- **Category:** Product bug. **Likelihood:** Rare.
- **Terms:**
  - **Part:** one product of a catalogue in a configuration, with its own
    base folder, roots, renderer, PostCSS module, stylesheet rules, and
    Storybook folder.
  - **Style registry:** the persistent sheet of a styling library, such as
    the React Native Web sheet that `AppRegistry.getApplication` returns.
  - **Element-level resets:** the rules of a registry that select elements,
    not classes, such as `body{margin:0}`.
- **Background:**
  - The root `mokly.config.json` of this repository can hold the cloud
    catalogue and the Mokly example catalogue as two parts.
  - The cloud part imports React Native through the `react-native-web`
    alias. The example part does not.
  - A graph captures a style registry when any module of the graph imports
    the library. On the esbuild path, one graph compiles every part.
  - Style collection returns the registry's element-level resets for every
    render of the graph, also when the fragment uses no class of the
    registry.
- **Problem:** The documents of the example part get the React Native Web
  resets, such as `body{margin:0}`, only because another part imports React
  Native. A build of the example configuration alone gives them none. In the
  trial, 710 of the 805 example documents differed only in this style
  element. 3 of 94 sampled screenshots differed, by 2 to 6 pixels.
- **Impact if no action:** A product's documents change when another part
  joins the catalogue. The changes are small, but a reviewer can see them as
  style changes in Changes.
- **Root question:** Which documents get the element-level resets of a style
  registry when the parts of a catalogue use different styling libraries?
- **Options:**
  - **A.** Accept it. Every document of a graph gets the resets of every
    captured registry. Effort: Small.
  - **B.** Return a registry's resets only when the fragment uses at least
    one class of that registry. Effort: Medium.
  - **C.** Return a registry's resets only to the entries of the parts whose
    own modules import the library. Effort: Medium.
- **Left out:** One graph for each part on the esbuild path, because the
  parts contract keeps one compile for each side, so that a part can render
  the components of another part.
- **Wider fix:** B. It also covers a single product whose screens do not all
  use the library.
- **Previous examples:** None found.
- **Recommendation:** B. A document then gets only the resets of the
  libraries that it renders, whatever the other parts import.
- **Answer:** B, chosen by Cal on 2026-12-10. A later branch changes the
  style collection rule of `docs/protocol/mokly-sidecar.md` and the sidecar
  in the same change.
- **Action:** fix after merge, apply B, because the fix is in the Mokly
  sidecar, outside the files of the branch that found it.
