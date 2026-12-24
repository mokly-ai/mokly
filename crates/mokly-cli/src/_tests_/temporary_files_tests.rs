//! The choice of the `tempfile` default for each kind of `TMPDIR` value.

use std::ffi::OsStr;
use std::path::PathBuf;

use super::default_override;

#[test]
fn a_tmpdir_that_is_not_absolute_overrides_the_tempfile_default() {
    for (tmpdir, expected) in [
        (Some(""), Some(PathBuf::from("/unset-root"))),
        (Some("tmp"), Some(PathBuf::from("/unset-root"))),
        (None, None),
        (Some("/custom-temp"), None),
    ] {
        assert_eq!(
            default_override(tmpdir.map(OsStr::new), || PathBuf::from("/unset-root")),
            expected,
            "TMPDIR={tmpdir:?}"
        );
    }
}
