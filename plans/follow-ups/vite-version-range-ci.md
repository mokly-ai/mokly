# CI tests one Vite and one Storybook release

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-25, from round 1 of the implementation review of the
  branch `calummoore/storybook-track-d-finish-nkpi`, finding 40. Updated on
  2026-11-29 from round 1 of the implementation review of the branch
  `calummoore/storybook-track-h-storybook-setup-on-mc34`, finding 207 and its
  finding check. The update added the supported Storybook range, with two
  sentences outside the scope of that review that call the range tested.
- **Location:**
  - `packages/mokly/package.json:53`, `scripts/release/manifest.mjs:239`,
    `package-lock.json:26233-26234`, `.github/workflows/ci.yml:175-179`, and the section
    "Loading Vite" of `docs/protocol/mokly-vite-adapter.md`, for Vite.
  - `testedViteRange` in `packages/mokly/src/sidecar/load-storybook-main.ts`
    and `tests/sidecar_vite_version_ranges.test.ts`, the Vite floor check.
  - For Storybook, lines at commit `3d4b495db`:
    `packages/mokly/src/sidecar/load-storybook-main.ts:17`,
    `testedStorybookRange`, and `:51`, the failure message of a `main.*`
    read. `packages/mokly/src/sidecar/storybook-vite.ts:159`, the failure
    message of a Storybook setup load.
  - `docs/protocol/mokly-storybook-main.md:108-110`
    ([Failures](../../docs/protocol/mokly-storybook-main.md#failures): "When
    Storybook's loader fails on a `main.*` ...") and
    `docs/protocol/mokly-vite-adapter-storybook.md:45-47`
    ([Storybook's Merged Setup](../../docs/protocol/mokly-vite-adapter-storybook.md#storybooks-merged-setup):
    "The message names the folder and says ..."), which call the
    Storybook range tested.
  - `package.json:79-82` and `package-lock.json:24576-24577`, the Storybook
    packages of the workspace.
  - `tests/sidecar_vite_storybook.test.ts:172`, the render test of the
    `react-vite` and `nextjs-vite` frameworks.
- **Reason:** The newest end of each range needs the user's choice between
  a release smoke and a scheduled job.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Vite range:** The Vite versions that Mokly names as tested, `^8.1.6`,
    in `testedViteRange` of `packages/mokly/src/sidecar/load-storybook-main.ts`.
  - **Storybook range:** The Storybook versions that Mokly names as tested,
    `^10.6.2`, in `testedStorybookRange` of
    `packages/mokly/src/sidecar/load-storybook-main.ts`.
  - **Floor:** The oldest version of a range: Vite 8.1.6 for the Vite range,
    and Storybook 10.6.2 for the Storybook range.
  - **Newest end:** The newest published release inside a range.
  - **Release smoke:** The release check in
    `scripts/release/smoke_consumer.mjs` that installs the packed archives in
    a new consumer.
- **Background:**
  - Mokly ships no Vite. It loads the project's own Vite, because the
    plugins of the setup must run in that Vite. The section "Loading Vite" of
    `docs/protocol/mokly-vite-adapter.md` says that the optional peer has no
    version range. Mokly names the supported range in its Vite diagnostics.
  - An orchestrator design call of 2026-11-18 says that Mokly adds no version
    check. The protocol rejects a version check because it adds a new error.
  - CI installs Vite 8.3.8 from the one workspace lockfile, at
    `package-lock.json:26233-26234`. The runtime matrix of the viewer job, at
    `.github/workflows/ci.yml:175-179`, varies Node only. The release check at
    `scripts/release/manifest.mjs:239` requires the optional Vite peer to use
    `*`.
  - The guide `docs/guides/authoring/vite.md:17` tells users to install
    `vite@^8`, which gives the newest Vite 8. No workflow moves the lockfile
    past 8.3.8. The daily dependency audit updates only packages with
    advisories, so it does not move Vite.
  - The adapter uses `fetchModule` and `config.createResolver`. Vite 8.3.8
    marks them `@experimental` and `@deprecated`, at
    `node_modules/vite/dist/node/index.d.ts:3832` and line 3734.
  - `hook()` at `packages/mokly/src/sidecar/vite-css-hooks.ts:145` returns
    with no error, at line 152, when Vite lacks its internal `vite:css` or
    `vite:css-post` plugin. CSS Module elements then render without classes. So a version
    test must check the output, not only a compile.
  - The Node tests that install packages use `--offline`, as
    `tests/helpers/base_manager_tools.ts:74` shows. The repository already
    installs pnpm 11 and 12 through npm aliases in the one lockfile, at
    `package.json:107-108`.
  - The release smoke installs no Vite, at
    `scripts/release/smoke_consumer.mjs:26`.
  - On 2026-11-30 track H ran the floor tests at Vite 8.0.0, with the same
    output as at 8.3.8. The dependency audit then failed on the advisories of
    Vite 8.0.0. On 2026-12-01 the user chose Vite 8.1.6 as the floor and the
    alias `"vite-floor": "npm:vite@8.1.6"` for the floor tests. On 2026-12-02
    the user chose `*` for the optional peer and kept `^8.1.6` as the tested
    range. The floor test compares the installed `vite-floor` to the minimum
    of `testedViteRange`. The pin and the floor move together, as described in
    `docs/protocol/dependency-maintenance-choices.md`.
  - The user excluded a new CI job in a similar case for older Git. See
    `plans/follow-ups/older-git-compatibility-ci.md`.
  - Mokly also loads the project's own Storybook. Design call 13 of the
    Storybook work, made on 2026-11-06, says that Mokly loads `main.*` and
    Storybook's presets with Storybook's own loaders, that its CI tests a
    supported Storybook range, and that it adds no version check. The section
    "Failures" of `docs/protocol/mokly-storybook-main.md` states it.
  - `testedStorybookRange` at `load-storybook-main.ts:17` is `^10.6.2`. The
    failure message of a `main.*` read in `loadMain` and of a Storybook setup
    load, at `storybook-vite.ts:159`, give the installed Storybook version
    and then `(tested ^10.6.2)`.
  - `docs/protocol/mokly-storybook-main.md:108-110`
    ([Failures](../../docs/protocol/mokly-storybook-main.md#failures): "When
    Storybook's loader fails on a `main.*` ...") says that the message names
    "the Storybook range that Mokly's tests cover", with no version.
    `docs/protocol/mokly-vite-adapter-storybook.md:45-47`
    ([Storybook's Merged Setup](../../docs/protocol/mokly-vite-adapter-storybook.md#storybooks-merged-setup):
    "The message names the folder and says ...") calls `^10.6.2` the
    tested Storybook range.
  - `docs/protocol/mokly-storybook-main.md:111-113`
    ([Failures](../../docs/protocol/mokly-storybook-main.md#failures):
    "Decision: Mokly reads `main.*` with Storybook's own ...") rejects a version
    check,
    because it adds a new error. `docs/protocol/mokly-vite-adapter.md:54-55`
    rejects one for Vite in the same words.
    `docs/protocol/mokly-vite-adapter-storybook.md:46-49`
    ([Storybook's Merged Setup](../../docs/protocol/mokly-vite-adapter-storybook.md#storybooks-merged-setup):
    "When Storybook's preset loader fails, the message ...") rejects a new error
    for a folder whose Storybook setup does not load.
  - The workspace installs `@storybook/builder-vite`, `@storybook/nextjs-vite`,
    and `@storybook/react-vite` at exactly 10.6.2, and `@storybook/react` at
    `^10.6.2`, at `package.json:79-82`. The lockfile installs `storybook`
    10.6.2, at `package-lock.json:24576-24577`. So the tests run only the floor of
    the Storybook range.
  - The render test at `tests/sidecar_vite_storybook.test.ts:172` compiles a
    story with the `react-vite` framework and with the `nextjs-vite`
    framework, both on that one release.
  - On 2026-11-29 the branch `calummoore/storybook-track-h-storybook-setup-on-mc34`
    changed `docs/guides/authoring/storybook.md` to say that Mokly's tests use
    one Storybook 10.6 release. The guide test
    `tests/guides_versions.test.ts` allows no full version literal in a
    guide other than Mokly's own version, so a guide names no full Vite or
    Storybook version.
  - On 2026-12-01 the same branch moved the test of the newest end of each
    supported range from its plan into this item. The render test of the two
    frameworks is done. So this item holds the open work of testing the
    supported Storybook range in CI.
- **Problem:**
  - CI tests Vite 8.3.8, and it runs the config resolution, CSS transform,
    and recipe replay cases of the adapter again at the floor, Vite 8.1.6. No
    test runs a Vite 8 release that is newer than the lockfile.
  - CI tests only Storybook 10.6.2, the floor of the Storybook range. No test
    runs a newer Storybook 10 release, while two protocol pages and two error
    messages call the whole range tested.
- **Impact if no action:** Mokly can ship a release that installs with a
  declared supported Vite version and fails at compile time. A newer
  Storybook 10 release can break the load of `main.*` or of Storybook's
  setup, while the error message calls that version tested.
- **Root question:** How does Mokly keep each version range that it names,
  for Vite and for Storybook, equal to the versions that its tests run, at
  both ends of the range?
- **Options:**
  - **A.** Run the Vite compile and replay smoke tests against the declared
    floor in an isolated consumer fixture, inside the existing verification
    suite. Keep the current workspace run. For Storybook, the floor is the
    locked release today, so A adds a Storybook run only after the lockfile
    moves. Cost: the fixture needs an install of the floor release from the
    registry or a cache, nothing ties that release to the declared floor, and
    A does not test the newest end. Effort: Medium.
  - **B.** Limit each declared range to the versions that the project tests.
    Constrain the Vite peer in place of `*`, which reverses the user's choice
    of 2026-12-02. Update the range constant, the release check, and the
    published documentation together. This reduces consumer compatibility. A
    cap at the newest tested minor, such as `~8.3.0`, is a form of B. npm can then
    refuse an install with a peer conflict for each newer Vite 8. For
    Storybook, `testedStorybookRange` and the two messages then name the
    locked release in place of `^10.6.2`. The sentence at
    `docs/protocol/mokly-vite-adapter-storybook.md:46-48`
    ([Storybook's Merged Setup](../../docs/protocol/mokly-vite-adapter-storybook.md#storybooks-merged-setup):
    "When Storybook's preset loader fails, the message ...") names it too, and
    `docs/protocol/mokly-storybook-main.md:110` ([Failures](../../docs/protocol/mokly-storybook-main.md#failures): "Decision: Mokly reads `main.*` with Storybook's own ...") names a tested release in place of a
    range. Effort: Medium.
  - **C.** Add version profiles for the adapter integration suite. For
    Storybook, the profiles run the render test of the two frameworks with
    more Storybook releases, and the run reports the versions that it tests.
    This covers more adapter behaviour, but it adds a new CI gate. Effort:
    Large.
  - **D.** Test the floor through an npm alias in the workspace lockfile, as
    the repository does for pnpm 11 and 12:
    - Add a root development dependency such as
      `"vite-floor": "npm:vite@8.1.6"`.
    - Link it as `vite` in a per-test `node_modules`, as
      `tests/fixtures/vite_node_peers.ts` builds one.
    - Run these adapter tests a second time: config loading, the module
      runner, the CSS hooks, and the stylesheet resolver. Pick only tests
      whose result depends on Vite APIs or internals.
    - Check the output, not only a compile.
    - Add one assertion that ties the alias version to the floor of the
      tested Vite range.
    - For Storybook, the floor is the locked release today. The same helper
      can tie the floor of `testedStorybookRange` to the installed Storybook
      version, so that the floor cannot drift when the lockfile moves.
    - Cost: a second Vite and its Rolldown binary in the lockfile, and a
      longer viewer suite.
    - Risk: `@vitejs/plugin-react` imports `vite` from its real path and gets
      8.3.8. So a floor fixture must not link a third-party Vite plugin from
      the workspace.
    - Effort: Medium.
  - **E.** Add a Vite build and a Storybook render to the release smoke:
    - Install the declared floor in the smoke consumer, then the newest
      release of the range.
    - For each version, run `mokly build` with `"compiler": "vite"` on a
      fixture with a CSS Module and a stylesheet URL. The user chose the
      `compiler` field on 2026-12-06, in place of the `vite` field.
    - Check the class names and the asset route in the output.
    - Install the newest Storybook 10 release in the same consumer, and
      render the `react-vite` and `nextjs-vite` fixtures there.
    - This tests the packed package as a new user installs it.
    - Cost: it runs only at release time and needs the registry. A break
      blocks a release, not a pull request. It makes the release check
      stricter, so the user must approve it.
    - Effort: Medium.
  - **F.** Test the newest Vite 8 and the newest Storybook 10 on a schedule:
    - In the daily `dependency-audit.yml` workflow, install the newest
      release of the declared Vite range, and run the Vite adapter tests.
    - In the same workflow, run the render test of the two Storybook
      frameworks against the newest Storybook 10 release.
    - Report a failure in the existing dependency update pull request or in
      an issue.
    - This finds a break soon after Vite or Storybook publishes it, and it
      blocks no pull request.
    - Cost: it adds a scheduled job. The user excluded a new CI job in the
      similar Git case.
    - Effort: Medium.
- **Left out:**
  - Assert the version string of the workflow. It fails the goal, because it
    cannot detect a sidecar or loader regression. The `testing` skill also
    never tests workflow YAML literals.
  - Add a runtime version check. It verifies no version, and the protocol,
    the design call of 2026-11-18, and design call 13 reject it.
  - A one-time check at the Vite floor as the fix. It cannot catch a later
    change.
  - Drop the claim that CI tests the range, and keep the current support
    ranges. It fails the goal, because a release can still fail with a
    supported version.
  - Join Vite's ecosystem CI. It depends on the Vite team, and it tests
    unreleased Vite code, not the published range.
  - A `storybook` peer range in `@mokly/mokly`. It tests no version, and npm
    can refuse an install with a peer conflict.
- **Wider fix:** D, built as one range helper for the tested Vite range and the
  Storybook range. C prevents the class only if its profiles read the
  declared range and the registry at run time. As written, C uses fixed
  profiles. E or F still covers the newest end of each range.
- **Previous examples:** `plans/follow-ups/older-git-compatibility-ci.md`
  records a similar gap between the versions that users run and the
  versions in CI. Until 2026-11-29, the Storybook guide said that Mokly
  tests Storybook 10.6 and later 10.x releases.
- **Related:**
  - `plans/follow-ups/vite-setup-error-location.md`: its setup errors end
    with `Vite {version}; tested range {range}`, and this item decides
    whether that text is true. Its regression test must not hard-code the
    range.
  - The fixes of these items reason from the code of Vite 8.3.8, and some of
    their options hook Vite internals. Put their regressions in the floor
    run of D too:
    `plans/follow-ups/vite-sass-outside-root-reads.md`,
    `plans/follow-ups/vite-renderer-pruning-css-modules.md`,
    `plans/follow-ups/vite-composed-stylesheet-assets.md`,
    `plans/follow-ups/vite-nested-css-url-escapes.md`,
    `plans/follow-ups/vite-plugin-report-hook-order.md`, and
    `plans/follow-ups/vite-config-modules-own-url.md`.
  - `plans/follow-ups/nextjs-vite-config-root.md` and
    `plans/follow-ups/nextjs-vite-global-window.md`: their option C waits for
    a Storybook release that changes `vite-plugin-storybook-nextjs`, and for
    Mokly's tests to cover that release. This item decides how the tests
    cover a Storybook release.
  - [react-optional-peers-block-react-18.md](./react-optional-peers-block-react-18.md):
    the same peer declarations and release check. The optional Vite peer
    already uses `*`, and the floor test reads the tested range from code.
  - [storybook-release-new-project-smoke.md](./storybook-release-new-project-smoke.md):
    the same cause. Its post-merge run tries the published package with the
    newest Storybook 10 and Vite releases in a new project, which CI does not
    test. The options for the newest end here would automate a part of that
    run.
  - [storybook-guide-passes-300-lines.md](./storybook-guide-passes-300-lines.md):
    a weak link, the same page, `docs/guides/authoring/storybook.md`. The
    **Background** here names the guide for its sentence on the Storybook 10.6
    release, in the section "Use the Storybook Vite setup". That item splits the
    guide into pages by concept. Its option A moves that section to a new page,
    such as `authoring/storybook-setup.md`. Neither item waits for the other.
- **Design call:** D for the floor. The working agent of the branch that
  found this item chose it on 2026-11-25. It waits until after the merge,
  because it adds a second Vite to the lockfile. D adds no CI job and no
  gate, so it needs no answer. A branch can apply D before the user answers
  the question of the newest end. The Storybook range joined this item on
  2026-11-29. Its floor is the locked release, so only its newest end waits
  for the user.
- **Recommendation:** D for the floor, and E or F for the newest end of each
  range. D is A with an offline install path, output checks, no new CI job,
  and a declared floor that cannot drift from the tested floor. Only E or F
  runs a release that is newer than the lockfile. E stops a release that
  breaks, and F reports a break soon after a publish and blocks nothing.
- **Action:** ask the user, because no option for the newest end is clearly
  best: E makes the release check stricter, and F adds a scheduled job. The
  same answer applies to the Storybook range.
- **Answer:** On 2026-11-30 the user chose D for the floor of each range. Track
  H applies it. The Vite part of D is built with the floor 8.1.6 that the
  user chose on 2026-12-01. The newest end of each range still waits for the
  user, with options E and F.
- **Done when:** CI tests the newest release of the tested Vite range and of
  the tested Storybook range, as the answer for the newest end chooses. The
  status lines of `docs/protocol/mokly-vite-adapter.md`,
  `docs/protocol/mokly-vite-adapter-storybook.md`, and
  `docs/protocol/mokly-storybook-main.md` then no longer name this case.
