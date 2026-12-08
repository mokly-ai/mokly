//! The commit tree read: its request, its blob-only decoding and its input checks.

use mkc_github_interface::error::Error;
use mkc_github_interface::http::Method;
use mkc_github_interface::repositories::{Repositories, Tree};
use serde_json::{Value, json};
use unimock::Unimock;

use super::fixtures::{api, client, installation_client, recorded, response};

#[test]
fn a_tree_read_keeps_the_blob_paths_and_the_truncation_flag_of_the_commit() {
    let commit = "a".repeat(40);
    let path = format!("/repos/octocat/Hello-World/git/trees/{commit}?recursive=1");
    let mut truncated = response("tree");
    let mut body: Value = serde_json::from_slice(&truncated.body).unwrap();
    body["truncated"] = json!(true);
    truncated.body = serde_json::to_vec(&body).unwrap();
    let github = installation_client(recorded(vec![
        (Method::Get, api(&path), response("tree")),
        (Method::Get, api(&path), truncated),
    ]));
    assert_eq!(
        Repositories::tree(&github, 1, "octocat/Hello-World", &commit).unwrap(),
        Tree {
            paths: vec![
                "README".to_owned(),
                "apps/web/mokly.config.json".to_owned(),
                "apps/web/node_modules/mokly-preset/mokly.config.json".to_owned(),
                "packages/emails/mokly.config.json".to_owned(),
                "packages/ui/mokly.config.json".to_owned(),
            ],
            truncated: false,
        }
    );
    assert!(
        Repositories::tree(&github, 1, "octocat/Hello-World", &commit)
            .unwrap()
            .truncated
    );
}

#[test]
fn a_tree_read_refuses_an_invalid_commit_or_repository_before_any_request() {
    let github = client(Unimock::new(()));
    for (repository, commit) in [
        ("octocat/Hello-World", String::new()),
        ("octocat/Hello-World", "a".repeat(39)),
        ("octocat/Hello-World", "a".repeat(41)),
        ("octocat/Hello-World", "g".repeat(40)),
        ("octocat/Hello-World", format!("{}/..", "a".repeat(37))),
        ("octocat", "a".repeat(40)),
        ("octocat/Hello-World/extra", "a".repeat(40)),
    ] {
        assert!(
            matches!(
                Repositories::tree(&github, 1, repository, &commit),
                Err(Error::InvalidRequest)
            ),
            "{repository} {commit}"
        );
    }
}
