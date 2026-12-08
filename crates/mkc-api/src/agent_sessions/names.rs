//! Agent branch names: the generator from the runtime entropy boundary, the rule check for
//! a proposed name, and the free name suggestion.

use mkc_auth::runtime::Runtime;
use mkc_domain::ids::UserId;
use mkc_store_interface::store::Queries;

use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::payload::{Payload, Reply};

use super::service::ProjectMember;
use super::views::AgentBranchNameSuggestion;

const CITIES: [&str; 12] = [
    "amsterdam",
    "berlin",
    "cairo",
    "dublin",
    "helsinki",
    "kyoto",
    "lisbon",
    "london",
    "oslo",
    "paris",
    "seoul",
    "tokyo",
];
const ALPHABET: &[u8; 36] = b"abcdefghijklmnopqrstuvwxyz0123456789";
const SUFFIX_LENGTH: usize = 4;

/// Make a random name `{login}/{city}-{suffix}` for the login.
pub(super) fn branch_name(login: &str, runtime: &dyn Runtime) -> Result<String> {
    let entropy = runtime.secret().context("generate agent branch name")?;
    let digits: String = entropy.chars().take(16).collect();
    let mut random = u64::from_str_radix(&digits, 16).context("decode branch name entropy")?;
    let city = CITIES[(random % CITIES.len() as u64) as usize];
    random /= CITIES.len() as u64;
    let mut suffix = String::with_capacity(SUFFIX_LENGTH);
    for _ in 0..SUFFIX_LENGTH {
        suffix.push(char::from(ALPHABET[(random % 36) as usize]));
        random /= 36;
    }
    Ok(format!("{}/{city}-{suffix}", login.to_lowercase()))
}

/// Whether a proposed name has the exact form that [`branch_name`] makes for the login.
pub(super) fn follows_rule(name: &str, login: &str) -> bool {
    let Some((owner, rest)) = name.split_once('/') else {
        return false;
    };
    let Some((city, suffix)) = rest.split_once('-') else {
        return false;
    };
    owner == login.to_lowercase()
        && CITIES.contains(&city)
        && suffix.len() == SUFFIX_LENGTH
        && suffix.bytes().all(|byte| ALPHABET.contains(&byte))
}

/// The reader's GitHub login, which every agent branch name starts with.
pub(super) fn github_login(queries: &mut dyn Queries, reader: UserId) -> Result<String> {
    Ok(queries
        .user_github_identity(reader)
        .context("read reader's GitHub account")?
        .ok_or(ApiError::PermissionDenied)?
        .login)
}

impl ProjectMember<'_> {
    pub(super) fn suggest_name(
        &self,
        queries: &mut dyn Queries,
        reader: UserId,
        runtime: &dyn Runtime,
    ) -> Result<Reply> {
        let login = github_login(queries, reader)?;
        loop {
            let name = branch_name(&login, runtime)?;
            if !queries
                .agent_branch_name_exists(self.project().id, &name)
                .context("check proposed agent branch name")?
            {
                return Ok(Reply::ok(Payload::AgentBranchNameSuggestion(
                    AgentBranchNameSuggestion { name },
                )));
            }
        }
    }
}
