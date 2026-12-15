# Changelog

<!-- x-release-please-start-version -->
Shared release version: 0.29.0
<!-- x-release-please-end -->

## Unreleased

### Bug Fixes

* **viewer:** preserve the `.mbk-body` and `.mbk-details-body` selectors while scoping embedded styles, apply shell-root layout rules, and keep search usable beside compact host slots

## [0.6.0](https://github.com/mokly-ai/mokly/compare/viewer-v0.5.0...viewer-v0.6.0) (2026-10-12)


### ⚠ BREAKING CHANGES

* Entry `dependencies`, component `ownedDependencies` and `review.sharedImpact` have no effect. Mokly warns and ignores them, and a `--strict` command fails on these warnings. Delete them, and declare component CSS with the component's `stylesheets` field.
* Generated output uses manifest v10, catalogue read model v6 and review result v7. Rebuild and commit `mokly-generated/` output that 0.14.0 or earlier wrote, and regenerate exports. A comparison base that 0.14.0 or earlier built shows Changes as unavailable until the base includes this version. Hosts that embed the viewer need `@mokly/viewer` 0.6.0 to read catalogues from this release.
* Rename `ManifestV9`, `ReviewResultV6` and `ScreenReviewV6` to `ManifestV10`, `ReviewResultV7` and `ScreenReviewV7`. `MoklyVersionError.boundary` can now be `"review"`.

### Features

* classify each changed CSS rule by the elements that it matches ([#179](https://github.com/mokly-ai/mokly-cloud/issues/179)) ([34e4bb0](https://github.com/mokly-ai/mokly-cloud/commit/34e4bb0324c5e22e98f21120a800e2a165481d34))
* declare component CSS with the `stylesheets` field ([#179](https://github.com/mokly-ai/mokly-cloud/issues/179)) ([34e4bb0](https://github.com/mokly-ai/mokly-cloud/commit/34e4bb0324c5e22e98f21120a800e2a165481d34))
* move generated output to manifest v10, catalogue read model v6 and review result v7 ([#179](https://github.com/mokly-ai/mokly-cloud/issues/179)) ([34e4bb0](https://github.com/mokly-ai/mokly-cloud/commit/34e4bb0324c5e22e98f21120a800e2a165481d34))
* remove source-path evidence inputs ([#179](https://github.com/mokly-ai/mokly-cloud/issues/179)) ([34e4bb0](https://github.com/mokly-ai/mokly-cloud/commit/34e4bb0324c5e22e98f21120a800e2a165481d34))
* rename the versioned manifest and review types ([#179](https://github.com/mokly-ai/mokly-cloud/issues/179)) ([34e4bb0](https://github.com/mokly-ai/mokly-cloud/commit/34e4bb0324c5e22e98f21120a800e2a165481d34))

## [0.5.0](https://github.com/mokly-ai/mokly/compare/viewer-v0.4.0...viewer-v0.5.0) (2026-10-08)


### ⚠ BREAKING CHANGES

* Use mokly-viewer/ and generations/, ownership v3 and upload v2. Older services reject publication with the documented version error until their receiver and viewer are updated.
* file-path identity and Markdown documents ([#131](https://github.com/mokly-ai/mokly-cloud/issues/131))
* Path identity removes id, navPath, entries and entriesDir. Use roots and file-derived paths. Rebuild manifest v8 and consume read model v4, review result v5, disclosure storage v4 and /view/<path>/ URLs. Earlier formats, URLs, ids, disclosure keys and configuration are not read or translated. The release note documents manual migration only.

### Features

* file-path identity and Markdown documents ([#131](https://github.com/mokly-ai/mokly-cloud/issues/131)) ([c4138a0](https://github.com/mokly-ai/mokly-cloud/commit/c4138a0b9578448d81ce2a2868bd7ec47f5a88c6))
* simplify generated output and delivery ([#156](https://github.com/mokly-ai/mokly-cloud/issues/156)) ([b39d89a](https://github.com/mokly-ai/mokly-cloud/commit/b39d89a48b4013c331ac0d20072b1ffb9136c1af))
* **viewer:** add route-scoped shell bootstraps ([#120](https://github.com/mokly-ai/mokly-cloud/issues/120)) ([b2c82c1](https://github.com/mokly-ai/mokly-cloud/commit/b2c82c1591c91f2550a66c464833b1f864bdab07))


### Bug Fixes

* **export:** read only specifiers in scripts ([c4138a0](https://github.com/mokly-ai/mokly-cloud/commit/c4138a0b9578448d81ce2a2868bd7ec47f5a88c6))
* prevent output write and frame usage races ([#129](https://github.com/mokly-ai/mokly-cloud/issues/129)) ([800fe9f](https://github.com/mokly-ai/mokly-cloud/commit/800fe9f88a0173429b25baa1bcf41ed9e59b2256))
* **viewer:** keep stacked narrow frames reachable ([c4138a0](https://github.com/mokly-ai/mokly-cloud/commit/c4138a0b9578448d81ce2a2868bd7ec47f5a88c6))


### Documentation

* present moves in the guides and contracts ([c4138a0](https://github.com/mokly-ai/mokly-cloud/commit/c4138a0b9578448d81ce2a2868bd7ec47f5a88c6))

## [0.4.0](https://github.com/mokly-ai/mokly/compare/viewer-v0.3.0...viewer-v0.4.0) (2026-09-30)


### ⚠ BREAKING CHANGES

* defineCollection, collection, and the collection types are removed; place entries with navPath or nested folder(). Generated manifests are schema v6 and the public catalogue read model is v2 (folder nodes, navPath, no collections or ancestors). Rebuild generated output after upgrading.

### Features

* add co-located entries and screen variants ([ce3da27](https://github.com/mokly-ai/mokly-cloud/commit/ce3da27f2c5d9d9c8e7fbb4faf1b9cac5b167a33))
* **design:** add the disabled and validation roles ([d4228f9](https://github.com/mokly-ai/mokly-cloud/commit/d4228f90b97b2698a1b6bed53ddbdf446d4750c8))
* replace collections with navigation paths ([#123](https://github.com/mokly-ai/mokly-cloud/issues/123)) ([b4314fe](https://github.com/mokly-ai/mokly-cloud/commit/b4314fec74ea931862a8ab2afab69d560040396a))
* **viewer:** add Auto/Light/Dark appearance ([#96](https://github.com/mokly-ai/mokly-cloud/issues/96)) ([d4228f9](https://github.com/mokly-ai/mokly-cloud/commit/d4228f90b97b2698a1b6bed53ddbdf446d4750c8))
* **viewer:** adopt the mokly-cloud logo ([#119](https://github.com/mokly-ai/mokly-cloud/issues/119)) ([3699c56](https://github.com/mokly-ai/mokly-cloud/commit/3699c56619fd9450a001547ffc7e92b9f8536fba))
* **viewer:** align comparison pane scrolling ([#121](https://github.com/mokly-ai/mokly-cloud/issues/121)) ([d71b03b](https://github.com/mokly-ai/mokly-cloud/commit/d71b03b7dc40710ef8b187beb6a25ea7a07d6fda))


### Bug Fixes

* align screen variants and history ([#115](https://github.com/mokly-ai/mokly-cloud/issues/115)) ([2ec4d83](https://github.com/mokly-ai/mokly-cloud/commit/2ec4d837df2c2fdbd74453b5844a36bd9b4272bf))
* **viewer:** resolve effective views ([#112](https://github.com/mokly-ai/mokly-cloud/issues/112)) ([d665d06](https://github.com/mokly-ai/mokly-cloud/commit/d665d066388a1e21efc0016f32536909e040acdd))

## [0.3.0](https://github.com/mokly-ai/mokly/compare/viewer-v0.2.0...viewer-v0.3.0) (2026-09-22)


### Features

* show previous versions of removed pages and screens ([#98](https://github.com/mokly-ai/mokly-cloud/issues/98)) ([a177abd](https://github.com/mokly-ai/mokly-cloud/commit/a177abd22da825576a11c7d102232c71b7d83f32))
* **viewer:** hydrate the shared Browse shell ([#95](https://github.com/mokly-ai/mokly-cloud/issues/95)) ([b5c9f07](https://github.com/mokly-ai/mokly-cloud/commit/b5c9f07dc70290c990f9608fc0d75e58188a50b5))
* **viewer:** present removed previews as viewer-owned documents ([#104](https://github.com/mokly-ai/mokly-cloud/issues/104)) ([f23c376](https://github.com/mokly-ai/mokly-cloud/commit/f23c376966343a226a8b7e76aee32a784cf08fa4))


### Bug Fixes

* **shell:** match inspector divider to nav divider ([#90](https://github.com/mokly-ai/mokly-cloud/issues/90)) ([9bd6f20](https://github.com/mokly-ai/mokly-cloud/commit/9bd6f20ab10cc8fb403de68359de59dd82d94141))
* **viewer:** authenticate frame document handoffs ([#99](https://github.com/mokly-ai/mokly-cloud/issues/99)) ([b95ad47](https://github.com/mokly-ai/mokly-cloud/commit/b95ad472c04768e777bc8f2d3b0555380f0e8f61))
* **viewer:** repair embedded stylesheet layout ([#103](https://github.com/mokly-ai/mokly-cloud/issues/103)) ([dde661c](https://github.com/mokly-ai/mokly-cloud/commit/dde661c7695773170e8c86ee1960bf9e4eab144c))

## [0.2.0](https://github.com/mokly-ai/mokly/compare/viewer-v0.1.0...viewer-v0.2.0) (2026-09-17)


### Features

* **viewer:** add comment anchoring primitives ([#84](https://github.com/mokly-ai/mokly-cloud/issues/84)) ([adac9e1](https://github.com/mokly-ai/mokly-cloud/commit/adac9e1d56549a5ba164bf90508a93fd59d34e44))

## 0.1.0 (2026-09-17)


### Features

* add @mokly/viewer embeddable viewer package ([#76](https://github.com/mokly-ai/mokly-cloud/issues/76)) ([d7b0ac3](https://github.com/mokly-ai/mokly-cloud/commit/d7b0ac356b9397caf1db4e8c88add161da8c0f1b))


### Bug Fixes

* **release:** pin viewer initial version ([#78](https://github.com/mokly-ai/mokly-cloud/issues/78)) ([65feea8](https://github.com/mokly-ai/mokly-cloud/commit/65feea88c876ee79a5bd1feef16705caa66eebbc))

## Changelog

Release notes are maintained by release-please. The first viewer release is 0.1.0.
