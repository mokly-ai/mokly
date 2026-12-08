//! A seeded API with one agent branch to press Open pull request on, the
//! GitHub calls that a press can make, and GitHub's answers to them.

use std::result;
use std::sync::Arc;

use mkc_github_interface::credentials::Secret;
use mkc_github_interface::error::Error;
use mkc_github_interface::pull_requests::{
    CreateOutcome, CreateRefusal, HeadPullRequests, NewPullRequest, PullRequest, State,
};
use serde_json::Value;

use super::pull_request_doubles::{Call, Doubles, pull};
use super::pull_request_support::{ALL, fixture, keep_grant};
use super::pull_request_tests::pull_request_path;
use super::support::{Fixture, PROJECT, Reader, branch, get};

/// The API, after its member kept a grant and started a branch from `main`
/// with the first message "First message".
pub(super) struct Pressed {
    pub(super) fixture: Fixture,
    /// The path of Open pull request of the branch.
    pub(super) press: String,
    /// The path of the branch read.
    read: String,
    /// The GitHub calls that a press of the branch can make.
    pub(super) calls: Expected,
}

/// The API with `doubles` and one branch to press, whose token source gives
/// a token; none without the test database.
pub(super) async fn pressed(doubles: &Arc<Doubles>) -> Option<Pressed> {
    let fixture = fixture(doubles, ALL)?;
    keep_grant(&fixture, Reader::Member);
    let created = fixture
        .create_branch(PROJECT, Reader::Member, "main", "First message")
        .await;
    doubles.token(|_| Ok(Secret::new("ghu_fresh".into())));
    let head = created["branch"]["name"].as_str().unwrap().to_owned();
    Some(Pressed {
        press: pull_request_path(&created),
        read: branch(PROJECT, &created["branch"]["id"]),
        calls: Expected { head },
        fixture,
    })
}

impl Pressed {
    /// The branch read's `pullRequest`.
    pub(super) async fn pull_request(&self) -> Value {
        let read = self
            .fixture
            .response(get(Some(Reader::Member), &self.read), 200)
            .await;
        read["pullRequest"].clone()
    }
}

/// The GitHub calls that a press of the agent branch `head` from `main` can
/// make.
pub(super) struct Expected {
    head: String,
}

impl Expected {
    /// A create from the agent branch into `base`.
    pub(super) fn create(&self, base: &str) -> Call {
        Call::Create(NewPullRequest {
            title: "First message".into(),
            head: self.head.clone(),
            base: base.into(),
            draft: false,
        })
    }

    /// The read of the closed pull requests whose head is the start branch.
    pub(super) fn closed(&self) -> Call {
        Call::List(HeadPullRequests {
            state: State::Closed,
            head: "main".into(),
            base: None,
        })
    }

    /// The read of the open pull requests of the agent branch into `base`.
    pub(super) fn open(&self, base: &str) -> Call {
        Call::List(HeadPullRequests {
            state: State::Open,
            head: self.head.clone(),
            base: Some(base.into()),
        })
    }

    /// The compare of `base` with the agent branch.
    pub(super) fn compare(&self, base: &str) -> Call {
        Call::Compare {
            base: base.into(),
            head: self.head.clone(),
        }
    }
}

/// GitHub's refusal of a create with HTTP 422, naming `named`.
pub(super) fn refusal(named: CreateRefusal) -> result::Result<CreateOutcome, Error> {
    Ok(CreateOutcome::Refused(named))
}

/// A merged pull request `number` from `main` into `base`, in GitHub
/// repository 43.
pub(super) fn merged(number: i64, base: &str) -> PullRequest {
    let mut merged = pull(number, "main", base);
    merged.state = State::Closed;
    merged.merged = true;
    merged
}
