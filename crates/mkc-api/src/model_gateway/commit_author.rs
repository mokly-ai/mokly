//! The Git author of a member's turns, from the member's GitHub identity.
//!
//! The name is the GitHub display name without its outer white space. The
//! login replaces a missing display name, or one that Git cannot use by the
//! runner's rule. The email is the account's GitHub no-reply address, so
//! GitHub links each commit to the account and shows no private email.

use mkc_store_interface::github_identity::GitHubIdentity;
use runner_protocol::turns::CommitAuthor;

/// The commit author and committer of the turns of `identity`'s member.
pub(crate) fn commit_author(identity: &GitHubIdentity) -> CommitAuthor {
    let email = format!(
        "{}+{}@users.noreply.github.com",
        identity.github_user_id, identity.login
    );
    let named = identity.name.as_deref().map(|name| CommitAuthor {
        name: name.trim().to_owned(),
        email: email.clone(),
    });
    match named {
        Some(author) if author.is_valid() => author,
        _ => CommitAuthor {
            name: identity.login.clone(),
            email,
        },
    }
}
