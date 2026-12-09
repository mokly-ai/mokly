//! Host path-component rules for Git names.

use super::is_native_name;

#[test]
fn native_name_matches_the_host_component_rules() {
    #[cfg(windows)]
    let platform_cases = [
        (r"report\2026.screen.html", false),
        ("c:2026.screen.html", false),
        ("a:", false),
    ];
    #[cfg(not(windows))]
    let platform_cases = [
        (r"report\2026.screen.html", true),
        ("c:2026.screen.html", true),
        ("a:", true),
    ];

    for (name, expected) in [
        ("home.screen.html", true),
        ("report:2026.screen.html", true),
    ]
    .into_iter()
    .chain(platform_cases)
    {
        assert_eq!(is_native_name(name), expected, "{name:?}");
    }
}
