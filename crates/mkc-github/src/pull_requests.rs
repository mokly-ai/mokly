//! PR read, review, diff-comment and user-token create and read provider adapters.

use mkc_github_interface::credentials::Secret;
use mkc_github_interface::error::{Error, Result};
use mkc_github_interface::http::Method;
use mkc_github_interface::pull_requests::{
    Comment, CreateOutcome, CreateRefusal, Created, HeadPullRequests, NewPullRequest, PullRequest,
    PullRequests, Review, State, UserPullRequests,
};
use percent_encoding::{NON_ALPHANUMERIC, utf8_percent_encode};
use serde::Deserialize;
use serde::de::IgnoredAny;

use crate::client::{GitHub, json, repository_owner_and_path, repository_path};
use crate::response;

/// The body of GitHub's 422 answer to a create. Only the `field` of each
/// listed error counts, never the message text.
#[derive(Default, Deserialize)]
struct Invalid {
    #[serde(default)]
    errors: Vec<InvalidItem>,
}

/// One error that GitHub lists: one that names a branch, or any other shape,
/// such as an error with another field or with a message only.
#[derive(Deserialize)]
#[serde(untagged)]
enum InvalidItem {
    Named { field: Field },
    Other(IgnoredAny),
}

/// The branch that one listed error names.
#[derive(Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
enum Field {
    Head,
    Base,
}

/// The part of GitHub's compare answer that Mokly reads.
#[derive(Deserialize)]
struct Comparison {
    ahead_by: u64,
}

impl PullRequests for GitHub {
    fn get(&self, installation: i64, repository: &str, number: i64) -> Result<PullRequest> {
        let root = pull_path(repository, number)?;
        response::decode(self.installed(installation, Method::Get, root, None)?)
    }

    fn list(&self, installation: i64, repository: &str, state: State) -> Result<Vec<PullRequest>> {
        let root = repository_path(repository)?;
        let state = state_name(state);
        let mut requests = Vec::new();
        for page in 1..=1000 {
            let result: Vec<PullRequest> = response::decode(self.installed(
                installation,
                Method::Get,
                format!("{root}/pulls?state={state}&per_page=100&page={page}"),
                None,
            )?)?;
            let complete = result.len() < 100;
            requests.extend(result);
            if complete {
                return Ok(requests);
            }
        }
        Err(Error::InvalidRequest)
    }

    fn review(
        &self,
        installation: i64,
        repository: &str,
        number: i64,
        review: &Review,
    ) -> Result<Created> {
        let root = pull_path(repository, number)?;
        response::decode(self.installed(
            installation,
            Method::Post,
            format!("{root}/reviews"),
            json(review)?,
        )?)
    }

    fn comment(
        &self,
        installation: i64,
        repository: &str,
        number: i64,
        comment: &Comment,
    ) -> Result<Created> {
        let root = pull_path(repository, number)?;
        if comment.line == 0 {
            return Err(Error::InvalidRequest);
        }
        response::decode(self.installed(
            installation,
            Method::Post,
            format!("{root}/comments"),
            json(comment)?,
        )?)
    }
}

impl UserPullRequests for GitHub {
    fn create(
        &self,
        token: &Secret,
        repository: &str,
        pull: &NewPullRequest,
    ) -> Result<CreateOutcome> {
        let path = format!("{}/pulls", repository_path(repository)?);
        let answer = self.user_exchange(token, Method::Post, path, json(pull)?)?;
        if answer.status == 422 {
            return Ok(CreateOutcome::Refused(refusal(&answer.body)));
        }
        Ok(CreateOutcome::Opened(response::decode(answer)?))
    }

    fn list_by_head(
        &self,
        token: &Secret,
        repository: &str,
        query: &HeadPullRequests,
    ) -> Result<Vec<PullRequest>> {
        let (owner, root) = repository_owner_and_path(repository)?;
        if query.head.is_empty() || query.base.as_deref() == Some("") {
            return Err(Error::InvalidRequest);
        }
        let head = format!("{owner}:{}", query.head);
        let mut path = format!(
            "{root}/pulls?state={}&head={}",
            state_name(query.state),
            escaped(&head)
        );
        if let Some(base) = &query.base {
            path = format!("{path}&base={}", escaped(base));
        }
        response::decode(self.user_request(token, format!("{path}&per_page=100"))?)
    }

    fn ahead_by(&self, token: &Secret, repository: &str, base: &str, head: &str) -> Result<u64> {
        let root = repository_path(repository)?;
        if base.is_empty() || head.is_empty() {
            return Err(Error::InvalidRequest);
        }
        let path = format!(
            "{root}/compare/{}...{}?per_page=1",
            escaped(base),
            escaped(head)
        );
        let comparison: Comparison = response::decode(self.user_request(token, path)?)?;
        Ok(comparison.ahead_by)
    }
}

/// What GitHub named in the 422 `body` of a create. The head wins over the
/// base, because no pull request opens without its head. A body that does not
/// decode names neither branch. Its warning gives the kind and the position of
/// the decode error, because the error's text can quote the body.
fn refusal(body: &[u8]) -> CreateRefusal {
    let invalid = serde_json::from_slice::<Invalid>(body).unwrap_or_else(|error| {
        tracing::warn!(
            category = ?error.classify(),
            line = error.line(),
            column = error.column(),
            "GitHub's refusal of a pull request did not decode and names neither branch"
        );
        Invalid::default()
    });
    let names = |wanted: Field| {
        invalid
            .errors
            .iter()
            .any(|item| matches!(item, InvalidItem::Named { field } if *field == wanted))
    };
    if names(Field::Head) {
        CreateRefusal::Head
    } else if names(Field::Base) {
        CreateRefusal::Base
    } else {
        CreateRefusal::Neither
    }
}

/// `value` with every byte other than an ASCII letter or digit escaped, for
/// one path segment or one query value. A branch name can hold `/`, `+`, `#`,
/// `&` and `%`.
fn escaped(value: &str) -> String {
    utf8_percent_encode(value, NON_ALPHANUMERIC).to_string()
}

fn state_name(state: State) -> &'static str {
    match state {
        State::Open => "open",
        State::Closed => "closed",
    }
}

fn pull_path(repository: &str, number: i64) -> Result<String> {
    if number <= 0 {
        return Err(Error::InvalidRequest);
    }
    Ok(format!("{}/pulls/{number}", repository_path(repository)?))
}
