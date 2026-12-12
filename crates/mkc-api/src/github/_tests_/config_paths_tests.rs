//! Config path detection resolves its installation before any provider read,
//! and a tree past the response bound answers an incomplete empty list.

use std::sync::Arc;

use mkc_domain::values::Role;
use mkc_github_interface::error::Error;
use mkc_github_interface::repositories::{Branch, Commit, RepositoriesMock};
use mkc_store_interface::github_installation::{GitHubInstallationsMock, Installation};
use mkc_store_interface::github_repository::{GitHubRepositoriesMock, Repository};
use mkc_store_interface::github_state::AccountKind;
use mkc_store_interface::member::MembersMock;
use unimock::{MockFn, Unimock, matching};

use crate::error::ApiError;
use crate::github::service::GitHubIntegration;
use crate::github::views::ConfigPaths;

use super::support::{INSTALLATION, REPOSITORY, USER, WORKSPACE, member, now, read_service};

const HEAD: &str = "0123456789abcdef0123456789abcdef01234567";

fn repository() -> Repository {
    Repository {
        id: REPOSITORY,
        installation_id: INSTALLATION,
        github_id: 1_296_269,
        full_name: "octocat/Hello-World".into(),
        default_branch: "main".into(),
        private: true,
        active: true,
    }
}

fn installation() -> Installation {
    Installation {
        id: INSTALLATION,
        github_id: 1,
        app_id: 123,
        organization_id: Some(WORKSPACE),
        account_id: 1,
        account_name: "octocat".into(),
        account_kind: AccountKind::User,
        manage_url: "https://github.com/settings/installations/1".into(),
        active: true,
        connected: true,
        updated_at: now(),
    }
}

#[test]
fn an_unusable_installation_is_not_found_without_a_provider_read() {
    let mut suspended = installation();
    suspended.active = false;
    let mut disconnected = installation();
    disconnected.connected = false;
    let mut unbound = installation();
    unbound.organization_id = None;
    for (case, stored) in [
        ("missing", None),
        ("suspended", Some(suspended)),
        ("disconnected", Some(disconnected)),
        ("unbound", Some(unbound)),
    ] {
        let service = read_service(Unimock::new((
            GitHubRepositoriesMock::github_repository
                .some_call(matching!(&REPOSITORY))
                .returns(Ok(Some(repository()))),
            GitHubInstallationsMock::github_installation
                .some_call(matching!(&INSTALLATION))
                .returns(Ok(stored)),
        )));
        assert!(
            matches!(
                service.config_paths(USER, REPOSITORY),
                Err(ApiError::NotFound)
            ),
            "{case}"
        );
    }
}

#[test]
fn a_member_whose_tree_passes_the_response_bound_gets_an_incomplete_empty_list() {
    let mut service = read_service(Unimock::new((
        GitHubRepositoriesMock::github_repository
            .some_call(matching!(&REPOSITORY))
            .returns(Ok(Some(repository()))),
        GitHubInstallationsMock::github_installation
            .some_call(matching!(&INSTALLATION))
            .returns(Ok(Some(installation()))),
        MembersMock::members
            .some_call(matching!(&WORKSPACE))
            .returns(Ok(vec![member(Role::Member)])),
    )));
    service.repositories = Arc::new(Unimock::new((
        RepositoriesMock::branch
            .some_call(matching!(1, "octocat/Hello-World", "main"))
            .returns(Ok(Branch {
                name: "main".into(),
                commit: Commit {
                    sha: HEAD.into(),
                    commit: None,
                },
            })),
        RepositoriesMock::tree
            .some_call(matching!(1, "octocat/Hello-World", &HEAD))
            .returns(Err(Error::ResponseTooLarge)),
    )));
    assert_eq!(
        service.config_paths(USER, REPOSITORY).unwrap(),
        ConfigPaths {
            paths: Vec::new(),
            complete: false,
        }
    );
}
