# Mockup Catalogues

This contract defines the two mockup catalogues of the repository: the root
catalogue of every product design and the example catalogue of Mokly's demo
screens. The [repository layout](./repository-layout.md) defines the
repository and the license of each of their paths.

The root `mokly.config.json` is the one catalogue of every product design. It
has two [parts](./mokly-configuration-parts.md): the cloud part, whose base
folder is `docs/mockups/`, and the design part, whose base folder is
`docs/design/`. The design part puts the design mockups of the local `@mokly/viewer` in the
Viewer design folder, such as `viewer-design/canvas/overview`. The cloud part
puts its cloud views at the top of the tree, with no Design or Product folder. [Mockup tooling](./cloud/mockup-tooling.md)
defines the configuration, commands, and scope of each cloud check.
`npm run mockups:serve` serves the catalogue for design work.

The example catalogue under `examples/basic/` holds only the demo screens.
Mokly's product tests use the example catalogue, not the root configuration.
The design mockups have no tests. A component that a design mockup renders has
its tests with its package.

Decision: one catalogue with a part for each product, so that one Browse shows
every product design. [Configuration parts](./mokly-configuration-parts.md#shapes)
gives the rejected shapes. Decision: the design mockups have their own folder
and no configuration of their own. Keeping them in the example catalogue and
giving them their own configuration were rejected, because the root
configuration would then copy their setup. Decision: the root catalogue holds
only product designs, so the demo screens stay out of it. A third part for the
demo screens was rejected, because it would copy the example setup.

Decision: Mokly's product tests use the example catalogue, because the root
catalogue holds only product designs. One configuration with a flag that
selects a part for the tests was rejected. Decision: tests
check the components that a mockup uses, not the mockup, so the design mockups
have no tests. Tests that build the whole root configuration, a `--part` flag,
and a small test configuration that copies the design setup were rejected.
Decision: the cloud mockups keep their tests, because their app parity tests
keep the app in step with its mockups. Deleting their content tests, with or
without moving the app and component tests, and moving their content rules
into the `--strict` build were rejected.

## Related Docs

- [Repository layout](./repository-layout.md)
- [Configuration parts](./mokly-configuration-parts.md)
- [Mockup tooling](./cloud/mockup-tooling.md)
