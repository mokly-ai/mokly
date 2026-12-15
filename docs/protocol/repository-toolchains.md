# Repository Toolchains

This contract pins the tools that build and test the public paths, and the
check that holds the pin files to the pins. The tools of the private paths,
such as Terraform and Helm, are pinned on the private Repository layout page
(`docs/protocol/cloud/repository-layout.md#pinned-toolchains`).

## Pinned Toolchains

| Tool          | Version | Pin                                                                                                                       |
| ------------- | ------- | ------------------------------------------------------------------------------------------------------------------------- |
| Rust          | 1.98.1  | `rust-toolchain.toml` (`channel = "1.98.1"`, components `rustfmt`, `clippy`)                                              |
| Node          | 24.21.0 | `.nvmrc`; `engines.node` in `apps/site` is `>=24.21.0 <25`; the root range includes it                                    |
| npm           | 11.21.0 | `packageManager = "npm@11.21.0"` in the root `package.json`                                                               |
| tar           | 7.5.24  | Fixture packer in `package.json` `devDependencies` and the npm lockfile                                                   |
| cargo-nextest | 0.9.152 | `.config/nextest.toml` `nextest-version.required`; the `cargo-nextest@` installs of `ci.yml` and `blacksmith-testbox.yml` |

CI installs these tools at exactly these versions; local development should
match them. The table is the source of truth; update the matching pin files in
the same change.

## Pin Check

The `toolchain-pins` suite of `cargo xtask check` rejects a disagreement
between a row, its pin files, and the installed tool: `rustc`, `node`, `npm`,
and `cargo nextest`. A missing row, or a tool with more than one row, fails
the suite. The suite needs no private path. The private pin suite checks the
private rows and the private npm projects against the Node pin of this page.

Decision: the public pins live on a public page, so that the public
repository checks its own tools. Reading them from the private page was
rejected, because no public path reads a private path.

## Related Docs

- [Repository layout](./repository-layout.md)
- [CI verification](./ci-verification.md#cloud-suites)
- [xtask guide](../../xtask/README.md)
