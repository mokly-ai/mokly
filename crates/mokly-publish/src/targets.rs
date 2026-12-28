//! Lookup of the Plan route for a repository and configuration.

use std::time::Duration;

use bytes::Bytes;
use mokly_model::output::repository::Repository;
use mokly_model::output::upload_fields::ConfigPath;
use serde::Deserialize;
use thiserror::Error;

use crate::http::{Body, Encoding, Http, Request, Response, Step, is_json};
use crate::settings::Settings;

/// The receiver could not give the CLI a usable Plan URL.
#[derive(Debug, Error)]
pub enum Error {
    /// The target lookup could not reach the receiver.
    #[error("[mokly-publish/targets] could not reach the receiver")]
    Transport,
    /// The receiver refused lookup.
    #[error("[mokly-publish/targets] lookup failed with HTTP {status}")]
    Status {
        /// Status of the lookup request.
        status: u16,
    },
    /// The answer was unreadable or outside the response limits.
    #[error("[mokly-publish/targets] invalid lookup response")]
    Response,
    /// There is no matching project for this credential, repository and configuration.
    #[error("[mokly-publish/targets] no matching project")]
    Missing,
    /// The selection matched no project in the answer.
    #[error("[mokly-publish/targets] project selection did not match")]
    UnknownProject,
    /// The supplied information did not identify a single project.
    #[error("[mokly-publish/targets] more than one project matched")]
    Ambiguous,
    /// The chosen URL violated the upload URL boundary.
    #[error("[mokly-publish/targets] invalid Plan URL")]
    PlanUrl,
}

#[derive(Deserialize)]
struct Targets {
    targets: Vec<Target>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Target {
    workspace_slug: String,
    project_slug: String,
    plan_url: String,
}

impl Target {
    fn matches(&self, project: &str) -> bool {
        match project.split_once('/') {
            Some((workspace, project)) => {
                workspace == self.workspace_slug && project == self.project_slug
            }
            None => project == self.project_slug,
        }
    }
}

/// Find a unique project and use its same-origin absolute Plan URL.
pub async fn lookup(
    http: &dyn Http,
    mut settings: Settings,
    repository: &Repository,
    config_path: &ConfigPath,
    project: Option<&str>,
) -> Result<Settings, Error> {
    let identity = format!(
        "{}/{}/{}",
        repository.host, repository.owner, repository.name
    );
    let mut url = settings.endpoint().clone();
    url.set_path("/v1/publish-targets");
    url.set_query(None);
    url.query_pairs_mut().extend_pairs([
        ("repository", identity.as_str()),
        ("configPath", config_path.as_str()),
    ]);
    let request = Request {
        step: Step::PublishTargets,
        url,
        body: Bytes::new(),
        encoding: Encoding::Identity,
        timeout: Duration::from_secs(120),
    };
    let Ok(response) = http.send(&request, settings.token()).await else {
        return Err(Error::Transport);
    };
    let targets = read(response)?;
    if targets.targets.is_empty() {
        return Err(Error::Missing);
    }
    let mut matching = targets
        .targets
        .into_iter()
        .filter(|target| project.is_none_or(|name| target.matches(name)));
    let target = matching.next().ok_or(Error::UnknownProject)?;
    if matching.next().is_some() {
        return Err(Error::Ambiguous);
    }
    let Ok(plan) = settings.receiver_url(&target.plan_url) else {
        return Err(Error::PlanUrl);
    };
    if plan.fragment().is_some() {
        return Err(Error::PlanUrl);
    }
    settings.endpoint = plan;
    Ok(settings)
}

fn read(response: Response) -> Result<Targets, Error> {
    if response.status != 200 {
        return Err(Error::Status {
            status: response.status,
        });
    }
    if !is_json(response.content_type.as_deref()) {
        return Err(Error::Response);
    }
    let Body::Bytes(body) = response.body else {
        return Err(Error::Response);
    };
    match serde_json::from_slice(&body) {
        Ok(targets) => Ok(targets),
        Err(_) => Err(Error::Response),
    }
}
