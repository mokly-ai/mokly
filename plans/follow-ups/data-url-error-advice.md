# Data URL error points to an inactive setting

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 454, its option B for the message.
- **Location:** `crates/mokly-html/src/url_safety.rs:30-42`, the `rejection_reason` function. `crates/mokly-html/src/_tests_/url_safety_tests.rs:13` and `:17`, which hold the exact message. `crates/mokly-cli/tests/review_render_tests.rs:111-112`, which expects the loader advice for a hand-written `<img src="data:...">`. `docs/protocol/mokly-document-safety.md:46-48`, the exact message, and `:61-80`, section "URL Policy". `tests/sidecar_vite_assets.test.ts:31-62`, where an `?inline` import gives a `data:` URL under Vite. `docs/guides/authoring/styles.md:134-135`, section "Import images, fonts, and media", and `docs/guides/authoring/vite.md:69-70`.
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. The recommended option B changes the exact message that `docs/protocol/mokly-document-safety.md` states, and no recorded user decision covers that change.

- **Source:** Review.
- **Category:** UX wording.
- **Terms:**
  - **Data URL:** a URL with the `data:` scheme that holds the content of a
    file inside the URL.
  - **Vite adapter:** the optional compile path that compiles a catalogue's
    JavaScript through the project's own Vite setup.
  - **`dataurl` loader:** a `moduleResolution.loaders` setting of the
    default compiler, the esbuild path, that turns an imported file into a
    data URL.
- **Background:**
  - Mokly rejects a data URL in a rendered `src` or `href`, under section
    "URL Policy" of `docs/protocol/mokly-document-safety.md`. The failure is
    `build-invalid` with
    `<location>: unsafe rendered document: <attribute> on <tag> is not an allowed URL: <JSON-quoted URL>`.
  - For a data URL, the message ends with
    `; remove the dataurl loader from moduleResolution.loaders so that Mokly delivers the imported file`,
    at lines 46-48. `rejection_reason` adds this advice to every rejected
    data URL, at `url_safety.rs:36-40`.
  - Commit `8167c62e1` added the advice for the `dataurl` loader of the
    default compiler. On 2026-11-25 the user chose to put the repair advice
    in the message, not in a guide step.
  - A data URL can also come from a Vite `?inline` import, from a plugin of
    the setup, or from a hand-written value. Under the adapter, Mokly ignores
    a `dataurl` loader key with a `vite-replaced-setting` warning.
  - The test at `review_render_tests.rs:111-112` expects the loader advice
    for a hand-written `<img src="data:image/png;base64,AA">`.
  - Since a guide change of 2026-12-01 on the same branch, two guides state
    the limit. `docs/guides/authoring/styles.md:134-135` says that a data URL
    in a rendered `src` or `href` fails the build, and it gives the repairs:
    an import that delivers the file, or a relative URL to a public file.
  - In the same change, `docs/guides/authoring/vite.md:69-70` says that an
    asset import with `?inline` gives a data URL, which fails the build in a
    rendered `src` or `href`.
- **Problem:** Every rejected data URL tells the author to remove the
  `dataurl` loader. A Vite project with an `?inline` import, a plugin of the
  setup, or a hand-written value gets the same advice with no such loader.
- **Impact if no action:** The author can follow the message and still get
  the same build error.
- **Root question:** How does an author get a working document when a
  rendered `src` or `href` holds a data URL, whatever produced the URL?
- **Options:**
  - **A.** Keep the rejection, and remove the advice about the loader. The
    message then gives less help. Effort: Small.
  - **B.** Give advice that holds for every source. Keep the `dataurl` loader
    and the `?inline` query in the text as named causes, so that the case of
    the user's choice of 2026-11-25 keeps its direct repair:
    - A possible ending:
      `; use an import that delivers the file, or a relative URL to a public file, not a dataurl loader or an ?inline import`.
    - Update the exact message at `mokly-document-safety.md:46-48`, the
      tests at `url_safety_tests.rs:13` and `:17`, and the test at
      `review_render_tests.rs:111-112`.
    - Cost: the message gets longer, and it names a cause that a given
      project may not have.
    - Effort: Small.
  - **C.** Track the source of the URL where Mokly can, and give a remedy for
    each compiler. Use general advice for a hand-written value and each other
    unknown source. Cost: the sidecar must carry the source of each value to
    the core. Effort: Medium.
  - **D.** Choose the advice from the active configuration. Name the
    `dataurl` loader only when the default compiler has one, name `?inline`
    under the Vite adapter, and give the advice of B otherwise. This changes
    three crates and the base side. Effort: Medium.
  - **E.** Do B, and state the limit in the guides. Cost: none beyond B,
    because the branch applied the guide part on 2026-12-01. Effort: Small.
  - **F.** Accept a data URL with an image media type in the `src` of an
    `img`, and keep the advice of B for every other data URL. It needs a
    safety decision and changes to four protocol pages. Some host pages
    block such an image, such as the strict host of
    `tests/browser/comparison_viewer_host.ts:93-101`. Effort: Medium.
  - **G.** Turn an image data URL in a `src` into a delivered file, and write
    its relative URL. It adds a new kind of generated asset. Effort: Large.
- **Left out:** A configuration warning for each `dataurl` key. D is better
  on every point, and the warning would fail `--strict`.
- **Wider fix:** B. The shared URL message then gives valid advice without a
  guess of how the value came to be.
- **Previous examples:** None found.
- **Related:**
  - [vite-txt-asset-delivery.md](./vite-txt-asset-delivery.md): the same
    cause, loader advice that holds only for the default compiler. Under the
    adapter, a `.txt` file has no import that delivers it unless that item's
    option D applies. So only the import half of the advice of B waits for
    that answer for a `.txt` file:
    - A relative URL to an eligible public `.txt` file works in Mokly today,
      in a screen, a component, a page, or a story document. The public file
      policy has no rule for extensions, under
      `docs/protocol/mokly-public-closure.md:22-23`. A relative `href` to the
      file resolves to `static/{repository path}`, at lines 52-56, and the
      build copies the file. Serve and the cloud send it as
      `text/plain; charset=utf-8`: `delivered_content_type`, at
      `crates/mokly-content-types/src/lib.rs:67`, takes the `.txt` type of
      line 42.
    - The file is eligible only when no module imports it, under
      `docs/protocol/mokly-source-protection.md:107`, and no stylesheet
      transform, such as a Tailwind scan, reports it as a dependency. Its
      path must have no hidden or dependency segment.
    - In a Markdown document, a link to a `.txt` file renders as plain text,
      under `docs/protocol/mokly-documents.md:135-141`.
    - The URL must resolve from the route of each rendered document, under
      `docs/guides/start/upgrade.md:96-98`, and Mokly does not serve
      Storybook `staticDirs`, under
      `docs/protocol/mokly-imported-assets.md:14-15`. So a component that
      several documents share, or a story that must also work in Storybook,
      can still need an import, which waits for option D of that item.
  - [vite-replaced-settings-act-as-inputs.md](./vite-replaced-settings-act-as-inputs.md):
    options that interact. Its option E splits the configuration into the
    authored settings and the active inputs of the selected compiler. Option
    D here chooses the advice from the active configuration, so it can read
    that record.
  - [upgrade-guide-passes-300-lines.md](./upgrade-guide-passes-300-lines.md): the same file. Its option B moves the Rust core sections of `docs/guides/start/upgrade.md`, with `:96-98` that this item cites, to a new guide. The branch that lands second updates the path and the lines. Neither item waits for the other.
  - [upgrade-guide-calls-every-story-a-variant.md](./upgrade-guide-calls-every-story-a-variant.md): a weak link, the same section "Update your authoring" of `docs/guides/start/upgrade.md`. That item corrects the Storybook bullet at `:86-87`. One guide change can carry both. Neither item waits for the other.
- **Recommendation:** B. It keeps the rejection and gives a repair that works
  for each compiler. The guide part of E is already on the branch.
- **Action:** ask the user, because B changes the exact message of
  `docs/protocol/mokly-document-safety.md`, and no recorded user decision
  covers that change.
