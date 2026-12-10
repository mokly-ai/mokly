//! Check the hidden argument dispatch against the registered helper commands.

use super::{Helper, helper_commands};

#[test]
fn connect_parses_only_the_registered_helper_arguments() {
    let helpers = helper_commands("/bin/mokly".into());
    let invocation = |arguments: &[String]| {
        [helpers.program().to_str().unwrap().to_owned()]
            .into_iter()
            .chain(arguments.iter().cloned())
            .collect::<Vec<_>>()
    };
    let mut mcp = invocation(helpers.mcp_args());
    assert_eq!(Helper::parse(&mcp), Some(Helper::Mcp));
    mcp.push("extra".into());
    assert_eq!(Helper::parse(&mcp), None);

    let mut git = invocation(helpers.git_credential_args());
    assert_eq!(Helper::parse(&git), None);
    git.push("get".into());
    assert_eq!(Helper::parse(&git), Some(Helper::GitCredential("get")));
    git.push("extra".into());
    assert_eq!(Helper::parse(&git), None);
    assert_eq!(
        Helper::parse(&["mokly".into(), "connect".into(), "--help".into()]),
        None
    );
}
