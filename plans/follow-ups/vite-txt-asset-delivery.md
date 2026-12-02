# Vite never delivers imported `.txt` files

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 453, its option D, with the new problem of its check.
- **Location:** `packages/mokly/src/sidecar/vite-assets.ts:9-15`, the `viteAssetFile` function. `packages/mokly/src/sidecar/asset-imports.ts:39` and `:58`, where `.txt` has an asset type only with a `file` loader. `node_modules/vite/dist/node/chunks/node.js:756`, the `KNOWN_ASSET_TYPES` list of Vite 8.3.8. `crates/mokly-catalogue/src/config_warnings.rs:134-148`, the `vite-replaced-setting` warning for loader keys. `docs/protocol/mokly-imported-assets.md:33-34`, `:48-53`, `:62-66`, and `:97-100`. `docs/protocol/mokly-document-safety.md:65-66`, the URL policy. `docs/guides/authoring/styles.md`, section "Loader choices", and `docs/guides/authoring/vite.md`, section "Module settings". `tests/sidecar_vite_assets.test.ts`.
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. The recommended option D changes the protocol decision that leaves `.txt` out of the asset types, and no recorded user decision covers that change.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Default compiler:** the esbuild compile path that Mokly uses when the
    configuration does not turn on the Vite adapter.
  - **Vite adapter:** the optional compile path that compiles a catalogue's
    JavaScript through the project's own Vite setup.
  - **Asset token:** the string that an asset import gives in Mokly. Each
    composed document gets the relative URL of the delivered file in its
    place.
  - **`file` loader:** a `moduleResolution.loaders` setting of the default
    compiler that asks Mokly to deliver an imported file.
- **Background:**
  - On the default compiler, a `.txt` import gives the text of the file, under
    `docs/protocol/mokly-imported-assets.md:33-34`. A consumer `file` loader
    makes it an asset import that Mokly delivers, at lines 62-66.
  - Under the adapter, an import of a file with an asset type gives an asset
    token when it has no query, or only the `url` and `no-inline` flags, at
    lines 48-53. The setup chooses the value of each other import.
  - `.txt` has no asset type without a `file` loader, at
    `asset-imports.ts:39` and `:58`. So `viteAssetFile` returns no file for a
    `.txt` import, at `vite-assets.ts:9-15`, and the setup chooses its value.
  - Vite 8.3.8 lists `txt` among its known asset types, at
    `node_modules/vite/dist/node/chunks/node.js:756`. So it gives a plain or
    `?url` `.txt` import a URL. In the `serve` command of Mokly's setup, that
    URL is root-absolute, such as `/notes.txt`.
  - The URL policy rejects a root-absolute URL in `href` and `src`, under
    `docs/protocol/mokly-document-safety.md:65-66`.
  - Under the adapter, Mokly ignores each `moduleResolution.loaders` key
    except `.css` and `.module.css`. It warns `vite-replaced-setting` with
    the advice "Remove those keys, or move them to the Vite setup.", at
    `config_warnings.rs:134-148`.
  - On 2026-11-25 the user chose a warning for each setting that the Vite
    setup replaces, not a `config-invalid` failure. A design call of the
    same day counts each `loaders` key except `.css` and `.module.css` as
    such a setting.
  - The decision at lines 97-100 says: "the asset types are the types that
    Vite knows, without `.txt`. Vite and Storybook turn these imports into
    URLs, and a `.txt` import keeps its text." Its reason holds for the
    default compiler only.
  - Since a guide change of 2026-12-01 on the same branch, the section
    "Loader choices" of `docs/guides/authoring/styles.md` says that only the
    default compiler applies the asset loaders. It links the section
    "Module settings" of `docs/guides/authoring/vite.md` for adapter users.
- **Problem:** Under the Vite adapter, Mokly never delivers a `.txt` file. A
  plain or `?url` `.txt` import gets Vite's root-absolute dev URL. The URL
  policy rejects that URL in `href` and `src`, and text that shows the value
  shows `/notes.txt`. The warning's advice to move the key to the Vite setup
  does not work for a `.txt` `file` key, because no Vite setting makes Mokly
  deliver the file. This comes from a read of the code and of Vite 8.3.8.
  Nobody ran it.
- **Impact if no action:** A story that links a `.txt` file works in
  Storybook under Vite, but it fails its document in Mokly. An author who
  follows the warning still gets no delivery.
- **Root question:** How does an imported `.txt` file reach the documents
  under the Vite adapter, as it does in the project's own Vite build?
- **Options:**
  - A, B, and C are the guide options of the review finding that found this
    problem. They keep their letters for the record. None of them delivers a
    `.txt` file, and the branch applied C on 2026-12-01.
  - **A.** Say in `docs/guides/authoring/config.md` that the `file` paragraph
    holds for the default compiler only, and link the Vite module settings.
    Cost: it changes only the guide text, so a `.txt` file stays undelivered
    under the adapter. Effort: Small.
  - **B.** Keep the loader details in the Styles guide, and link that
    section from `docs/guides/authoring/config.md`, beside the Vite guide
    link. Cost: the same as A. Effort: Small.
  - **C.** Do B, and apply the guide part of option D of
    [file-loader-token-wording.md](./file-loader-token-wording.md). Cost: the
    same as A. The branch applied C on 2026-12-01, so the guides are right
    today. Effort: Small.
  - **D.** Do C. Under the adapter, give a plain or `?url` `.txt` import an
    asset token, as each other known asset type of Vite gets. Update
    `mokly-imported-assets.md` at lines 66 and 97-100, the Styles guide, and
    the Vite guide. Add a `.txt` case to `tests/sidecar_vite_assets.test.ts`.
    The Rust core needs no change for the type: `imported_content_type`, at
    `crates/mokly-content-types/src/lib.rs:45-50`, already reads the `.txt`
    row of line 42. Cost: code that fetches the imported URL during a render
    gets a token, as for each other asset type. Effort: Medium.
- **Left out:**
  - State the limit only: under the adapter, Mokly delivers no `.txt` file,
    and `?raw` gives its text. It fails the goal, because a story that links
    a `.txt` file keeps failing in Mokly, although it works in Storybook.
  - Make the adapter apply the `file` key. It breaks the rule that the Vite
    setup replaces the loader settings.
  - Fail with `config-invalid` for a `file` key under the adapter. The user
    rejected that failure on 2026-11-25.
  - Rewrite Vite's root-absolute URLs to delivered files in the core. D is
    better on every point, because it gives the token where the import
    happens, as for every other asset type.
- **Wider fix:** D. Every known asset type of Vite then gets an asset token,
  so no import that Vite treats as an asset falls outside delivery.
- **Previous examples:** Commit `f954c505e`,
  `feat(sidecar): give Vite asset imports Mokly asset tokens`, of
  2026-11-28, fixed the same class for every other asset type of Vite. It
  left `.txt` out under the decision at lines 97-100.
- **Related:**
  - [data-url-error-advice.md](./data-url-error-advice.md): the same cause,
    loader advice that holds only for the default compiler. Under the
    adapter, a `.txt` file has no import that delivers it unless D applies.
    So only the import half of the repair advice there waits for this answer
    for a `.txt` file. A relative URL to an eligible public `.txt` file works
    in Mokly today, under `docs/protocol/mokly-public-closure.md:52-56`. It
    needs a file that no module imports and no stylesheet transform reports,
    with no hidden or dependency segment in its path. A Markdown document
    renders such a link as plain text. The URL must resolve from the route
    of each rendered document, and Mokly does not serve Storybook
    `staticDirs`. So a component that several documents share, or a story
    that must also work in Storybook, can still need the import of D.
  - [file-loader-token-wording.md](./file-loader-token-wording.md): the same
    guide paragraphs. The branch applied its guide part on 2026-12-01.
  - [generated-asset-type-table.md](./generated-asset-type-table.md): the
    same extension list in `asset-imports.ts`. D changes the role of `.txt`
    in that list.
- **Recommendation:** D. It gives `.txt` the delivery that the project's own
  Vite build gives, and it keeps the rule that the Vite setup replaces the
  loader settings.
- **Action:** ask the user, because D changes the protocol decision that
  leaves `.txt` out of the asset types, and no recorded user decision covers
  that change.
