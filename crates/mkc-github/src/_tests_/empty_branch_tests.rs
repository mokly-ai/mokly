//! The branch reads refuse an empty branch name before they call GitHub, and
//! the installation read answers a dot branch name as absent before it does.

use mkc_github_interface::error::Error;
use mkc_github_interface::pull_requests::{HeadPullRequests, State, UserPullRequests};
use mkc_github_interface::repositories::Repositories;
use unimock::Unimock;

use super::fixtures::client;
use super::user_pull_request_tests::{REPOSITORY, member};

#[test]
fn the_reads_of_one_heads_pull_requests_and_of_a_compare_refuse_an_empty_branch_before_network() {
    let github = client(Unimock::new(()));
    let query = |head: &str, base: Option<&str>| HeadPullRequests {
        state: State::Open,
        head: head.into(),
        base: base.map(Into::into),
    };
    let queries = [
        ("an empty head", query("", None)),
        ("an empty base", query("agent/fix", Some(""))),
    ];
    for (case, query) in queries {
        let listed = UserPullRequests::list_by_head(&github, &member(), REPOSITORY, &query);
        assert!(
            matches!(listed, Err(Error::InvalidRequest)),
            "{case}: {listed:?}"
        );
    }
    let compares = [
        ("an empty compare base", "", "agent/fix"),
        ("an empty compare head", "main", ""),
    ];
    for (case, base, head) in compares {
        let ahead = UserPullRequests::ahead_by(&github, &member(), REPOSITORY, base, head);
        assert!(
            matches!(ahead, Err(Error::InvalidRequest)),
            "{case}: {ahead:?}"
        );
    }
}

#[test]
fn the_installation_read_of_a_branch_refuses_an_empty_branch_before_network() {
    let github = client(Unimock::new(()));
    let read = Repositories::branch(&github, 1, REPOSITORY, "");
    assert!(matches!(read, Err(Error::InvalidRequest)), "{read:?}");
}

#[test]
fn the_installation_read_of_a_dot_branch_answers_not_found_before_network() {
    let github = client(Unimock::new(()));
    for branch in [".", ".."] {
        let read = Repositories::branch(&github, 1, REPOSITORY, branch);
        assert!(matches!(read, Err(Error::NotFound)), "{branch}: {read:?}");
    }
}
