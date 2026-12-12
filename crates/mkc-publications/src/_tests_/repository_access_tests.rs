//! The repository access rule and the cause of each of its refusals.

use mkc_domain::ids::OrganizationId;
use mkc_store_interface::github_installation::{GitHubInstallationsMock, Installation};
use mkc_store_interface::github_repository::{GitHubRepositoriesMock, Repository};
use mkc_store_interface::project::ProjectsMock;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::build_eligibility::{RepositoryRefusal, repository_access_or_refusal};

use super::build_fixtures::{PROJECT, REPOSITORY, installation, project, repository};

/// The rule's reads: the project when `linked` is absent, the link when `installed` is absent,
/// and the installation otherwise.
fn rule(linked: Option<Option<Repository>>, installed: Option<Option<Installation>>) -> Unimock {
    let read_project = ProjectsMock::project
        .some_call(matching!(&PROJECT))
        .returns(Ok(Some(project())));
    let Some(linked) = linked else {
        return Unimock::new(
            ProjectsMock::project
                .some_call(matching!(&PROJECT))
                .returns(Ok(None)),
        );
    };
    let read_link = GitHubRepositoriesMock::github_project_repository
        .some_call(matching!(&PROJECT))
        .returns(Ok(linked));
    let Some(installed) = installed else {
        return Unimock::new((read_project, read_link));
    };
    let read_installation = GitHubInstallationsMock::github_installation
        .some_call(matching!((id) if *id == repository().installation_id))
        .returns(Ok(installed));
    Unimock::new((read_project, read_link, read_installation))
}

#[test]
fn each_refusal_of_the_repository_access_rule_names_its_cause() {
    let selected = Some(Some(repository()));
    let other_workspace = Some(OrganizationId(Uuid::from_u128(99)));
    let cases = [
        ("no project", None, None, RepositoryRefusal::NoRepository),
        ("no link", Some(None), None, RepositoryRefusal::NoRepository),
        (
            "not selected",
            Some(Some(Repository {
                active: false,
                ..repository()
            })),
            None,
            RepositoryRefusal::RepositoryNotSelected,
        ),
        (
            "no installation",
            selected.clone(),
            Some(None),
            RepositoryRefusal::InstallationMissing,
        ),
        (
            "suspended",
            selected.clone(),
            Some(Some(Installation {
                active: false,
                connected: false,
                ..installation()
            })),
            RepositoryRefusal::InstallationSuspended,
        ),
        (
            "disconnected",
            selected.clone(),
            Some(Some(Installation {
                connected: false,
                organization_id: None,
                ..installation()
            })),
            RepositoryRefusal::InstallationDisconnected,
        ),
        (
            "elsewhere",
            selected,
            Some(Some(Installation {
                organization_id: other_workspace,
                ..installation()
            })),
            RepositoryRefusal::InstallationElsewhere,
        ),
    ];
    for (name, linked, installed, cause) in cases {
        let mut queries = rule(linked, installed);
        let outcome = repository_access_or_refusal(&mut queries, PROJECT).unwrap();
        assert_eq!(outcome.err(), Some(cause), "{name}");
    }
}

#[test]
fn the_rule_grants_a_selected_repository_on_a_connected_installation_of_the_workspace() {
    let mut queries = rule(Some(Some(repository())), Some(Some(installation())));
    let granted = repository_access_or_refusal(&mut queries, PROJECT)
        .unwrap()
        .map(|access| {
            (
                access.project.id,
                access.repository.id,
                access.installation.id,
            )
        });
    assert_eq!(
        granted,
        Ok((PROJECT, REPOSITORY, repository().installation_id))
    );
}
