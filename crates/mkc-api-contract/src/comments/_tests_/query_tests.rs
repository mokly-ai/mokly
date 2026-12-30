//! Page size and reference validation on the thread list.

use crate::agent_sessions::view_sandbox::ViewSandboxReference;
use crate::comments::query::CommentThreadQuery;
use crate::error::ApiError;

#[test]
fn thread_list_accepts_an_omitted_limit_or_a_limit_from_one_to_100() {
    for (limit, valid) in [
        (None, true),
        (Some(0), false),
        (Some(1), true),
        (Some(100), true),
        (Some(101), false),
    ] {
        let result = CommentThreadQuery {
            branch: Some("main".into()),
            limit,
            ..CommentThreadQuery::default()
        }
        .validate();
        let actual = result
            .map(|_| ())
            .map_err(|error| matches!(error, ApiError::ValidationFailed));
        assert_eq!(actual, if valid { Ok(()) } else { Err(true) }, "{limit:?}");
    }
}

#[test]
fn thread_list_requires_one_well_formed_reference() {
    for (branch, pull_request) in [
        (None, None),
        (Some("main"), Some(1)),
        (Some(""), None),
        (Some("bad\nbranch"), None),
        (None, Some(0)),
    ] {
        let query = CommentThreadQuery {
            branch: branch.map(str::to_owned),
            pull_request,
            ..CommentThreadQuery::default()
        };
        assert!(matches!(query.validate(), Err(ApiError::ValidationFailed)));
    }
    let query = CommentThreadQuery {
        pull_request: Some(1),
        ..CommentThreadQuery::default()
    };
    assert!(matches!(
        query.validate(),
        Ok(ViewSandboxReference::PullRequest { number: 1 })
    ));
}
