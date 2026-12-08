//! Pull requests opened with a member's own user token.

use std::sync::{Arc, Mutex};

use mkc_github_interface::credentials::Secret;
use mkc_github_interface::http::{Endpoint, HttpMock, Method, Request};
use mkc_github_interface::pull_requests::{NewPullRequest, State, UserPullRequests};
use serde_json::{Value, json};
use unimock::{MockFn, Unimock, matching};

use super::fixtures::{api, client, response};

/// The method, the endpoint, the token and the JSON body of one request.
type Sent = (Method, Endpoint, Option<String>, Value);

#[test]
fn a_user_pull_request_posts_the_members_token_and_the_body_and_decodes_the_answer() {
    let mut created = response("pull-request");
    created.status = 201;
    let sent = Arc::new(Mutex::new(Vec::<Sent>::new()));
    let record = sent.clone();
    let github = client(Unimock::new(
        HttpMock::send.next_call(matching!(_)).answers_arc(Arc::new(
            move |_, request: &Request| {
                record.lock().unwrap().push((
                    request.method,
                    request.endpoint.clone(),
                    request
                        .bearer
                        .as_ref()
                        .map(|token| token.expose().to_owned()),
                    serde_json::from_str(request.body.as_deref().unwrap()).unwrap(),
                ));
                Ok(created.clone())
            },
        )),
    ));

    let pull = UserPullRequests::create(
        &github,
        &Secret::new("ghu_member".into()),
        "octocat/Hello-World",
        &NewPullRequest {
            title: "Update the catalogue".into(),
            head: "feature/catalogue".into(),
            base: "master".into(),
            draft: false,
        },
    )
    .unwrap();

    assert_eq!(
        sent.lock().unwrap().as_slice(),
        [(
            Method::Post,
            api("/repos/octocat/Hello-World/pulls"),
            Some("ghu_member".to_owned()),
            json!({
                "title": "Update the catalogue",
                "head": "feature/catalogue",
                "base": "master",
                "draft": false,
            }),
        )]
    );
    assert_eq!(
        (pull.number, pull.state, pull.merged),
        (42, State::Open, false)
    );
    assert_eq!(
        (pull.head.name.as_str(), pull.base.name.as_str()),
        ("feature/catalogue", "master")
    );
    assert_eq!(
        (
            pull.head.repo.map(|repo| repo.id),
            pull.base.repo.map(|repo| repo.id)
        ),
        (Some(1_296_269), Some(1_296_269))
    );
}
