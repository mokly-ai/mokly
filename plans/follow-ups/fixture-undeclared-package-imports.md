# Compiled fixtures import undeclared packages

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`,
  Milestone 38 review round 2 of `plans/storybook-support.md`: finding 505,
  its option D, the wider fix, with the two new problems of its check.
- **Location:**
  - The imports of `@radix-ui/react-slot`:
    `tests/sidecar_story_content_slots.test.ts:14` and `:31`,
    `tests/sidecar_story_component_content.test.ts:107`, and
    `tests/fixtures/sidecar/story-component-content.ts:36` and `:104`.
  - The import of `lodash`: `tests/sidecar_vite_folder_graph_aliases.test.ts:244`.
  - The links to the whole root `node_modules`:
    `tests/fixtures/vite/support.ts:51`, `tests/helpers/mokly_serve.ts:37`,
    `tests/sidecar_storybook_preview_reuse.test.ts:25`, and
    `tests/storybook_base_dependencies.test.ts:22`.
  - The package root of the test sidecar, `tests/helpers/sidecar.ts:110`,
    which the sidecar reads at `packages/mokly/src/sidecar/resolution.ts:9`.
  - The model, the `install` function at
    `tests/fixtures/storybook_framework.ts:109-120`.
- **Reason:** The recommended option D makes the fixture harnesses fail each
  undeclared import, which adds a check for a class of defects that only the
  user can approve.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Compiled fixture:** a test source that the sidecar or Vite compiles and
    evaluates as catalogue code, in a temporary fixture project or in place
    under `tests/fixtures/`.
  - **Hoisting:** npm's default install layout. It puts a dependency of a
    dependency into the root `node_modules`, so any module of the checkout
    can import it.
- **Background:**
  - The fixture harnesses link the whole root `node_modules` into each
    temporary project, at the four links of the **Location**. On the esbuild
    path, the test sidecar gives the repository root as a package root, at
    `tests/helpers/sidecar.ts:110`.
  - Some tests compile fixtures in place. `tests/sidecar_storybook.test.ts:25`
    bundles `tests/fixtures/sidecar/{directory}`, and
    `tests/helpers/storybook_setup.ts:18` and
    `tests/sidecar_methods.test.ts:243` do the same. A module there resolves
    from the checkout, so its lookup reaches the root `node_modules`.
  - So a compiled fixture can import each package that npm hoists, also one
    that no manifest of the repository declares. Every install uses `npm ci`
    in the default hoisted layout, and the repository has no `.npmrc`.
  - The `install` function of `tests/fixtures/storybook_framework.ts`
    copies one installed package into a fixture and links only the
    dependencies that its manifest declares.
  - The repository layout rule says that Mokly never depends on the cloud, at
    `docs/protocol/repository-layout.md:112`.
  - On 2026-12-01 the branch removed an earlier case. The identity fixture,
    `tests/fixtures/sidecar/story-component-identity.ts`, imported
    `hoist-non-react-statics`, which no manifest declares, and now checks the
    static fields with `Object.getOwnPropertyDescriptors`.
- **Problem:**
  - Five imports in three test files load `@radix-ui/react-slot` 1.5.0. No
    manifest declares it. npm installs it only as a dependency of other
    packages, which the cloud app `packages/app` brings in through
    `expo-router`.
  - One compiled fixture loads `lodash` 4.18.1. No manifest declares it. npm
    installs it only for the build tools of the desktop shell
    `packages/desktop`, through `electron-builder`.
  - Compiled fixtures also load `storybook/test` and `next/font`, also two
    fixtures that a test compiles in place:
    `tests/fixtures/sidecar/storybook-template/Button.stories.tsx:2` and
    `tests/fixtures/sidecar/story-args.stories.tsx:3`. No manifest declares
    `storybook` or `next` directly. npm installs them as peer dependencies of
    `@storybook/nextjs-vite`, which the root `package.json` declares.
  - This comes from a read of the imports and of `package-lock.json`. Nobody
    ran the tests without these packages.
- **Impact if no action:** An update that drops `expo-router` from the cloud
  app, or that changes the build tools of the desktop shell, can break Mokly
  tests during bundling. The Mokly tests then depend on the cloud, which the
  repository layout rule forbids for Mokly packages.
- **Root question:** How do compiled fixtures import only the packages that a
  manifest of the repository declares, so that an update of an unrelated
  dependency cannot break them?
- **Options:** The letters follow the options of the review finding that
  found this class.
  - **A.** Replace each undeclared import. Write the needed part in the
    fixture, or import a package that a manifest declares. Cost: the content
    slot tests then no longer check the interplay with Radix's own
    `Slottable`, and a new fixture can import another undeclared package.
    Effort: Small.
  - **B.** Declare `@radix-ui/react-slot` and `lodash` as root development
    dependencies, at the versions of the lockfile. Cost: two root development
    dependencies that only tests use, and a new fixture can still import
    another undeclared package. Effort: Small.
  - **C.** Give each compiled fixture its own package manifest, and resolve
    its imports against an installation of those packages. Cost: the fixture
    either links its packages from the root install, where a package can be
    present only because another package needs it, or it runs its own
    install, which needs the registry and time. Effort: Medium.
  - **D.** Change the shared fixture harnesses so that compiled fixtures get
    only the packages that the root manifest and the workspace manifests
    declare:
    - Replace each link to the whole root `node_modules` with links to those
      packages, as the `install` function of
      `tests/fixtures/storybook_framework.ts` does for one package.
    - Point the esbuild package root of the test sidecar at the temporary
      project.
    - Compile each fixture that a test compiles in place from a temporary
      copy too, because a lookup from the checkout reaches the root
      `node_modules`.
    - Then declare or replace each import that fails, with A or B: the two
      packages above, `storybook`, and `next`.
    - Cost: an undeclared import then fails its test, which is a new check
      for a class of defects.
    - Effort: Medium.
- **Left out:**
  - An import from a path inside the install of another dependency, such as
    the private `@emotion/react/_isolated-hnrs` entry: it ties the fixture to
    that dependency's install layout.
  - A scan of fixture sources for bare imports: it is a lint, which needs
    the user's approval too, and D finds the same imports when the fixture
    resolves them.
  - Another install layout for the whole workspace: it changes how every
    developer installs, to fix a test harness.
- **Wider fix:** D. Each compiled fixture, also one that a test compiles in
  place, can then resolve only declared packages, so an undeclared import
  fails in the test that adds it.
- **Previous examples:** The identity fixture imported
  `hoist-non-react-statics` until commit `99f357de7` replaced the import on
  2026-12-01.
- **Related:**
  - [factory-binding-original-identity.md](./factory-binding-original-identity.md):
    a weak link, the same fixture. Its tests add the static fields in a copy
    to the identity fixture. They must read the copy with built-in
    descriptor reads, not with the undeclared `hoist-non-react-statics` that
    the earlier case of this item removed.
  - [storybook-renderer-defaults-composition.md](./storybook-renderer-defaults-composition.md):
    options that interact, the same `storybook/test` import. Its option A
    keeps `storybook` external on the esbuild path, so each compiled fixture
    then loads `storybook/test` from the installed packages. Under D here,
    those are only the declared packages, so D must declare `storybook`
    first, or that change fails the fixtures.
  - [vite-output-two-checkouts.md](./vite-output-two-checkouts.md): options
    that interact, the same harness. That item relies on `consumer` in
    `tests/helpers/mokly_serve.ts:16-50`, which links the whole workspace
    `node_modules` at line 37. D here replaces that link.
- **Recommendation:** D. It stops each compiled fixture from depending on a
  package that only another project of the repository brings in. B is the
  smallest fix for the two known imports. B needs no answer on its own, but
  under D each failing import still needs A or B, so that choice waits for
  the same answer.
- **Action:** ask the user, because D makes each undeclared import fail its
  test, and a new check for a class of defects needs the user's approval.
