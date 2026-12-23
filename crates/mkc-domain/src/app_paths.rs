//! Canonical public paths owned by the Mokly application.

use percent_encoding::{AsciiSet, CONTROLS, NON_ALPHANUMERIC, utf8_percent_encode};

use crate::entry_path::EntryPath;
use crate::ids::{MemberId, OrganizationId, PublicationId};
use crate::slug::{ProjectSlug, WorkspaceSlug};

/// Account sign-in path.
pub const SIGN_IN: &str = "/sign-in";

/// Account sign-up path.
pub const SIGN_UP: &str = "/sign-up";

/// Signed-in resolver and rejected-return destination.
pub const DASHBOARD: &str = "/dashboard";

/// Email magic-link landing path.
pub const EMAIL_CALLBACK: &str = "/auth/email/callback";

/// GitHub user-authorization landing path.
pub const GITHUB_CALLBACK: &str = "/auth/github/callback";

/// GitHub App installation landing path.
pub const GITHUB_INSTALL: &str = "/auth/github/install";

/// Google sign-in landing path.
pub const GOOGLE_CALLBACK: &str = "/auth/google/callback";

/// Canonical application path for workspace-level actions.
pub fn workspace(workspace: &WorkspaceSlug) -> String {
    format!("/{workspace}/-")
}

/// Invitation acceptance path for a pending member of one workspace.
pub fn invitation_acceptance(workspace: OrganizationId, member: MemberId) -> String {
    format!("/workspaces/{workspace}/invitations/{member}/accept")
}

/// Canonical application path for a workspace's billing settings.
pub fn workspace_billing(workspace: &WorkspaceSlug) -> String {
    format!("{}/settings/billing", self::workspace(workspace))
}

/// Canonical application path for a project.
pub fn project(workspace: &WorkspaceSlug, project: &ProjectSlug) -> String {
    format!("/{workspace}/{project}")
}

/// Canonical application path for one project publication.
pub fn publication(
    workspace: &WorkspaceSlug,
    project: &ProjectSlug,
    publication: PublicationId,
) -> String {
    format!(
        "{}/publications/{publication}",
        self::project(workspace, project)
    )
}

/// Canonical application path for one repository pull request.
pub fn pull_request(workspace: &WorkspaceSlug, project: &ProjectSlug, number: i64) -> String {
    format!(
        "{}/pull-requests/{number}",
        self::project(workspace, project)
    )
}

/// The part that ends a page's own path and starts the path of one screen.
const SCREENS: &str = "screens";

/// Canonical application address for one branch.
///
/// The path names the branch wherever one can hold the name. Any other name is
/// the `branch` value of the query, so the address can already have a query.
pub fn branch(workspace: &WorkspaceSlug, project: &ProjectSlug, name: &str) -> String {
    let branches = format!("{}/branches", self::project(workspace, project));
    if path_holds_branch(name) {
        format!("{branches}/{}", utf8_percent_encode(name, NON_ASCII))
    } else {
        format!("{branches}?branch={}", query_value(name))
    }
}

/// The address of one screen on the project, branch or pull request page at
/// `page`, an address of this module.
///
/// A page whose query names its branch, or a value that is no entry path, takes
/// the screen as the `catalogueScreen` value of the query.
pub fn screen(page: &str, screen: &str) -> String {
    if !page.contains('?') && EntryPath::is_valid(screen) {
        return format!("{page}/{SCREENS}/{screen}");
    }
    let joiner = if page.contains('?') { '&' } else { '?' };
    format!("{page}{joiner}catalogueScreen={}", query_value(screen))
}

/// The encoding of a branch name that a path holds: its ASCII stays as it is.
const NON_ASCII: &AsciiSet = CONTROLS;

/// The characters that a form-encoded query value escapes, except its space.
const FORM: &AsciiSet = &NON_ALPHANUMERIC
    .remove(b'*')
    .remove(b'-')
    .remove(b'.')
    .remove(b'_');

/// One form-encoded query value, as the web app writes it.
fn query_value(value: &str) -> String {
    utf8_percent_encode(value, FORM)
        .to_string()
        .replace("%20", "+")
}

/// Whether a path can name the branch, so that every reader gets it back.
fn path_holds_branch(name: &str) -> bool {
    name.split('/').enumerate().all(|(index, part)| {
        !matches!(part, "" | "." | "..")
            && (index == 0 || part != SCREENS)
            && part.chars().all(|character| {
                character.is_ascii_alphanumeric()
                    || matches!(character, '.' | '_' | '@' | '+' | '=' | ',' | '-')
                    || character >= '\u{a0}'
            })
    })
}

/// Join a validated application origin to one canonical application path.
pub fn on_origin(app_origin: &str, path: &str) -> String {
    format!("{app_origin}{path}")
}

#[cfg(test)]
#[path = "_tests_/app_paths_tests.rs"]
mod app_paths_tests;
