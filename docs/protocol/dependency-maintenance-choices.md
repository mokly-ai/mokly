# Dependency Maintenance Choices

Status: Follow-up work remains in the Wrangler dependency claim item (`plans/follow-ups/dependency-security-wrangler-claim.md`).

These are the reviewed exceptions, overrides, exact pins, and holds that later
dependency updates must respect. The
[update policy](./dependency-security.md#update-policy) says when an entry is
needed and how to write it.

- `wrangler` 4.164.0 is an exact development pin for preview deployment, the
  Cloudflare local static-host checks, the cloud site, and the cloud origin
  router. It resolves prerelease Miniflare `5.20261117.0-beta`, which pins
  `undici` 7.30.1 and `ws` 8.21.0. `@cloudflare/vitest-plugin` 1.8.4 pins the
  same Wrangler. Update the pin in a reviewed tooling change after static URL,
  header, preview cleanup, origin-router tests, and live dependency-audit
  checks pass. A `ws` 8.23.4 override scoped to `miniflare` fixes
  GHSA-37g9-w4hg-h9qr, GHSA-rx28-c24h-x234, and GHSA-w7p6-25gg-jppr until
  Miniflare accepts `ws` 8.23.2 or newer.

- `semver` 7.8.6 is an override scoped to the `~7.7.3` edges of
  `app-builder-lib` and `electron-updater`. Both declare `semver` `~7.7.3`, in
  every release up to `app-builder-lib` 26.18.1 and `electron-updater`
  6.8.12. No `semver` 7.7 release fixes GHSA-rfgr-cjwv-66j6, and 7.8.6 is the
  first 7.x release that does. The version key keeps the `semver` 5 and 6
  installs under `app-builder-lib` on their declared lines. Remove the
  override when both parents accept `semver` 7.8.6 or newer.

- `glob` 15.0.20 is an override scoped to
  `@joshwooding/vite-plugin-react-docgen-typescript`. `@storybook/react-vite`
  brings that package into the Storybook test fixtures as a development
  dependency. The package declares `glob` `^13.0.1`, which
  GHSA-qxr8-q827-836c and GHSA-ph72-6qx5-m2gq affect. No `glob` 13 or 14
  release fixes the second one, and 15.0.5 is the first release that fixes
  both. The package calls only `globSync`, which `glob` 15 keeps. Remove the
  override when the package accepts a fixed `glob` release.

- `glob` 13.0.7 serves `@expo/config-plugins`, `@expo/config`,
  `@expo/fingerprint`, `@expo/metro-config`, and `@expo/cli` in Expo SDK 56.
  All of them declare `glob` `^13.0.0`. Private-app exceptions through
  `packages/app` cover GHSA-qxr8-q827-836c, GHSA-ph72-6qx5-m2gq, and
  GHSA-w4g8-mp59-hhc3 at the five locations. Remove the records with the move
  to Expo SDK 58.

- Hoisted `glob` 7.2.3 serves `rimraf`, `code-suggester`, and `@electron/asar`
  under `app-builder-lib`. All three use the `glob` 7 callback API, which
  `glob` 14 removed. No current advisory affects `glob` 7.2.3, so this
  location needs no exception. An override to `glob` 14 was rejected because
  it breaks these parents.

- Hoisted `plist` 3.1.0 serves `app-builder-lib`, `@electron/osx-sign`,
  `@electron/universal`, and Expo's `simple-plist`. No current advisory affects
  `plist` 3.1.0, so this location needs no exception. An override to `plist` 5
  was rejected because `plist` 5 is ESM only and every parent requires
  `plist` 3.

- Hoisted `minimatch` 10.2.6 serves Expo fingerprinting, the Expo `glob` 13
  copies, `app-builder-lib`, and `eslint-plugin-import-x` 4.17.1. None of them
  accepts `minimatch` 11, and no `minimatch` 10 release fixes
  GHSA-g3hv-75wg-m249 or GHSA-c859-jr93-m5j4. Private-app exceptions cover both
  advisories at this location. Remove these records only after every affected
  parent accepts a fixed release or the vulnerable install disappears.

- `tar` 7.5.24 is the exact development pin that packs the contract fixtures.
  `app-builder-lib` and `node-gyp` share it and accept only `tar` 7, so
  private-app exceptions through `packages/desktop` cover the advisories that
  only `tar` 8 fixes. `node-gyp` 13.2.0 accepts `tar` 8, but
  `@electron/rebuild` 4.2.1 holds `node-gyp` on 12, and only the
  `app-builder-lib` 27 prerelease accepts `tar` 8. Move to `tar` 8 when both
  parents accept it in a stable release.

- `expo` 56.0.21 and its SDK 56 packages stay on SDK 56. SDK 58 drops the
  `query-string`, `glob` 13, and Zod 3 copies that the Expo private-app
  exceptions cover, but it needs React Native 0.88, and every `@firna/ui`
  release, including 5.3.0, accepts only React Native below 0.86. SDK 57 needs
  React Native 0.86. Move to SDK 58 after `@firna/ui` accepts its React Native
  line, in a reviewed change that also respects the `react-native-reanimated`
  and `react-native-svg` holds below. `@expo/fingerprint` 0.22.0 in SDK 58
  still uses `minimatch` 10, so the hoisted `minimatch` records stay until it
  accepts a fixed release.

- `css-what` 6.2.2 serves `css-select` 5 under `react-native-svg` in the cloud
  app, and `css-what` 7.0.0 serves `css-select` 6 under `svgo` in the site.
  Only the ESM-only `css-what` 8.1.0 fixes GHSA-4x64-245j-54h4,
  GHSA-2xp8-p559-r942, and GHSA-9j36-46c5-8qff, and neither parent accepts it.
  Private-app exceptions through `packages/app` and `apps/site` cover both
  locations. An override to `css-what` 8 was rejected because `css-select` 5
  loads it with `require`. Remove the records when both parents accept a
  fixed release or the installs disappear.

- Hoisted `domutils` 3.2.2 serves both `css-select` copies of the entry above.
  Six advisories of 2026-12-22 affect it: GHSA-42h4-gpjh-8xhf,
  GHSA-67qx-9g9r-35qr, GHSA-qx47-vpjg-465w, GHSA-f3vc-4w2g-4762,
  GHSA-5pwf-qwq7-cwxj, and GHSA-pvqx-4ghw-x6gp. The first fixed release is
  4.1.0, which is ESM only, and neither parent accepts it. `react-native-svg`
  and `svgo` give `css-select` their own adapter, so the affected functions do
  not run. Private-app exceptions through `packages/app` cover the location. An
  override to `domutils` 4 was rejected, because `css-select` 5 loads it with
  `require`. Remove the records with the `css-what` records.

- `release-please` 17.6.0 is an exact development pin. The repository's
  release configuration checks use its real manifest parser, changelog
  writer, workspace plugin, and version updaters. Update the pin with the workflow action and schema in a reviewed
  tooling change. It is not a runtime dependency of any published package.

- `vite-floor` 8.1.7 is an exact development alias of `vite`. Its version is
  the floor of the [supported Vite range](./mokly-vite-adapter.md#loading-vite)
  that Mokly names in its messages. The Vite-dependent adapter tests run a
  second time against the alias. Vite 8.1.7 is the earliest Vite 8 release with
  no known advisory. It fixes GHSA-p4f5-76q4-ffq7, which affects 8.1.6. Raise
  the alias pin and the floor together. When a later advisory reaches the pinned
  floor, the daily and release audits fail, and the pin and the floor must move
  to a patched release. Decision: a floor of Vite 8.0.0 was rejected, because
  its advisories fail the audit and no reviewed exception can cover an aliased
  package.

- `@storybook/builder-vite`, `@storybook/nextjs-vite`, and
  `@storybook/react-vite` 10.6.2 are exact development pins, and the lockfile
  installs `storybook` 10.6.2. That release is the floor of `^10.6.2`, the
  tested Storybook range that Mokly's messages name, and a test fails when the
  installed `storybook` release differs from that floor. Raise the pins, the
  locked release, and the floor of the range together. Decision: the tests
  run the floor of the Vite and Storybook ranges from the workspace lockfile,
  so a declared floor cannot drift from the tested release, and CI needs no
  new job.

- `react-native-reanimated` 4.3.4 stays on its 4.3 line through a tilde range.
  Releases 4.4 through 4.6 each need a newer `react-native-worklets` line (0.9
  through 0.12), which the root `^0.8.3` range excludes. Move to one of them
  only in a reviewed change that also moves `react-native-worklets` to the
  matching line. Release 4.7 needs React Native 0.86 through 0.88 and
  `react-native-worklets` 0.13, but every `@firna/ui` release, including
  0.15.0 and 4.0.0, accepts only React Native below 0.86. Move to 4.7 only
  after `@firna/ui` accepts React Native 0.86, in a reviewed change that also
  moves `react-native-worklets` to 0.13.
- `react-native-svg` 15.15.5 stays on its 15.15 line through a tilde range.
  Release 15.16.0 imports `TurboModuleRegistry` from `react-native`, which
  `react-native-web` does not export, so Serve and `build` cannot bundle the
  example catalogue through its `react-native` alias. Move to a later release
  only after one works with that alias, in a reviewed change that runs a
  strict build of the example catalogue and `npm run package:smoke`.
- `@playwright/test` 1.61.1 stays locked. Playwright 1.62 and later exit with
  status 1 when a reporter event write fails, where 1.61 exits with status 0.
  Move Playwright only in a reviewed change that checks how the browser
  suite's report records a failed reporter.
