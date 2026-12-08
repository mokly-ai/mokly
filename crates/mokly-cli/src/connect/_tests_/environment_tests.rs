//! Check the separators and the forms of the child search variables.

use std::ffi::OsStr;

use super::{SEARCH_PATHS, absolute_entries};

#[test]
fn child_search_variables_keep_only_their_absolute_entries() {
    let cases = [
        (
            "PATH",
            "relative::/absolute/one:/absolute/two",
            Some("/absolute/one:/absolute/two"),
        ),
        (
            "LD_LIBRARY_PATH",
            "relative;/absolute/one:/absolute/two",
            Some("/absolute/one:/absolute/two"),
        ),
        (
            "LD_LIBRARY_PATH",
            "/lib/one;relative:/lib/two",
            Some("/lib/one:/lib/two"),
        ),
        (
            "LD_PRELOAD",
            "relative /absolute/one:/absolute/two",
            Some("/absolute/one:/absolute/two"),
        ),
        (
            "LD_AUDIT",
            "relative:/absolute/one:/absolute/two",
            Some("/absolute/one:/absolute/two"),
        ),
        (
            "DYLD_LIBRARY_PATH",
            "relative:/absolute/one:/absolute/two",
            Some("/absolute/one:/absolute/two"),
        ),
        (
            "DYLD_FRAMEWORK_PATH",
            "relative:/absolute/one:/absolute/two",
            Some("/absolute/one:/absolute/two"),
        ),
        (
            "DYLD_FALLBACK_LIBRARY_PATH",
            "relative:/absolute/one:/absolute/two",
            Some("/absolute/one:/absolute/two"),
        ),
        (
            "DYLD_FALLBACK_FRAMEWORK_PATH",
            "relative:/absolute/one:/absolute/two",
            Some("/absolute/one:/absolute/two"),
        ),
        (
            "DYLD_VERSIONED_LIBRARY_PATH",
            "relative:/absolute/one:/absolute/two",
            Some("/absolute/one:/absolute/two"),
        ),
        (
            "DYLD_VERSIONED_FRAMEWORK_PATH",
            "relative:/absolute/one:/absolute/two",
            Some("/absolute/one:/absolute/two"),
        ),
        (
            "DYLD_INSERT_LIBRARIES",
            "relative:/absolute/one:/absolute/two",
            Some("/absolute/one:/absolute/two"),
        ),
        (
            "PYTHONPATH",
            "relative:/absolute/one:/absolute/two",
            Some("/absolute/one:/absolute/two"),
        ),
        (
            "NODE_PATH",
            "relative:/absolute/one:/absolute/two",
            Some("/absolute/one:/absolute/two"),
        ),
        (
            "PYTHONHOME",
            "relative:/absolute/one:/absolute/two",
            Some("/absolute/one:/absolute/two"),
        ),
        (
            "PYTHONUSERBASE",
            "/absolute/userbase",
            Some("/absolute/userbase"),
        ),
        ("PYTHONUSERBASE", "relative", None),
        (
            "GCONV_PATH",
            "relative:/absolute/one:/absolute/two",
            Some("/absolute/one:/absolute/two"),
        ),
        ("BASH_ENV", "/absolute/file", Some("/absolute/file")),
        ("BASH_ENV", "relative", None),
        ("BASH_ENV", "/$(./x)", None),
        ("BASH_ENV", "/`./x`", None),
        ("BASH_ENV", "/${HOME}/x", None),
    ];
    for (name, value, expected) in cases {
        let actual = SEARCH_PATHS
            .iter()
            .find(|(search_name, _)| *search_name == name)
            .and_then(|(_, form)| absolute_entries(OsStr::new(value), *form))
            .map(|value| value.to_string_lossy().into_owned());
        assert_eq!(actual.as_deref(), expected, "case {name}: {value:?}");
    }
}
