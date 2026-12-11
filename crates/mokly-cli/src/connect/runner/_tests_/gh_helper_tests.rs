//! The `gh` helper removes each inherited GitHub login and gives the real
//! `gh` only a turn token that it can use, with the caller's arguments.

use std::collections::BTreeMap;
use std::ffi::{OsStr, OsString};

use runner_core::protocol::sensitive::SensitiveString;

use super::command;

#[test]
fn gh_gets_only_a_visible_turn_token_and_no_inherited_github_login() {
    let program = OsStr::new("/usr/local/bin/gh");
    let arguments = [
        OsString::from("pr"),
        OsString::from("create --title 'It''s done'"),
    ];
    for (case, token, expected_token) in [
        ("no turn", None, None),
        (
            "turn token",
            Some("fixture-github-token"),
            Some("fixture-github-token"),
        ),
        ("empty token", Some(""), None),
        ("token with a space", Some("fixture github-token"), None),
        (
            "token with a line feed",
            Some("fixture-github-token\n"),
            None,
        ),
        (
            "token that is not ASCII",
            Some("fixture-github-tokén"),
            None,
        ),
    ] {
        let token = token.map(SensitiveString::new);
        let command = command(program, &arguments, token.as_ref());
        let environment: BTreeMap<_, _> = command.get_envs().collect();
        let expected = BTreeMap::from([
            (OsStr::new("GH_ENTERPRISE_TOKEN"), None),
            (OsStr::new("GH_TOKEN"), expected_token.map(OsStr::new)),
            (OsStr::new("GITHUB_ENTERPRISE_TOKEN"), None),
            (OsStr::new("GITHUB_TOKEN"), None),
        ]);
        assert_eq!(environment, expected, "{case}");
        assert_eq!(command.get_program(), program, "{case}");
        assert_eq!(
            command.get_args().collect::<Vec<_>>(),
            ["pr", "create --title 'It''s done'"].map(OsStr::new),
            "{case}"
        );
    }
}
