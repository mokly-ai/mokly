//! The commit author of a member's turns, from the member's GitHub identity.

#![allow(clippy::unwrap_used)]

use chrono::DateTime;
use mkc_domain::ids::UserId;
use mkc_store_interface::github_identity::GitHubIdentity;
use runner_protocol::turns::CommitAuthor;
use uuid::Uuid;

use crate::model_gateway::commit_author::commit_author;

fn identity(name: Option<&str>) -> GitHubIdentity {
    GitHubIdentity {
        github_user_id: 583_231,
        user_id: UserId(Uuid::from_u128(1)),
        login: "octocat".into(),
        name: name.map(Into::into),
        created_at: DateTime::from_timestamp(1_800_000_000, 0).unwrap(),
    }
}

#[test]
fn the_author_is_the_trimmed_display_name_or_the_login_with_the_no_reply_email() {
    let cases = [
        ("display name", Some("Mona Lisa"), "Mona Lisa"),
        (
            "display name with outer spaces",
            Some(" \tMona Lisa  "),
            "Mona Lisa",
        ),
        ("missing display name", None, "octocat"),
        (
            "display name of spaces and punctuation",
            Some(" <\"'.,:;\\> "),
            "octocat",
        ),
        (
            "display name with a control character",
            Some("Mona\u{7}Lisa"),
            "octocat",
        ),
    ];
    for (case, name, expected) in cases {
        let author = commit_author(&identity(name));

        assert_eq!(
            author,
            CommitAuthor {
                name: expected.into(),
                email: "583231+octocat@users.noreply.github.com".into(),
            },
            "{case}"
        );
    }
}
