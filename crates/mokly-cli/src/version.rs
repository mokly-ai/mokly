//! The public package owns the native executable version.

use std::fmt;

use crate::redaction::Computed;

/// Version embedded from packages/mokly/package.json by the build script.
#[cfg(not(feature = "placeholder-version"))]
pub const VERSION: &str = env!("MOKLY_VERSION");

/// Fixed version of the contract fixture build, so that no release number
/// reaches a fixture byte. A build without debug assertions, such as each
/// release build, refuses the feature.
#[cfg(feature = "placeholder-version")]
pub const VERSION: &str = "0.0.0";

#[cfg(all(feature = "placeholder-version", not(debug_assertions)))]
compile_error!("the placeholder-version feature is only for the debug build of the fixtures");

/// The version of this binary, [`VERSION`], as a computed part of a terminal
/// line, such as the output of `mokly --version`.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct MoklyVersion;

impl fmt::Display for MoklyVersion {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(VERSION)
    }
}

/// The text is [`VERSION`]. `env!` compiles it into the binary from the
/// `version` of `packages/mokly/package.json`, which the build script reads
/// at build time, so no runtime text reaches it.
impl Computed for MoklyVersion {}
