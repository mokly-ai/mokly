//! The Contents read token of the clone.

use mkc_branch_sandbox::request::CloneToken;
use mkc_github_interface::error::Error;

use crate::error::{ErrorResultExt, Result};

use super::run::JobRun;

/// The answer of GitHub to the mint of a clone token.
pub(super) enum Minted {
    /// A Contents read token of the repository.
    Token(CloneToken),
    /// GitHub refused the installation access to the repository.
    Refused,
    /// The mint failed in another way, which a later attempt can overcome.
    Failed,
}

/// Mint a Contents read token of `repository` on `installation`, both GitHub IDs.
///
/// No log line or error carries the token or GitHub's answer.
pub(super) async fn mint(run: &JobRun, installation: i64, repository: i64) -> Result<Minted> {
    let tokens = run.parts.tokens.clone();
    let minted =
        tokio::task::spawn_blocking(move || tokens.repository_read(installation, repository))
            .await
            .context("join the mint of a clone token")?;
    Ok(match minted {
        Ok(secret) => Minted::Token(CloneToken::new(secret.expose())),
        Err(Error::Forbidden | Error::NotFound) => Minted::Refused,
        Err(_) => Minted::Failed,
    })
}
