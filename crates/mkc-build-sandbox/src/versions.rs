//! Minimum release for selecting an installed CLI.

use semver::Version;

/// First release that produced index 10. Raise this when an index 11 release ships.
pub const MIN_MOKLY_VERSION: &str = "0.25.0";

pub(crate) fn supported(output: &[u8]) -> bool {
    let Ok(output) = str::from_utf8(output) else {
        return false;
    };
    let (Ok(version), Ok(minimum)) = (
        Version::parse(output.trim()),
        Version::parse(MIN_MOKLY_VERSION),
    ) else {
        return false;
    };
    !version.cmp_precedence(&minimum).is_lt()
}
