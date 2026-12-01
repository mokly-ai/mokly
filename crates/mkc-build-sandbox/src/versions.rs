//! Installed CLI minimum for upload envelope 3 and catalogue index 10.

use semver::Version;

/// First release that produces upload envelope 3 with catalogue index 10.
pub const MIN_MOKLY_VERSION: &str = "0.24.0";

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
