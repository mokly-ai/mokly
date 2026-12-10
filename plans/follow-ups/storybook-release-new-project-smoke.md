# Released package untested on a new Storybook project

- **Severity:** Medium. **Effort:** Medium. **Confidence:** Medium. **Harder later:** Yes.
- **Kind:** Post-merge task.
- **Added:** 2026-12-02, from the post-merge tasks of the deleted Storybook
  support plan, `plans/storybook-support.md`, on the branch
  `calummoore/mokly-storybook-integration`.
- **Location:** None. The work runs in a new scratch project outside this
  repository.
- **Reason:** The task needs a published `@mokly/mokly` release that holds
  the Storybook support, which merged as #664 on 2026-12-03, and the
  configuration parts change, whose format the steps below use, and that
  release exists only after the branch `calummoore/mokly-config-parts-jx9q`
  merges into `main` and its release pull request merges.

- **Terms:**
  - **`react-vite` Storybook project:** a React project that Storybook's own
    setup command configures with the framework package
    `@storybook/react-vite`, which builds with Vite. Its `.storybook` folder
    holds `main.ts` and `preview.ts`. Its example stories files are
    `src/stories/Button.stories.ts`, `Header.stories.ts`, and
    `Page.stories.ts`, beside `Configure.mdx`.
  - **Part:** one product of a catalogue, with its own base folder, roots,
    and Storybook folder. A configuration without `parts` is one part, whose
    base folder is the folder of `mokly.config.json`. The user chose parts
    on 2026-12-03, option E, "parts as the unit of setup".
  - **Storybook folder:** the folder of a part that holds `main.*` and
    `preview.*`. A part names it with its `storybook` field, which sits at
    the top level of a configuration without `parts`. Without the field, the
    folder is `.storybook` in the part's base folder, when that folder
    exists. The user chose that default on 2026-12-04, answer A of the
    decision on the default Storybook folder of a part. Before the parts
    change, each root had its own `storybook` field.
    `docs/protocol/mokly-storybook.md`, section "Storybook Folders", holds
    the rule.
  - **Vite adapter:** Mokly's optional compile path. The top-level
    `compiler` field of `mokly.config.json` turns it on with `"vite"`, or
    with an object such as `{ "name": "vite" }`. Without the field, or with
    `"mokly"`, Mokly compiles with its own esbuild setup. The user chose the
    `compiler` field on 2026-12-06, answer B of the decision on a
    generic field for the compiler. It replaced the `vite` field, `true` or
    an object, with no alias. `docs/protocol/mokly-vite-adapter.md` and
    `docs/protocol/mokly-configuration-compiler.md` hold its rules.
  - **Serve, Browse, and Changes:** `mokly serve` serves the catalogue and
    watches its sources. Browse lists the entries. Changes compares the
    working tree with the merge base of `HEAD` and the base that `--base`
    names. A source edit that changes no rendered output lists no entry.
- **Background:**
  - Mokly reads each `*.stories.{ts,tsx,js,jsx}` file that a root matches as
    one component entry. The first included story is the parent page, and
    each other included story is a variant. Mokly runs no `play` function.
    The rules are in `docs/protocol/mokly-storybook.md` and the pages that it
    links, and in `docs/protocol/mokly-vite-adapter.md` and its continuation
    pages. The user guides are `docs/guides/authoring/storybook.md` and
    `docs/guides/authoring/vite.md`.
  - Before the merge, the branch `calummoore/mokly-storybook-integration`
    checked 13 Storybook patterns in new small
    projects. They installed archives that `npm pack --ignore-scripts` made
    from a local build: the CLI, the viewer, the UI, model, and frame
    packages, and the Linux x64 platform package. The run used Node 24.22.1,
    npm 11.19.1, Storybook 10.6.2, Vite 8.3.8, and React 19.2.3. It did not
    install from the npm registry, run the `prepack` scripts, or let npm
    choose the platform package.
  - The release workflow smoke-tests the packed archives with a minimal
    catalogue: `mokly --version`, `mokly build`, and `mokly serve`, as
    `docs/protocol/npm-release.md` says. No release check runs a Storybook
    project, the Vite adapter, Changes, or watched edits.
  - Mokly's tests run Storybook 10.6.2 and Vite 8.3.8, and they run the Vite
    adapter cases again at Vite 8.1.6. Mokly's messages name `^10.6.2` as
    the tested Storybook range. A new project installs the newest Storybook
    10 and Vite 8 releases, which no Mokly test ran.
  - `packages/mokly/package.json` declares React and React DOM `>=19.0.0` as
    optional peers. The optional `vite` peer uses `*`, as the user chose on
    2026-12-02 after a review found that the constrained peer stopped an
    esbuild project on Vite 7.3.1 with `ERESOLVE`. The Vite adapter names
    `^8.1.6` as its tested range. Read `packages/mokly/package.json` at the
    released version before the run.
  - A push to `main` creates or updates one release pull request. Its merge
    publishes ten packages at one version: `@mokly/mokly`, its five
    platform packages, `@mokly/ui`, `@mokly/model`, `@mokly/frame`, and
    `@mokly/viewer`, as `docs/protocol/npm-release.md` says. The CLI tags
    are `vX.Y.Z`, and the root `CHANGELOG.md` lists each release.
- **Task:**
  1. Find the first release that holds the configuration parts change: the
     first `v` tag that contains the merge commit of the branch
     `calummoore/mokly-config-parts-jx9q`,
     `git tag --contains {merge commit} --list "v*" --sort=version:refname`.
     Use it below as `{version}`. An earlier release with the Storybook
     support reads `roots[].storybook` and `vite`, and it rejects the
     configuration of step 4.
  2. In an empty folder outside this repository, run
     `npm create vite@latest smoke -- --template react-ts --no-interactive`,
     then `npm install` in `smoke`. Add Storybook 10 with
     `npm create storybook@10 -- --no-dev`, with the default answers, and
     decline the AI features. Record the create-vite and create-storybook
     versions and each prompt with its answer. Check that
     `.storybook/main.ts` names `@storybook/react-vite`, and record
     `npm ls storybook vite react`.
  3. Run `npm install --save-dev @mokly/mokly@{version}`. Record whether npm
     reports a peer conflict, the platform package that npm installs,
     `node --version`, and `npm --version`.
  4. Write `mokly.config.json` in `smoke` with
     `{ "storybook": ".storybook", "roots": [{}] }`, so that Mokly selects
     the stories files from the `stories` field of `.storybook/main.ts`. A
     root without `dir` needs a part that sets `storybook`. The default
     `.storybook` folder is not enough.
     Add `.context/` and `.mokly-export-reservations/` to `.gitignore`. Run
     `git init`, and commit every file.
  5. Without the Vite adapter, run
     `npx --no-install mokly build --no-changes --strict --out .context/site`.
     Check that it gives no warning and no error. Check that the three
     stories files give three entries, Button, Header, and Page, with five
     variants, and that `Configure.mdx` gives no entry. Check that the
     parent page of each entry renders its first story. Check that the
     Button documents link
     `static/mokly-generated/styles/src/stories/Button.stories.ts.css`, and
     that this file holds the `.storybook-button` rules.
  6. Run `npx --no-install mokly serve --base HEAD`, because the scratch
     project has no `origin/main`, the default base of Changes. Open Browse,
     each entry, and the Props tab of one story, and edit one prop. Edit
     `.storybook/preview.ts` and one stories file, and check that the
     affected previews reload. Then undo the edit of `.storybook/preview.ts`.
  7. Keep the edit of the stories file uncommitted. It must change a
     rendered value, such as an arg. Open Changes in the same Serve. Check
     that Changes lists that entry as changed, and no other entry. Then stop
     Serve and run `git checkout -- .`.
  8. Add `"compiler": "vite"` to `mokly.config.json`, commit it, and repeat
     steps 5 to 7.
  9. Add `src/lib/session.ts`, which exports `userName()` that returns
     `Ada`, and `src/lib/__mocks__/session.ts`, which exports the same
     `userName()` that returns `Mock`. Make `src/stories/Button.tsx` render
     `userName()` after its label. Add
     `sb.mock(import("../src/lib/session.ts"));`, with
     `import { sb } from "storybook/test";`, to `.storybook/preview.ts`, and
     commit. With the adapter, check that the Button documents show `Mock`.
     Then remove `"compiler": "vite"`. Check that
     `npx --no-install mokly build --no-changes --out .context/site` gives one
     `storybook-mock-without-vite` warning that names `.storybook/preview.ts`,
     and that the same build with `--strict` fails.
  10. Save the terminal output and notes under `.context/` of the scratch
      project. Record each failure as a new follow-up item in this
      repository, or fix it.
- **Impact if no action:** A defect that only a new Storybook project shows
  with the published packages reaches each project that adds Mokly. Examples
  are a peer conflict at install, a Storybook setup that the newest
  Storybook 10 or Vite 8 release breaks, and a Changes or watch defect. More
  projects adopt the release while the task waits.
- **Needs:** The npm release that holds the Storybook support and the
  configuration parts change, access to the
  npm registry, a Node release in the range
  `>=22.15.0 <23.0.0 || >=24.0.0 <24.14.0 || >=24.19.0` that
  `docs/protocol/mokly-package.md` gives, Git, and a browser for Serve.
- **Done when:** Build with `--strict`, Serve, Changes, and the mock check
  complete in a new `react-vite` Storybook project with and without the Vite
  adapter. A dated result names the Mokly release, the platform package, the
  Node and npm versions, the create-vite and create-storybook versions with
  each prompt and its answer, and the Storybook, Vite, and React releases.
  Each failure has a fix or its own follow-up item, and the user has the
  result.
- **Related:**
  - `plans/follow-ups/vite-version-range-ci.md` shares the cause: CI tests
    only Storybook 10.6.2, Vite 8.3.8, and the Vite floor 8.1.6. Its open
    options for the newest release of each range would automate a part of
    this run.
  - `plans/follow-ups/react-optional-peers-block-react-18.md` shares a file:
    the React peer ranges of `packages/mokly/package.json` can make npm
    stop with `ERESOLVE`. Step 3 records such a conflict.
  - `plans/follow-ups/bookfolio-catalogue-smoke.md` is the same kind of
    post-merge run. Both can run on one release.
  - [storybook-guide-passes-300-lines.md](./storybook-guide-passes-300-lines.md):
    a weak link, the same page, `docs/guides/authoring/storybook.md`. The
    **Background** here lists it among the user guides. That item splits the
    guide into pages by concept. A split adds the new pages to that list.
    Neither item waits for the other.

The source task is in the
[post-merge section of the Storybook support plan](https://github.com/mokly-ai/mokly/blob/5d195856cf1d1b30f7212b677b7c65c307c10c65/plans/storybook-support.md?plain=1#L6208).
