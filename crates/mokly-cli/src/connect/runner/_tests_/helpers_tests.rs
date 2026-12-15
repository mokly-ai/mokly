//! Check the hidden argument dispatch against the registered helper commands
//! and the `gh` helper.

use std::ffi::{OsStr, OsString};
use std::os::unix::ffi::OsStrExt;

use super::{Helper, helper_commands};

#[test]
fn connect_parses_only_the_registered_helper_arguments() {
    let helpers = helper_commands("/bin/mokly".into());
    let invocation = |arguments: &[String]| {
        [helpers.program().as_os_str().to_owned()]
            .into_iter()
            .chain(arguments.iter().map(OsString::from))
            .collect::<Vec<_>>()
    };
    let mut mcp = invocation(helpers.mcp_args());
    assert_eq!(Helper::parse(&mcp), Some(Helper::Mcp));
    mcp.push("extra".into());
    assert_eq!(Helper::parse(&mcp), None);

    let mut git = invocation(helpers.git_credential_args());
    assert_eq!(Helper::parse(&git), None);
    git.push("get".into());
    assert_eq!(
        Helper::parse(&git),
        Some(Helper::GitCredential(OsStr::new("get")))
    );
    git.push("extra".into());
    assert_eq!(Helper::parse(&git), None);
    assert_eq!(
        Helper::parse(&["mokly".into(), "connect".into(), "--help".into()]),
        None
    );
}

#[test]
fn connect_parses_the_gh_helper_with_the_real_gh_and_the_callers_arguments_unchanged() {
    let invocation = |words: &[&OsStr]| {
        words
            .iter()
            .map(|word| word.to_os_string())
            .collect::<Vec<_>>()
    };
    let [mokly, connect, helper, gh, program] = [
        "/bin/mokly",
        "connect",
        "--runner-helper",
        "gh",
        "/usr/local/bin/gh",
    ]
    .map(OsStr::new);
    let caller = [
        OsStr::new("pr"),
        OsStr::new("create --title 'It''s \"done\"'"),
        OsStr::from_bytes(b"\xff"),
    ];

    let alone = invocation(&[mokly, connect, helper, gh, program]);
    assert_eq!(
        Helper::parse(&alone),
        Some(Helper::Gh {
            program,
            arguments: &[],
        })
    );
    let with_arguments =
        invocation(&[&[mokly, connect, helper, gh, program][..], &caller].concat());
    assert_eq!(
        Helper::parse(&with_arguments),
        Some(Helper::Gh {
            program,
            arguments: &caller.map(OsStr::to_os_string),
        })
    );
    for near_miss in [
        &[mokly, connect, helper, gh][..],
        &[mokly, connect, helper, OsStr::new("GH"), program],
        &[mokly, connect, helper, OsStr::new("gh-token"), program],
        &[mokly, connect, OsStr::new("--runner-helper=gh"), program],
        &[mokly, connect, gh, program],
        &[mokly, helper, gh, program],
        &[mokly, OsStr::new("mcp"), helper, gh, program],
    ] {
        assert_eq!(Helper::parse(&invocation(near_miss)), None, "{near_miss:?}");
    }
}
