# Upgrade Conductive past the rationale removal

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-10, from the post-merge task of the plan of branch `calummoore/feature-purpose-rcvb`, which removes the entry `rationale` field.
- **Location:** None. The work is in the repository `Firna-AI/conductive`.
- **Reason:** The task needs a published Mokly release without the `rationale` field, which exists only after the branch `calummoore/feature-purpose-rcvb` merges and a release ships.

- **Terms:**
  - **Conductive:** the repository `Firna-AI/conductive`. Its mockup catalogue under `docs/mockups/src/entries` builds with Mokly, from the root `mokly.config.json`.
  - **`removed-field`:** the Mokly build warning for a field that Mokly no longer reads. For `rationale`, the build prints `[mokly/warning] entry "{path}": rationale was removed. Move its text into the description.` For a component entry, the line starts `[mokly/warning] component "{path}":` instead.
  - **Strict build:** `mokly build --strict`. It fails with `build-invalid` when it counts a build warning, and it counts `removed-field`.
- **Background:**
  - On 2026-12-09 the user chose to remove the entry `rationale` field from Mokly and to move each useful reason into the description. The Browse tab showed the field under headings such as "Why this screen".
  - After that change, an entry or a screen variant that still declares `rationale` builds, with one `removed-field` warning. A component variant with `rationale` fails with `unknown field rationale`. The TypeScript authoring types of `@mokly/mokly` no longer have `rationale`. `docs/guides/start/upgrade.md` in this repository gives the migration step.
  - Mokly 0.27.0, the latest release on 2026-12-10, still has the field.
  - Conductive pins `"@mokly/mokly": "0.26.0"` in its root `package.json`. There, `npm run mockups:build` runs `mokly build --strict`, and `npm run mockups:check` runs `npm run mockups:typecheck` (`tsc -p docs/mockups/tsconfig.json`) and then `npm run mockups:build`. `npm run check:static` runs `npm run mockups:check`.
  - On 2026-12-10, 448 files under `docs/mockups/src` on the Conductive `main` held the word `rationale`.
  - The Conductive pull request https://github.com/Firna-AI/conductive/pull/736, "docs(mockups): move each useful rationale into its description", on the branch `calummoore/move-mockup-rationale-into-descriptions-psci`, removes every `rationale` from the Conductive mockups. It was open on 2026-12-10.
- **Task:**
  1. Wait until https://github.com/Firna-AI/conductive/pull/736 merges. If it closes without a merge, move each useful reason into its description and delete each `rationale` in Conductive first.
  2. In Conductive, upgrade `@mokly/mokly` from 0.26.0 to the first Mokly release whose changelog names the removal of the entry `rationale` field. The changelog is the root `CHANGELOG.md` of this repository, which Release Please writes. `packages/mokly/CHANGELOG.md` holds the same text for the npm package. Its "⚠ BREAKING CHANGES" lists of each release from 0.27.0 to the target name the changes that need work.
  3. Apply the matching sections of `docs/guides/start/upgrade.md`. The guide is ordered by topic, not by release, and names no release numbers. Map each breaking change of the changelog to the section that names it, such as "Update your authoring" at lines 106-110 for the `rationale` removal. To find the release of a section, run `git log --reverse --format=%h -S '{a line of the section}' -- docs/guides/start/upgrade.md` and take the first commit. Then run `git tag --contains {commit} --list 'v*' --sort=v:refname`: the first tag is the release. For example, the heading "Upgrade to catalogue index 10" gives `v0.25.0`.
  4. Run `npm run mockups:check`, which runs `tsc` and then the strict build. Check that it exits 0. `tsc` fails on a leftover `rationale` in a JavaScript definition, because the authoring types no longer have the field. Check that `npm run mockups:build` prints no `removed-field` warning and no `unknown field rationale` error.
  5. For each warning or error, move the useful reason into the description, delete the field, and build again.
- **Impact if no action:** Conductive stays on Mokly 0.26.0 and misses later fixes. A later upgrade must handle this removal together with other changes.
- **Needs:** The merge of https://github.com/Firna-AI/conductive/pull/736, a published Mokly release without the field, and write access to `Firna-AI/conductive`.
- **Done when:** The Conductive `main` pins a Mokly release without the `rationale` field, `npm run mockups:check` there exits 0, and `npm run mockups:build` there exits 0 with no `removed-field` warning.
- **Related:**
  - [strict-build-counts-removed-field.md](./strict-build-counts-removed-field.md): its answer decides whether a leftover `rationale` fails this strict build. Under its option B, no warning shows, so step 4 must also search the mockups for `rationale`. This task does not wait for it.
