# React 18 projects cannot install the package

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`: a new problem outside the scope that the check of finding 401 found. An offline npm probe of the same day confirmed it.
- **Location:** `packages/mokly/package.json:50-65`, the peer declarations. `packages/viewer/package.json:32` and `packages/ui/package.json:225-228`, the required React peers of the viewer and the UI package. `scripts/release/manifest.mjs:9`, the `PEERS` constant, which the release checks of the viewer at line 31, of the UI package at line 89, and of `@mokly/mokly` at lines 232-237 use. `packages/mokly/src/sidecar/bundle-recipe.ts:141-145`, where the sidecar reads the React version. `docs/protocol/mokly-package.md:23-25`, the peer rule. `docs/guides/start/install.md:16-18`.
- **Reason:** The React peers are on `origin/main` before this branch, so the problem is outside the scope of its review. Options B and C change the peer rule that `docs/protocol/mokly-package.md` states, and no recorded user decision covers that change.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Optional peer:** an npm peer dependency that `peerDependenciesMeta`
    marks as optional. The project can leave it out, but npm still checks
    its range when the project has it.
  - **`ERESOLVE`:** the npm error code for a dependency tree that npm cannot
    build. `npm install` then stops and installs nothing.
- **Background:**
  - The install guide says that an HTML-only catalogue needs neither React
    nor React DOM, at `docs/guides/start/install.md:16-18`. React screens and
    components need React and React DOM 19 or newer.
  - The package protocol requires the peers `react` and `react-dom` with the
    range `>=19.0.0`, needed only for React screens and components, at
    `docs/protocol/mokly-package.md:23-25`. It says that an HTML-only
    catalogue runs without them.
  - `packages/mokly/package.json:50-61` declares both peers as optional with
    that range. The release check requires exactly these peers, through the
    `PEERS` constant at `scripts/release/manifest.mjs:9` and the check at
    lines 232-237.
  - `@mokly/mokly` depends on the exact `@mokly/viewer` version, which
    depends on `@mokly/ui`. Both declare the same two peers as required
    ones, and the release checks at lines 31 and 89 require that too.
  - Mokly has no run-time check of the React version. The sidecar already
    reads the React version for its recipe, at `bundle-recipe.ts:141-145`,
    but no message names the React range.
  - The review of the branch found the same conflict for the new optional
    `vite` peer `^8.1.6`, and the user decides that case on its own. One
    option of that case declares every optional peer with the range `*`,
    React included. No follow-up item records that case.
- **Problem:**
  - In a project that has React 18, `npm install --save-dev @mokly/mokly`
    stops with `ERESOLVE`. An offline probe on 2026-12-01 with npm 11.19.1
    on Node 24.22.1 installed a package with the same peers into a project
    with `react` and `react-dom` 18.3.1. npm reported
    `Could not resolve dependency: peerOptional react@">=19.0.0" from @mokly/mokly`.
  - The probe steps: pack stand-in packages `react` and `react-dom` 18.3.1
    with `npm pack`, and a stand-in `@mokly/mokly` whose `peerDependencies`
    and `peerDependenciesMeta` copy `packages/mokly/package.json`. In a new
    project that depends on the two React tarballs, run
    `npm install --save-dev {mokly tarball} --offline --ignore-scripts`.
  - A second probe gave the stand-in `@mokly/mokly` the range `*` for its own
    optional peers, and a dependency on a stand-in `@mokly/viewer` with the
    required `>=19.0.0` peers. The install then passed with
    `npm warn ERESOLVE overriding peer dependency`, and React stayed at
    18.3.1.
- **Impact if no action:** A project on React 18 cannot install Mokly for an
  HTML-only catalogue, which the install guide promises. The author must use
  `--legacy-peer-deps`, which turns off the peer checks of the whole
  project.
- **Root question:** How does `@mokly/mokly` publish the React range of its
  React rendering, so that npm does not apply that range to a project that
  renders no React screen?
- **Options:**
  - **A.** Keep the peers, and state the conflict in the install guide. A
    project on React 18 installs with an npm `overrides` entry for Mokly's
    peers, or it upgrades React first. Cost: each such author first meets
    `ERESOLVE`, and pnpm and Yarn need their own settings. Effort: Small.
  - **B.** Declare `react` and `react-dom` as optional peers with the range
    `*` in `@mokly/mokly`:
    - Keep `>=19.0.0` as a range in code, beside the read of the React
      version at `bundle-recipe.ts:141-145`. Name it in a message when a
      React screen renders with an older React. That message is a new
      failure, so it needs the user too.
    - Update the check of `@mokly/mokly` at `manifest.mjs:232-237`, the peer
      rule of `mokly-package.md:23-25`, and the install guide. The checks of
      the viewer and the UI package keep their required peers.
    - The required peers of the viewer and the UI package then give only a
      warning, as the second probe showed.
    - Effort: Medium.
  - **C.** Move React rendering into its own opt-in package with the React
    peers, so that `@mokly/mokly` has none. It adds a package and a release
    path. Effort: Large.
- **Left out:**
  - Tell every author to use `--legacy-peer-deps`. It turns off the peer
    checks of the whole project.
  - Drop the React peers with no range in code. B is better on every point,
    because it keeps a clear signal for a React screen on an old React.
  - Support React 18 for React screens. It fails the goal of this item, and
    no test covers React 18.
- **Wider fix:** B, applied to every optional peer of the package. One rule
  then keeps npm from applying the range of an optional feature to every
  project.
- **Previous examples:** The same review found the same conflict for the
  optional `vite` peer, at `packages/mokly/package.json:53`, which the
  release check requires at `scripts/release/manifest.mjs:232`. npm then
  stopped with `ERESOLVE` in a project on Vite 7.3.1.
- **Related:**
  - [vite-version-range-ci.md](./vite-version-range-ci.md): the same peer
    declarations and the same release check. Its answer ties the floor test
    of Vite to the peer range `^8.1.6`. If the wider fix here gives `vite`
    the range `*`, that floor test must read the range from code.
  - [docs-landing-installs-react-for-everyone.md](./docs-landing-installs-react-for-everyone.md):
    a weak link. It decides the install steps of the docs landing, which
    must agree with the install guide that A and B change.
  - [storybook-release-new-project-smoke.md](./storybook-release-new-project-smoke.md):
    the same file, the optional peer ranges of `packages/mokly/package.json`.
    Its post-merge run installs the released package in a new Storybook
    project and records each peer conflict, such as `ERESOLVE`.
- **Recommendation:** B. It restores the install that the guide promises, and
  it keeps a clear message for a React screen on an old React. C best
  protects the separation over time.
- **Action:** ask the user, because B changes the peer rule of
  `docs/protocol/mokly-package.md`, adds a new message for an old React, and
  no recorded user decision covers either change.
