# @mokly/native-linux-arm64-gnu

This package carries the Mokly binary for `linux-arm64-gnu`. Install
`@mokly/mokly` to use the CLI. Its shim selects this package and requires the
exact same version.

The binary under `bin/` is build output. It is not committed. From the
workspace root, `cargo xtask build-native` builds and installs the host binary.
The release matrix supplies the binary for each other target.

`THIRD-PARTY-NOTICES` gives the license notices of the agent runner and of
libgit2 with its bundled code, which the binary embeds.

See the [release contract](../../docs/protocol/npm-release.md).
