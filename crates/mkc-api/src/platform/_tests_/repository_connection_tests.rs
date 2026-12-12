//! The project read reports whether Mokly can use the project's repository.

use std::sync::Arc;

use mkc_domain::values::Role;
use mkc_store_interface::github_installation::{GitHubInstallationsMock, Installation};
use mkc_store_interface::github_repository::{GitHubRepositoriesMock, Repository};
use mkc_store_interface::grant::GrantsMock;
use mkc_store_interface::member::MembersMock;
use mkc_store_interface::organization::OrganizationsMock;
use mkc_store_interface::project::ProjectsMock;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::action::Action;
use crate::payload::Payload;
use crate::platform::execution::Command;
use crate::views::projects::ProjectView;

use super::support::{PROJECT, execution, installation, member, project, repository, workspace};

/// The owner's read of the project whose link reads as `repository` and
/// `installation`, in a deployment that configures builds or not.
fn read(
    repository: Option<Repository>,
    installation: Option<Installation>,
    builds_configured: bool,
) -> ProjectView {
    let action = Action::Project(PROJECT);
    let mut command = execution(&action);
    command.builds_configured = builds_configured;
    let mut queries = Unimock::new((
        ProjectsMock::project
            .each_call(matching!(_))
            .answers(&|_, _| Ok(Some(project()))),
        MembersMock::members
            .each_call(matching!(_))
            .answers(&|_, _| Ok(vec![member(Role::Owner)])),
        GrantsMock::grants
            .each_call(matching!(_))
            .answers(&|_, _| Ok(Vec::new())),
        OrganizationsMock::organization
            .each_call(matching!(_))
            .answers(&|_, _| Ok(Some(workspace()))),
        GitHubRepositoriesMock::github_project_repository
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| Ok(repository.clone()))),
        GitHubInstallationsMock::github_installation
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| Ok(installation.clone()))),
    ))
    .no_verify_in_drop();
    match command.execute(&mut queries).unwrap().payload {
        Payload::Project(view) => view,
        other => panic!("not a project: {other:?}"),
    }
}

#[test]
fn the_repository_is_connected_only_while_the_access_rule_holds() {
    let inactive = Repository {
        active: false,
        ..repository()
    };
    let suspended = Installation {
        active: false,
        ..installation()
    };
    let disconnected = Installation {
        connected: false,
        ..installation()
    };
    let elsewhere = Installation {
        organization_id: Some(Uuid::from_u128(99).into()),
        ..installation()
    };
    let cases = [
        (
            "an active link on a connected installation",
            Some(repository()),
            Some(installation()),
            true,
        ),
        ("no link", None, None, false),
        (
            "an inactive repository",
            Some(inactive),
            Some(installation()),
            false,
        ),
        (
            "a suspended installation",
            Some(repository()),
            Some(suspended),
            false,
        ),
        (
            "a disconnected installation",
            Some(repository()),
            Some(disconnected),
            false,
        ),
        (
            "an installation of another workspace",
            Some(repository()),
            Some(elsewhere),
            false,
        ),
    ];
    for (case, repository, installation, connected) in cases {
        let view = read(repository, installation, true);

        assert_eq!(
            (view.repository_connected, view.builds_available),
            (connected, connected),
            "{case}"
        );
    }
}

#[test]
fn a_deployment_without_builds_keeps_the_repository_connected() {
    let view = read(Some(repository()), Some(installation()), false);

    assert_eq!(
        (view.repository_connected, view.builds_available),
        (true, false)
    );
}
