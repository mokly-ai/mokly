//! Pull requests opened and read with a member's own user token.

use std::collections::VecDeque;
use std::sync::{Arc, Mutex};

use mkc_github_interface::credentials::{ClockMock, Secret};
use mkc_github_interface::error::Error;
use mkc_github_interface::http::{Endpoint, HttpMock, Method, Request, Response};
use mkc_github_interface::pull_requests::{
    CreateOutcome, CreateRefusal, HeadPullRequests, NewPullRequest, State, UserPullRequests,
};
use serde_json::{Value, json};
use unimock::{MockFn, Unimock, matching};

use crate::client::GitHub;
use crate::transport::RetryingHttp;

use super::fixtures::{api, client, now, response};

/// The method, the endpoint, the token and the JSON body of one request.
type Sent = (Method, Endpoint, Option<String>, Option<Value>);

pub(super) const REPOSITORY: &str = "octocat/Hello-World";

/// A client whose transport, the production `RetryingHttp`, answers each
/// request with the next of `answers`, and the requests that it was sent.
fn recording(answers: Vec<Response>) -> (GitHub, Arc<Mutex<Vec<Sent>>>) {
    let sent = Arc::new(Mutex::new(Vec::<Sent>::new()));
    let record = sent.clone();
    let answers = Mutex::new(VecDeque::from(answers));
    let http = Unimock::new(HttpMock::send.each_call(matching!(_)).answers_arc(Arc::new(
        move |_, request: &Request| {
            record.lock().unwrap().push((
                request.method,
                request.endpoint.clone(),
                request
                    .bearer
                    .as_ref()
                    .map(|token| token.expose().to_owned()),
                request
                    .body
                    .as_deref()
                    .map(|body| serde_json::from_str(body).unwrap()),
            ));
            Ok(answers
                .lock()
                .unwrap()
                .pop_front()
                .expect("an extra request"))
        },
    )));
    let mut github = client(Unimock::new(()));
    github.http = Arc::new(RetryingHttp {
        http: Arc::new(http),
        clock: Arc::new(Unimock::new(
            ClockMock::now.each_call(matching!()).returns(now()),
        )),
        sleeper: Arc::new(Unimock::new(())),
    });
    (github, sent)
}

/// An answer of GitHub with `status` and the JSON `body`.
fn answer(status: u16, body: Value) -> Response {
    Response {
        status,
        headers: Default::default(),
        body: serde_json::to_vec(&body).unwrap(),
    }
}

pub(super) fn member() -> Secret {
    Secret::new("ghu_member".into())
}

fn new_pull_request() -> NewPullRequest {
    NewPullRequest {
        title: "Update the catalogue".into(),
        head: "feature/catalogue".into(),
        base: "master".into(),
        draft: false,
    }
}

#[test]
fn a_user_pull_request_posts_the_members_token_and_the_body_and_decodes_the_answer() {
    let mut created = response("pull-request");
    created.status = 201;
    let (github, sent) = recording(vec![created]);

    let outcome = UserPullRequests::create(&github, &member(), REPOSITORY, &new_pull_request());

    assert_eq!(
        sent.lock().unwrap().as_slice(),
        [(
            Method::Post,
            api("/repos/octocat/Hello-World/pulls"),
            Some("ghu_member".to_owned()),
            Some(json!({
                "title": "Update the catalogue",
                "head": "feature/catalogue",
                "base": "master",
                "draft": false,
            })),
        )]
    );
    let Ok(CreateOutcome::Opened(pull)) = outcome else {
        panic!("GitHub opened the pull request: {outcome:?}");
    };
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

#[test]
fn a_create_refused_with_422_names_the_head_the_base_or_neither_from_the_error_fields() {
    let invalid =
        |field: &str| json!({"resource": "PullRequest", "field": field, "code": "invalid"});
    let custom =
        |message: &str| json!({"resource": "PullRequest", "code": "custom", "message": message});
    let failed = |errors: Value| {
        let mut body = json!({
            "message": "Validation Failed",
            "documentation_url": "https://docs.github.com/rest/pulls/pulls#create-a-pull-request",
        });
        if !errors.is_null() {
            body["errors"] = errors;
        }
        answer(422, body)
    };
    let not_json = Response {
        status: 422,
        headers: Default::default(),
        body: b"Validation Failed".to_vec(),
    };
    let cases = [
        (
            "a missing head",
            failed(json!([invalid("head")])),
            CreateRefusal::Head,
        ),
        (
            "a missing base",
            failed(json!([invalid("base")])),
            CreateRefusal::Base,
        ),
        (
            "both branches missing",
            failed(json!([invalid("base"), invalid("head")])),
            CreateRefusal::Head,
        ),
        (
            "an open pull request",
            failed(json!([custom(
                "A pull request already exists for octocat:head."
            )])),
            CreateRefusal::Neither,
        ),
        (
            "no new commit",
            failed(json!([custom("No commits between base and head")])),
            CreateRefusal::Neither,
        ),
        (
            "another field",
            failed(json!([invalid("title")])),
            CreateRefusal::Neither,
        ),
        (
            "an error as text",
            failed(json!(["Head is invalid"])),
            CreateRefusal::Neither,
        ),
        ("no error list", failed(Value::Null), CreateRefusal::Neither),
        ("a body that is not JSON", not_json, CreateRefusal::Neither),
    ];
    for (case, refused, expected) in cases {
        let (github, _) = recording(vec![refused]);

        let outcome = UserPullRequests::create(&github, &member(), REPOSITORY, &new_pull_request());

        let refusal = match outcome {
            Ok(CreateOutcome::Refused(refusal)) => Ok(refusal),
            other => Err(format!("{other:?}")),
        };
        assert_eq!(refusal, Ok(expected), "{case}");
    }
    let (github, _) = recording(vec![response("forbidden")]);
    let forbidden = UserPullRequests::create(&github, &member(), REPOSITORY, &new_pull_request());
    assert!(matches!(forbidden, Err(Error::Forbidden)), "{forbidden:?}");
}

#[test]
fn the_reads_of_one_heads_pull_requests_and_of_a_compare_escape_each_branch() {
    let comparison = json!({
        "status": "diverged",
        "ahead_by": 3,
        "behind_by": 1,
        "total_commits": 3,
        "commits": [],
    });
    let (github, sent) = recording(vec![
        response("pull-requests"),
        response("pull-requests"),
        answer(200, comparison),
    ]);
    let branch = "agent/a+b#c&d%e";
    let open = HeadPullRequests {
        state: State::Open,
        head: branch.into(),
        base: Some("main/x".into()),
    };
    let closed = HeadPullRequests {
        state: State::Closed,
        head: "release-1.0".into(),
        base: None,
    };

    let listed = UserPullRequests::list_by_head(&github, &member(), REPOSITORY, &open).unwrap();
    UserPullRequests::list_by_head(&github, &member(), REPOSITORY, &closed).unwrap();
    let ahead = UserPullRequests::ahead_by(&github, &member(), REPOSITORY, "main/x", branch);

    let get = |path: &str| (Method::Get, api(path), Some("ghu_member".to_owned()), None);
    assert_eq!(
        sent.lock().unwrap().as_slice(),
        [
            get("/repos/octocat/Hello-World/pulls?state=open\
                 &head=octocat%3Aagent%2Fa%2Bb%23c%26d%25e&base=main%2Fx&per_page=100"),
            get("/repos/octocat/Hello-World/pulls?state=closed\
                 &head=octocat%3Arelease%2D1%2E0&per_page=100"),
            get(
                "/repos/octocat/Hello-World/compare/main%2Fx...agent%2Fa%2Bb%23c%26d%25e\
                 ?per_page=1"
            ),
        ]
    );
    let listed: Vec<_> = listed
        .into_iter()
        .map(|pull| (pull.number, pull.state, pull.head.name, pull.base.name))
        .collect();
    assert_eq!(
        listed,
        [(
            42,
            State::Open,
            "feature/catalogue".to_owned(),
            "master".to_owned()
        )]
    );
    assert!(matches!(ahead, Ok(3)), "{ahead:?}");
}
