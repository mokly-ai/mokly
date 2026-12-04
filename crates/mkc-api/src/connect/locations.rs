//! Canonical socket and app branch URLs in a link grant.

use mkc_domain::app_paths;
use mkc_domain::slug::{ProjectSlug, WorkspaceSlug};
use url::Url;

use super::error::{Error, ErrorResultExt, Result};

#[derive(Debug, thiserror::Error)]
#[error("[mkc-api/connect/locations] API origin must use HTTP or HTTPS")]
struct InvalidApiOrigin;

pub(super) fn link_url(api_origin: &str) -> Result<String> {
    let mut url = Url::parse(api_origin)
        .context("parse connect API origin")?
        .join("/v1/connect/link")
        .context("construct connect link URL")?;
    let scheme = match url.scheme() {
        "https" => "wss",
        "http" => "ws",
        _ => return Err(Error::internal(InvalidApiOrigin)),
    };
    if url.set_scheme(scheme).is_err() {
        return Err(Error::internal(InvalidApiOrigin));
    }
    Ok(url.into())
}

pub(super) fn viewer_url(
    app_origin: &str,
    workspace: &WorkspaceSlug,
    project: &ProjectSlug,
    branch: &str,
) -> Result<String> {
    let path = format!("{}/branches", app_paths::project(workspace, project));
    let mut url = Url::parse(&app_paths::on_origin(app_origin, &path))
        .context("construct branch viewer URL")?;
    url.query_pairs_mut().append_pair("branch", branch);
    Ok(url.into())
}
