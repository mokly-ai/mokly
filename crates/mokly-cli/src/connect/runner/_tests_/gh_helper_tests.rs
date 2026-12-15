//! The `gh` helper gives the real `gh` the token of the turn or a value that is
//! no credential, never an inherited login, with the caller's arguments.

use std::collections::BTreeMap;
use std::ffi::{OsStr, OsString};

use runner_core::protocol::sensitive::SensitiveString;

use super::{NO_GITHUB_TOKEN, command};

#[test]
fn gh_gets_the_turn_token_or_a_value_that_is_no_credential_and_no_inherited_login() {
    assert_ne!(
        NO_GITHUB_TOKEN, "",
        "gh reads an empty token variable as unset, and then a saved login"
    );
    let program = OsStr::new("/usr/local/bin/gh");
    let arguments = [
        OsString::from("pr"),
        OsString::from("create --title 'It''s done'"),
    ];
    for (case, token, expected_token) in [
        ("no turn", None, NO_GITHUB_TOKEN),
        (
            "turn token",
            Some("fixture-github-token"),
            "fixture-github-token",
        ),
        ("empty token", Some(""), NO_GITHUB_TOKEN),
        (
            "token with a space",
            Some("fixture github-token"),
            NO_GITHUB_TOKEN,
        ),
        (
            "token with a line feed",
            Some("fixture-github-token\n"),
            NO_GITHUB_TOKEN,
        ),
        (
            "token that is not ASCII",
            Some("fixture-github-tokén"),
            NO_GITHUB_TOKEN,
        ),
    ] {
        let token = token.map(SensitiveString::new);
        let command = command(program, &arguments, token.as_ref());
        let environment: BTreeMap<_, _> = command.get_envs().collect();
        let expected = BTreeMap::from([
            (
                OsStr::new("GH_ENTERPRISE_TOKEN"),
                Some(OsStr::new(NO_GITHUB_TOKEN)),
            ),
            (OsStr::new("GH_TOKEN"), Some(OsStr::new(expected_token))),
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
