⚠️ Two items need your answer: items 1 and 2. Items 3 and 4 are for other workspaces and do not wait for you.

Result: yes, a build can skip most of these renders, and the proof already exists: the document key. On #709, 4,140 of 6,868 views already have equal document keys on both sides, and all of them have byte-equal documents. The other 2,728 keys move because their module closures really contain files that #709 changes. An equal key proves an equal composition, but not the closure files, so a skip must still read those on the base. Today the build reuses an equal key only while the 256 MiB render cache still holds the head document. So the base side still renders the equal-key views 7,848 times.

Background: Mokly renders each view of a catalogue (one entry, viewport, and colour scheme) to an HTML document. A pull request build renders every view on the head side (the working tree) and on the base side (the base commit, extracted into the Mokly cache), then compares them. The core computes a document key for each view before any render. I measured `main` 56c586ed0 (0.25.1 plus #674) on Conductive #709 (head fa86dd8b1, base 9d94cdcc) on this workspace computer, one heavy job at a time, each build in a systemd user unit with MemoryMax=6800M and MemorySwapMax=1500M and a fresh XDG_CACHE_HOME. A local research patch, which I did not commit or push, wrote every key part of both sides and the route of each render to dump files. It changes no key and no output.

**Terms**

- **Document key:** the input hash of one view, computed before any render (`crates/mokly-graph/src/planning.rs:127-185`).
- **Render input key:** the part of a document key that covers a JavaScript entry module, its import closure, and the renderer closure (`crates/mokly-graph/src/render_closure.rs:106-128`).
- **Equal-key view:** a view whose document key is the same on both sides. #709 has 4,140.
- **Moved-key view:** a view whose document key differs between the sides. #709 has 2,728.
- **Capture:** the 256 MiB in-memory store of one side's rendered views. On #709 each capture keeps 986 views and drops 5,882.
- **Unsupported input:** a render input that the key does not cover by contract, such as another entry module's side effect, a file read at render time, the clock, or a random value (`docs/protocol/mokly-watch.md:87-92`).

## Answers

### Question 1: Why the keys differ

- On #709, 4,140 routes have equal keys and 2,728 do not (run1 and run2). This contradicts the earlier observation of zero equal keys.
- For each moved-key route, only one key part differs: the render input keys of its definitions. The config key, routing key, entry source, entry JSON, public inputs, and stylesheet keys are equal for every route. The observed-file part is empty on both sides, because a one-shot build starts the base with its own empty stores (`crates/mokly-render/src/runtime.rs:161-186, 221-222`).
- The shared environment digest is equal. The base used dependency tier 1 (working `node_modules`), and the path mapper names the head root `.` (`crates/mokly-render/src/render_environment.rs:58-73`). The renderer closure (457 modules) and the bindings are equal.
- Only 6 module records differ. They are the 3 files that #709 changes and 3 files that only the head imports: `docs/mockups/src/components/chat/workspaceLinks.ts`, `src/markdown/web-links.ts`, `src/shared/previews.ts`, `src/shared/preview-launch.ts`, `src/shell/workspace/app-page.ts`, and `src/shell/workspace/tools/tool-address.ts`. 269 of 664 entry modules reach them.
- So no key moves for a checkout path, a commit id, or a generation on #709. Side-specific values exist, but #709 does not use them. The whole-bundle fallback key hashes the generation id, which hashes the source root (`crates/mokly-render/src/graph.rs:149-161`, `packages/mokly/src/sidecar/bundle-recipe.ts:217-230`). No #709 route uses the fallback. A base with its own install (tier 2) names its dependency paths with the `cache:` prefix (`render_environment.rs:66-70`) and would move every JavaScript key.
- The earlier zero-equal observation came from workspace 467 (orchestrator session, 2026-12-02, about 02:06 to 02:20 UTC). It was an inference, not a key comparison. A scratch patch on core 08d1344de rendered each before document in the snapshot writer, then the head document of the same route, and it saw no render-cache hit. No key-related file changed between that core's base 41d89192c and `main`. Run2 shows cross-side sharing directly. In the comparison, 1,579 equal-key views rendered once on the base, and their head reads hit the cache: 0 head renders. Guess: the scratch reads of 467 missed the cache for a reason of that path or core, not because the keys differed.
- #709 changes no `package.json` and no lockfile. So the documented rules give dependency tier 1 on E2B too (`docs/protocol/cloud/cloud-build-runner.md:164-168`, `docs/protocol/mokly-base-dependencies.md:12-16`). I did not measure E2B.
- Release 0.25.1 and `main` differ only in seven sidecar render files (#674). No Rust file of the key crates differs, so 0.25.1 gives the same keys.

### Question 2: What decides a rendered document

- The key covers the entry source, the import closure of the entry module and of the renderer, CSS Modules class maps, the `package.json` and `tsconfig.json` candidates on each module's directory chain, bindings, the bundle settings, the selected installation, the resolved runtime packages such as React, the configuration, the routing records, HTML component sources, public inputs known before the render, and emitted stylesheet bytes. `docs/protocol/mokly-watch.md:57-85` is the contract. The files that a JavaScript render references, such as an image, are not in the key: the observed-file part (`planning.rs:174-184`) works only within one runtime, such as Serve edits. The comparison reads those files on each side.
- The key does not cover these reads. Each sidecar evaluates the whole bundle once and keeps module state between renders (`packages/mokly/src/sidecar/evaluate.ts:14-66`).
  - The process environment: locale, time zone, `NODE_ENV`, and `NODE_OPTIONS` (`crates/mokly-sidecar/src/process_environment.rs:12-41`). Both sides share it in one build.
  - The clock, random values, files read at render time, other entry modules' side effects, and state left by earlier renders. The contract calls them unsupported.
  - styled-components counters and group order, which follow the whole-bundle load order. This is from code reading. Neither Conductive nor `examples/basic` uses styled-components.
  - `tsconfig` `extends` targets and `jsconfig.json` above the source root. Only the render store identity covers them.
  - The absolute source root, as `__dirname` and `__filename` (`evaluate.ts:59-60`), `PWD`, and the working directory.
- Measured on #709 with a `NODE_OPTIONS=--require` probe in all 10 sidecar processes: consumer code calls `Number#toLocaleString` about 102,000 times, mostly through `formatCount`, which passes the locale `en`. It calls `String#localeCompare` 938 times and `Intl` constructors 71 times. It reads the process time zone at one site (`src/shell/automations/AutomationScreen.tsx:165` in Conductive). It makes no `Date.now`, `new Date()`, `Math.random`, crypto random, or file read call.

### Question 3: A content-only key before any render

- The current document key already acts as one. Equal inputs gave equal keys on both sides for every route: #709, and 720 of 720 `examples/basic` views with `--base HEAD`.
- Both sides compute it in graph preparation, before any render. In run1 the head took 22 s: validation with the bundle 14.6 s, render inputs 0.4 s, and graph preparation 7.2 s. The base took 60 s from the base tree start to known keys: discovery 7.5 s, extraction 3.8 s, validation with the base bundle 38 s, render inputs 0.5 s, and graph preparation 8.9 s. These costs exist today.
- The base keys are known before the base capture starts: at 249.1 s, and the base capture starts at 249.8 s. A skip adds one key comparison per route.

### Question 4: Base renders that a proven skip removes on #709 (run2, exact)

| Phase | Head renders | Base renders, equal key | Base renders, moved key |
| --- | --- | --- | --- |
| Head capture | 6,868 | 0 | 0 |
| Base tree, early renders | 0 | 2,053 | 2,698 |
| Base capture | 0 | 2,226 | 197 |
| `review.compare-views` | 2,106 | 1,579 | 1,749 |
| `output.stage` | 5,882 | 1,990 | 2,106 |
| Total | 14,856 | 7,848 | 6,750 |

- The total is 29,454 sidecar renders (run1: 29,179).
- The base renders of `output.stage` do not come from the snapshot writer. Its dump shows that all 6,868 routes take the skip path of #671. They come from `crates/mokly-compare/src/projection_inputs.rs:39`, which reads the base usage of every view. Item 3 covers it.
- In the comparison, an equal-key view renders once: the base read renders, and the head read hits the render cache under the same key.
- A key skip removes 4,279 base renders in the base tree and 1,990 in `output.stage`. The 1,579 equal-key renders of the comparison move to the head side, because the comparison still reads one document. The base closure work stays, and it needs no render.
- A same-document short cut in the projection removes all 4,096 base renders of `output.stage`, whatever the keys.
- Both together leave about 21,079 renders, 28% fewer. These renders hold about 317 s of the 1,117 s of summed render waits in run2. Guess: about 80 s of wall time on this computer. I did not measure E2B.

### Question 5: Risks, checked on #709 and `examples/basic`

- Equal key with unequal bytes: 0 cases. On #709 all 4,140 equal-key views are byte-equal. With two edited components in `examples/basic`, 196 equal-key views are byte-equal and none differs. 462 views have a moved key and equal bytes, and 52 views differ. This checks the document bytes only. The closure files are outside the key. On #709 the comparison found no changed resource.
- Checkout location: base renders from the extraction directory gave the same bytes as head renders for all 6,868 #709 views and all 720 example views.
- Determinism: five `examples/basic` builds gave the same 1,296 files: a repeat, `--sidecars 1`, `TZ=Pacific/Auckland`, and `LANG=de_DE.UTF-8`. A head-only #709 build with that time zone and locale gave the same 7,504 generated files as run2, byte for byte.
- Real risks that these catalogues do not show: other entry modules' side effects, file reads, the clock and random values, process state, styled-components counters, and compiler settings above the source root. A skip hides a base-only difference of these kinds. The render cache already hides it today whenever the head document is still cached. So Changes already depends on cache residency for such inputs.
- Coverage in Conductive, from the last 150 merged pull requests: 26 add, delete, or rename an entry file, and that moves every JavaScript key (item 2). 16 touch `package.json`, the lockfile, the renderer, or the configuration. 63 touch no head-bundle module, no mockup file, and no manifest, so every key would stay equal. That count is approximate, because it ignores public assets.

### Question 6: Relation to workspace 449 and #671

- The render store key of a JavaScript document adds the generation's persistence identity to the document key (`crates/mokly-graph/src/session_persistence.rs:22-48`). That identity differs between the sides, also for identical sources. So the store never shares a JavaScript document across sides. `docs/protocol/mokly-render-store.md:56-57` says that the sides share a stored document when both keys are equal. They never are. Under 449, a base view gets a store hit only from an earlier base render, and under 449's stage 2 a pull request's base never gets the default-branch documents of its base commit. Item 4 covers it.
- #671 takes byte equality from the comparison after both sides render (`crates/mokly-compare/src/comparison_consumer.rs:182-184`). A key proof gives the same fact before any base render.
- `docs/protocol/mokly-runtime.md:65` already says "Both sides share equal keys with no side warning". A skip makes that sharing hold in every phase, not only while the cache holds the composition.

## Needs your answer

### 1. Equal-key base views still render

- **Severity:** Medium. **Effort:** Large.
- **Source:** Design.
- **Category:** Performance.
- **Location:** `crates/mokly-graph/src/session.rs:150-159` (early base renders list the keys that the cache lacks), `crates/mokly-compare/src/comparison_preparation.rs:122-160` (equal-identity path), and `docs/protocol/mokly-runtime.md:65`.
- **Terms:**
  - **Composition:** what the core keeps for one rendered view: its tree, usage, composition warnings, declared resources, components, and logical links (`crates/mokly-html/src/composition.rs:41-54`).
- **Background:**
  - An equal key proves an equal composition. The closure, its resource bytes, its closure warnings, and the link checks stay facts of each side (`crates/mokly-graph/src/session_render.rs:101-109`).
  - A one-shot build starts the base with empty stores of observed files (`crates/mokly-render/src/runtime.rs:161-186, 221-222`). So a file that a JavaScript render references, such as an image, is in neither key, and the comparison reads its bytes on each side.
  - The render cache already shares a composition between the sides for an equal key ("Both sides share equal keys with no side warning", `docs/protocol/mokly-runtime.md:65`). It holds 256 MiB, so most head documents leave it before the base reads them.
  - On #709 the base renders equal-key views 7,848 times: 2,053 early renders, 2,226 in the base capture, 1,579 in the comparison, and 1,990 in the projection.
  - Shared assumptions of all options, each a requirement or a task constraint:
    - Both sides render with the current Mokly version (`docs/protocol/mokly-comparison.md`, Sides).
    - Equal keys may share one composition (`docs/protocol/mokly-runtime.md:65`).
    - Every closure fact stays per side (`docs/protocol/mokly-comparison-serving.md:88-92, 169`).
    - No cross-build cache in this work (task message).
- **Problem:** The build reuses an equal-key composition only while the bounded cache still holds it. So most equal-key base views render again in the base tree, the comparison, and the projection.
- **Impact if no action:** Each #709 build keeps about 7,800 base renders that its own keys make unnecessary. That is about a quarter of all its renders.
- **Root question:** How should a pull request build avoid the base renders of views whose composition it can prove equal to the head?
- **Options:**
  - **A.** Change nothing in the comparison, and let workspace 449's render store serve equal-key base views, after item 4 makes its identity side-independent. Within one command, each skipped render becomes a disk read and a decode, and offers that the writer drops still render. With 449's stage 2, a pull request's base side can also fetch the documents that the default-branch build rendered for its base commit (`449-plan.md:314-320, 492-495`). That covers moved-key views too, up to all 14,598 base renders of #709. Guess: only when the default scope holds that commit at the same Mokly version. It changes the render store pages of 449. Effort: Medium.
  - **B.** Substitute the composition by key in `build` and `publish`. When a route's base key equals its head key, the base takes the head composition and never renders it: no early render and no base capture render. The base still walks the closure on its own tree, reads its resources, adds its closure warnings, and runs its link checks. A link to an equal-key destination uses the head anchors. Other destinations render on the base anyway. The comparison reads the head document anyway, so this base work moves there, as the equal-identity path does today. The projection reuses the head usage. Moved-key views render as today, and Serve keeps its rules. On #709 it removes 4,279 base-tree renders and 1,990 projection renders, and it moves 1,579 comparison renders to the head side. A difference of an unsupported input stays hidden, as the render cache already allows today. It changes `docs/protocol/mokly-comparison.md` (Sides), `docs/protocol/mokly-comparison-serving.md` (line 160, "renders both sides"), `docs/protocol/mokly-comparison-capture.md`, `docs/protocol/mokly-base-preparation.md` (early renders), `docs/protocol/mokly-runtime.md` (render graph and cache), and `docs/protocol/mokly-review-timings.md` (a count of substituted views). Effort: Large.
  - **C.** B plus a sampled byte check. The build renders a fixed set of equal-key base views anyway, past the render cache, and compares the bytes. One mismatch turns substitution off for the build and prints a warning. It catches systematic leaks, such as a path or a module-order counter in the output, for a few renders. With `--strict` the warning fails the build (`docs/protocol/mokly-runtime.md:103`), so it is a new build failure. It changes the pages of B and `docs/protocol/mokly-build-warnings.md`. Effort: Large.
  - **D.** Share sidecar fragments by fragment key. The fragment key holds no routing records, and the cache already shares fragments across the sides (`crates/mokly-graph/src/fragments.rs:15-18`). The base skips the sidecar render of a view whose fragment keys equal the head's and composes its own document from the head fragment, with its own routes, closure, and checks. So every base fact is right by construction, and it also covers the pull requests of item 2. It keeps the base composition, about 12 ms per view (guess, from run2's `render.document` spans). It needs the head fragment when the base composes. At base capture time most head fragments have left the cache, so these compositions move to the comparison (guess). It changes the pages of B. Effort: Large.
  - **E.** Prove from the Git diff. The build lists the files that differ between the base and the head, including uncommitted and untracked working-tree inputs. A view whose recorded head input set holds no changed file takes the head composition: closure modules, resolution candidates and directory membership, stylesheet and public inputs, the closure files that the head render observed, catalogue and routing records, configuration, and dependency manifests. When every view is proven, the build skips the base preparation too (60 s here). On #709 the render gain equals B. The preparation gain applies only to pull requests that touch no catalogue input (63 of the last 150 Conductive merges, approximate). A missing input in the recorded set gives wrong Changes. Proven view reuse rejected edited-file lists as proofs (`docs/protocol/mokly-changes-serving.md:98-100`), so E reverses that decision. It changes the pages of B and `docs/protocol/mokly-changes-serving.md`, `docs/protocol/mokly-base-preparation.md`, `docs/protocol/mokly-git.md`, and `docs/protocol/mokly-base-dependencies.md`. Effort: Large.
- **Left out:**
  - A base snapshot written by default-branch builds: Cal rejected it on 2026-12-01 (plan of workspace 449, option C), and it is a cross-build cache, which 449 owns.
  - Finer static keys for the 2,728 moved-key views: their closures really contain changed modules, and only a render can show that the change does not reach the output.
  - A larger capture bound: it fails the goal, because it keeps the first base render of each equal-key view (4,279 on #709). Cal also fixed the template memory on 2026-12-02.
  - Keeping the head documents of equal-key views until the base reads them: it fails the goal on the fixed template, because it needs about 1.1 GB (guess: 4,140 views at about 272 KB of capture charge each).
  - Reading each base view directly after its head view: it breaks the stage-order decision of `docs/protocol/mokly-comparison-capture.md:11-15`, and it still depends on the bounded cache.
- **Wider fix:** B. It makes the existing key sharing hold in every phase, not only while the cache holds the composition.
- **Previous examples:** #671 skips snapshot renders that the comparison proved equal (`crates/mokly-static/src/comparison_files.rs:47-70`). Serve's proven view reuse (`docs/protocol/mokly-changes-serving.md:78-110`).
- **Related:**
  - Item 4: option A needs its fix.
  - Item 2: widens the coverage of B, C, and E. D covers it by itself.
  - Item 3: B includes the equal-key part of its read.
- **Recommendation:** B. It removes the largest proven base work on every machine without a cache, it keeps every closure fact per side, and the contracts already share the composition of equal keys. D best protects correctness by construction and covers more pull requests, at the cost of the base composition.
- **Action:** ask the user, because B changes the base-side requirements of five protocol pages, and the options trade render gain against hidden differences of unsupported inputs.

### 2. An added or removed entry moves every JavaScript key

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Performance.
- **Location:** `crates/mokly-graph/src/routing_inputs.rs:30-33` and `crates/mokly-graph/src/routing_records.rs:38-47`.
- **Background:** The core cannot see which routes a sidecar render links to before the render. So the routing key of such a view covers the records of every catalogue route. Adding, deleting, or renaming one entry, or changing one entry's colour schemes, moves the key of every JavaScript view. In the last 150 merged Conductive pull requests, 26 add, delete, or rename an entry file.
- **Problem:** Under a skip on the document key, such a pull request skips no base render.
- **Impact if no action:** About one Conductive pull request in six gets no gain from options B, C, or E of item 1.
- **Root question:** How should a pull request that adds, removes, or renames an entry still skip the base renders whose output did not change?
- **Options:**
  - **A.** Keep the whole route inventory in the key. Effort: Small.
  - **B.** Check at substitution time. Split the routing part out of the key. Substitute a view whose other key parts are equal when the head composition's link targets have equal records on both sides. It works only with item 1 B or C. It changes the pages of item 1 B. Effort: Medium.
  - **C.** Key on observed link targets. Each render records the link targets that it resolves, from the composed link records (`crates/mokly-html/src/composition.rs:53`), not only from the `MockLink asChild` markers. A one-shot build must hand the head records to the base, because the base starts its own stores (`crates/mokly-render/src/runtime.rs:161-186`). The base key adds a target record only when it differs from the head's record, as `crates/mokly-graph/src/planning.rs:174-184` does for resources. It changes the key contract in `docs/protocol/mokly-watch.md` and `docs/protocol/mokly-rendering.md`, and Serve's watch behaviour. Effort: Large.
  - **D.** Option D of item 1, which shares fragments by a key without routing records. Effort: Large.
- **Left out:** Author-declared link targets, because B and C are better on every point: they need no author work and cannot miss a target.
- **Wider fix:** C. It keeps one key that covers what the render read, in every command.
- **Previous examples:** Observed resource digests in the document key (`crates/mokly-graph/src/planning.rs:174-184`).
- **Related:** Item 1: this item matters only with its options B, C, D, or E, and D covers it.
- **Recommendation:** B. It reaches these pull requests at Medium cost with no key contract change, once item 1 B is chosen. C best protects the class.
- **Action:** ask the user, because the fix depends on the answer to item 1.

## Items for other workspaces

These two items do not wait for you. Each has a `fix after merge` outcome for the workspace that owns the code.

### 3. The projection composes dropped base views again

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Review.
- **Category:** Performance.
- **Location:** `crates/mokly-compare/src/projection_inputs.rs:39`.
- **Background:** After the comparison, the static build projects the entry details. For each view, `projection_inputs::append` reads the base usage, to find the changed caller props of component counterparts. A view that the base capture dropped has no kept usage, so the read composes the base document again (`crates/mokly-compare/src/capture_generation.rs:108-113`). On #709 the comparison proved equal bytes for all 6,868 views.
- **Problem:** The read runs also when the comparison proved that both documents are equal. On #709 it gives 5,882 base compositions and 4,096 sidecar renders in `output.stage`, about 14% of all renders. The before-snapshot writer is not the source: its dump shows that all 6,868 routes take the skip path of #671.
- **Impact if no action:** In every build with Changes, 4,096 of the 5,882 dropped #709 base views render again. The others hit the fragment cache.
- **Root question:** How should the build find the changed caller props of each paired view without composing its base document again?
- **Options:**
  - **A.** Change nothing, and let workspace 449's render store serve the read from disk. Effort: Small.
  - **B.** Skip the read when the comparison proved the same document. Each instance marker carries the component path, the instance key, and `props_key` (`crates/mokly-html/src/serialize.rs:203-215`, `docs/protocol/mokly-comparison.md:27`). So equal bytes give no input change. No protocol page changes. Effort: Small.
  - **C.** Find the input changes in the comparison. Its consumer already holds both usages of each view (`crates/mokly-compare/src/comparison_consumer.rs:224-232`). It keeps only the changed caller props, and the projection reads them. No view composes again, also a changed one, and the capture keeps no extra usage. No protocol page changes (guess). Effort: Medium.
  - **D.** Keep the ready usage of every view in the base capture, also of a dropped view. It costs capture memory, and it changes `docs/protocol/mokly-comparison-capture.md:20-22`. Effort: Medium.
- **Left out:** Reading only the views that have a counterpart, because it fails the goal: the counterpart list holds every paired component (`crates/mokly-compare/src/projection_context.rs:26-39`).
- **Wider fix:** C. It removes every base composition of the projection, also for changed views, without a contract change.
- **Previous examples:** #671: the snapshot writer reads no document that the comparison proved equal.
- **Related:** Item 1: its option B covers the equal-key part of this read.
- **Recommendation:** C. It removes the whole class at Medium cost without a contract change. B is the Small direct fix if C must wait.
- **Action:** fix after merge, apply C, because workspace 435/460 owns `projection_*.rs` and this research workspace writes no product code.

### 4. Head and base never share a stored JavaScript document

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Review.
- **Category:** Performance.
- **Location:** `crates/mokly-graph/src/session_persistence.rs:22-48`, `crates/mokly-render/src/persistent_identity.rs:6-25`, `packages/mokly/src/sidecar/bundle-recipe.ts:231-247`, and `docs/protocol/mokly-render-store.md:56-57`.
- **Background:** The render store key of a JavaScript document adds the generation's persistence identity to the document key. The contract says that the head side and the base side share a stored document when both keys are equal. Workspace 449 extends the store to `build` and `publish`, and its stage 2 lets a pull request's base side fetch the default-branch documents (`449-plan.md:314-320, 492-495`).
- **Problem:** The persistence identity differs between the sides, also for identical sources. #709: head `c97aab09`, base `d4ba96f9`, in run1 and run2. `examples/basic` with `--base HEAD`: head `84eeaed7`, base `165f2bd6`. So no JavaScript document is shared across sides. Guess for the cause: the metadata identity names its physical inputs relative to each side's source root.
- **Impact if no action:** Under 449, a base view gets no store hit from a head render, so option A of item 1 gains nothing. Under stage 2, a pull request's base side never gets the documents that the default-branch build rendered for its base commit as its head. Guess: that is the largest base gain that 449 can give.
- **Root question:** How should a base view reuse a stored document that a head render with equal inputs wrote?
- **Options:**
  - **A.** Name the physical identity inputs as the render environment names its paths: relative to the working root, or with the `cache:` prefix inside the cache namespace (`crates/mokly-render/src/render_environment.rs:42-92`). It changes no requirement. Guess: `docs/protocol/mokly-sidecar-recipes.md:110-114` changes, because it names the real path of each resolved peer. Effort: Medium.
- **Left out:**
  - Change nothing: it fails the goal.
  - Drop the sidecar part of the store key: it fails the goal, because a stored document could then come from other compilation inputs (decision at `docs/protocol/mokly-render-store.md:58-63`).
  - Keep the identities per side and add a lookup alias between equal identity inputs: A is better on every point, with one naming rule instead of a second lookup.
- **Wider fix:** A. One path naming then serves both the render input keys and the store identity.
- **Previous examples:** The render environment path mapper solved the same problem for the render input keys (`crates/mokly-render/src/render_environment.rs:42-92`).
- **Related:** Item 1: its option A needs this fix.
- **Recommendation:** A. Only it lets a stored head document serve an equal base view.
- **Action:** fix after merge, apply A, because workspace 449 owns the render store and its open branch changes these files.

## Options check

A fresh Claude Opus agent at max effort checked the five draft items against the decision rules and the code. It listed its own approaches before it read mine. I re-checked each of its code claims that I adopted. Its results and what changed:

- It refuted a shared assumption of item 1. An equal key does not cover the files that a JavaScript render references, because the base runtime starts with empty observed-file stores (`crates/mokly-render/src/runtime.rs:161-186, 221-222`). So option B now keeps the closure walk, the resource reads, the closure warnings, and the link checks on the base. The render counts stay the same.
- It added option D of item 1: share sidecar fragments by fragment key, which holds no routing records. It also added option C of item 3: find the input changes in the comparison, which is now the recommended wider fix.
- It showed that option C of item 1 adds a new `--strict` build failure, and that option E reverses the decision that rejected edited-file lists as proofs.
- It moved the store-identity item from "Docs or spec" to "Performance", because the contract sentence can mean equal store keys. It added the stage-2 impact on 449.
- It found documented evidence that #709 also gets dependency tier 1 on E2B, and it recommended asking workspaces 463 and 467 before any E2B run. A second agent read their transcripts: the claim came from workspace 467 and was a cache-hit inference (Answers, question 1). So that item became a design call, and no E2B run is needed now.
- It verified more than 20 citations and corrected one line range.

## Final report

- **Changed:** No product code, no commit, and no pull request, as the task said. The research files are in `.context/skip-base-renders/` of workspace yAru04bb: the ledger, the evidence files, the scripts, and `research-instrumentation.patch`. The patch lives uncommitted in the worktree `/home/user/work/mokly-keys` (local branch `research/key-dump-u6oz`, never pushed).
- **Fixed:** None.
- **Deferred:**
  - Item 3, Medium: the projection composes dropped base views again. Workspace 435/460 owns `projection_*.rs`. Recommended option C, with B as the Small direct fix.
  - Item 4, Medium: head and base never share a stored JavaScript document. Workspace 449 owns the render store. Recommended option A.
- **Decisions:** No answers yet. Design calls of this research:
  - I measured `mokly build`, as the task said. Guess: `mokly publish` runs the same base flow.
  - The question whether the base keys match on E2B needs no E2B run now. The zero-equal claim came from an indirect cache-hit inference in workspace 467, the key code is unchanged since, and the documented tier rules give tier 1 for #709 on E2B. Reason: these facts settle it at no cost, and an implementation measures the E2B gain anyway.
  - A local research patch wrote the key parts and the route of each render. It changes no key and no output: the keys and the output digests match between the runs.
  - Run 2 ran the probe together with the route spans. Its render total is within 1% of run 1 (29,454 and 29,179).
- **Checks:**
  - Release core build of the research worktree: exit 0, 5 min 29 s. The log shows `mokly-graph` and `mokly-render` compiled from that worktree. The TypeScript packages built with exit 0.
  - run1, #709 with `--base 9d94cdcc --debug-timings`: exit 0, 1,044 s, 11,645 files, lowest MemAvailable 1,599 MiB, max swap 286 MiB.
  - run2, the same with the probe and route spans: exit 0, 703 s. Timings on this computer vary between runs, so I give no speed claim. The orchestrator owns timings.
  - A head-only #709 build with `TZ=Pacific/Auckland` and `LANG=de_DE.UTF-8`: exit 0, 238 s, the same 7,504 generated files as run2.
  - `examples/basic`: six builds, all exit 0. The keys, the byte facts, and the output digests are as above.
  - Not run: E2B (not needed now, see Decisions), `mokly publish`, and the repository gate, because nothing in the product changed.
- **Open:**
  - Item 1: equal-key base views still render. Medium. Recommended B, substitution of the composition by key. It blocks the choice of the implementation.
  - Item 2: an added or removed entry moves every JavaScript key. Medium. Recommended B, a check of the link targets at substitution time. It waits for item 1.
  - Outside this scope: each 256 MiB capture drops 5,882 of 6,868 #709 views, so the comparison and the page writes render 7,988 head views again. The render store of workspace 449 targets these renders.
  - Outside this scope: in `build`, a base view takes the head document for an equal key only while the render cache holds it. So for an unsupported input, the Changes result depends on cache residency.
