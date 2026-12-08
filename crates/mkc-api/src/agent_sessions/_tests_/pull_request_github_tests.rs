//! The refusals of Open pull request after GitHub refuses its create with HTTP
//! 422, from the branch that GitHub names and from the reads that follow.

use std::result;
use std::sync::Arc;

use mkc_github_interface::error::Error;
use mkc_github_interface::pull_requests::{
    CreateOutcome, CreateRefusal, HeadPullRequests, NewPullRequest, PullRequest, State,
};

use super::pull_request_doubles::{Call, Doubles};
use super::pull_request_press::{merged, pressed, refusal};
use super::pull_request_refusal_tests::refused;
use super::support::{Reader, action};

/// GitHub's answers to one press: to each create, to each read of the pull
/// requests of one head, and to each compare.
struct Script {
    create: fn(&NewPullRequest) -> result::Result<CreateOutcome, Error>,
    list: fn(&HeadPullRequests) -> result::Result<Vec<PullRequest>, Error>,
    compare: fn(&str) -> result::Result<u64, Error>,
}

fn no_pull_requests(_: &HeadPullRequests) -> result::Result<Vec<PullRequest>, Error> {
    Ok(Vec::new())
}

fn no_compare(_: &str) -> result::Result<u64, Error> {
    Err(Error::Unavailable)
}

#[tokio::test]
async fn open_pull_request_answers_githubs_refusals_of_the_create_from_its_fields_and_reads() {
    let doubles = Arc::new(Doubles::default());
    let Some(pressed) = pressed(&doubles).await else {
        return;
    };
    let calls = &pressed.calls;
    let (unused, none) = (no_compare, no_pull_requests);
    let (no_commits, missing) = ("pull-request-no-commits", "start-branch-missing");
    let cases: [(&str, Script, u16, &str, Vec<Call>); 11] = [
        (
            "GitHub names the head",
            Script {
                create: |_| refusal(CreateRefusal::Head),
                list: |_| Err(Error::Unavailable),
                compare: unused,
            },
            400,
            no_commits,
            vec![calls.create("main")],
        ),
        (
            "GitHub names the base, and no pull request of the start branch merged",
            Script {
                create: |_| refusal(CreateRefusal::Base),
                list: none,
                compare: unused,
            },
            400,
            missing,
            vec![calls.create("main"), calls.closed()],
        ),
        (
            "GitHub names the base of both creates",
            Script {
                create: |_| refusal(CreateRefusal::Base),
                list: |_| Ok(vec![merged(12, "release")]),
                compare: unused,
            },
            400,
            missing,
            vec![
                calls.create("main"),
                calls.closed(),
                calls.create("release"),
            ],
        ),
        (
            "the merged pull request went into the start branch",
            Script {
                create: |_| refusal(CreateRefusal::Base),
                list: |_| Ok(vec![merged(12, "main")]),
                compare: unused,
            },
            400,
            missing,
            vec![calls.create("main"), calls.closed()],
        ),
        (
            "GitHub names neither branch, and the branch has no new commit",
            Script {
                create: |_| refusal(CreateRefusal::Neither),
                list: none,
                compare: |_| Ok(0),
            },
            400,
            no_commits,
            vec![
                calls.create("main"),
                calls.open("main"),
                calls.compare("main"),
            ],
        ),
        (
            "GitHub names neither branch, and the branch has a new commit",
            Script {
                create: |_| refusal(CreateRefusal::Neither),
                list: none,
                compare: |_| Ok(2),
            },
            500,
            "internal-error",
            vec![
                calls.create("main"),
                calls.open("main"),
                calls.compare("main"),
            ],
        ),
        (
            "the create into the merged pull request's base names neither branch",
            Script {
                create: |request| match request.base.as_str() {
                    "main" => refusal(CreateRefusal::Base),
                    _ => refusal(CreateRefusal::Neither),
                },
                list: |query| match query.state {
                    State::Closed => Ok(vec![merged(12, "release")]),
                    State::Open => Ok(Vec::new()),
                },
                compare: |_| Ok(0),
            },
            400,
            no_commits,
            vec![
                calls.create("main"),
                calls.closed(),
                calls.create("release"),
                calls.open("release"),
                calls.compare("release"),
            ],
        ),
        (
            "a read answers 401",
            Script {
                create: |_| refusal(CreateRefusal::Neither),
                list: |_| Err(Error::Unauthorized),
                compare: unused,
            },
            400,
            "github-sign-in-required",
            vec![calls.create("main"), calls.open("main")],
        ),
        (
            "a read answers 404",
            Script {
                create: |_| refusal(CreateRefusal::Base),
                list: |_| Err(Error::NotFound),
                compare: unused,
            },
            403,
            "permission-denied",
            vec![calls.create("main"), calls.closed()],
        ),
        (
            "the compare answers 401",
            Script {
                create: |_| refusal(CreateRefusal::Neither),
                list: none,
                compare: |_| Err(Error::Unauthorized),
            },
            400,
            "github-sign-in-required",
            vec![
                calls.create("main"),
                calls.open("main"),
                calls.compare("main"),
            ],
        ),
        (
            "the compare answers 404",
            Script {
                create: |_| refusal(CreateRefusal::Neither),
                list: none,
                compare: |_| Err(Error::NotFound),
            },
            500,
            "internal-error",
            vec![
                calls.create("main"),
                calls.open("main"),
                calls.compare("main"),
            ],
        ),
    ];
    for (case, script, status, reason, expected) in cases {
        doubles.github(script.create);
        doubles.lists(script.list);
        doubles.compare(script.compare);
        let press = action(Reader::Member, &pressed.press);
        refused(&pressed.fixture, case, press, status, reason).await;
        assert_eq!(doubles.calls(), expected, "{case}");
    }
}
