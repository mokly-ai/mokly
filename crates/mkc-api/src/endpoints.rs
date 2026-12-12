//! Typed platform command construction at the JSON boundary.

use std::collections::{BTreeMap, HashMap};

use mkc_domain::ids::{ProjectId, PublicationId};
use mkc_domain::repository::RepositoryIdentity;
use mkc_domain::validation;
use serde::de::DeserializeOwned;
use uuid::Uuid;

use crate::action::{Action, KeyAction, KeyTarget};
use crate::builds::input::Action as BuildAction;
use crate::input::{
    MagicLink, PreviewCredential, SuggestProjectSlug, SuggestWorkspaceSlug, VerifyLink,
};
use crate::operation::Operation;
use crate::platform::api_keys::NewKey;
use crate::platform::error::{Error, Result};
use crate::viewer::input::{self, Read};
use crate::views::api_keys::{CreatePersonalApiKey, CreateProjectApiKey};
use crate::views::publish_targets::PublishTargetQuery;

#[derive(Debug)]
pub(crate) enum Endpoint {
    GetHealth,
    /// Read the public API configuration.
    GetConfiguration,
    GitHub,
    Billing,
    AgentSessions,
    CatalogueGrant(ProjectId, PublicationId),
    SendMagicLink(MagicLink),
    VerifyMagicLink(VerifyLink),
    VerifyPreviewSignIn(PreviewCredential),
    GetSession,
    SignOut,
    RotateSession,
    Platform(Action),
    Viewer(input::Action),
    Builds(BuildAction),
}

pub(crate) fn body<T: DeserializeOwned>(bytes: &[u8]) -> Result<T> {
    match serde_json::from_slice(bytes) {
        Ok(value) => Ok(value),
        Err(_) => Err(Error::InvalidInput),
    }
}

/// Decode a request that requires a JSON object.
pub(crate) fn object<T: DeserializeOwned>(bytes: &[u8]) -> Result<T> {
    if bytes.iter().find(|byte| !byte.is_ascii_whitespace()) != Some(&b'{') {
        return Err(Error::InvalidInput);
    }
    body(bytes)
}

pub(crate) fn action(
    operation: Operation,
    params: &HashMap<String, String>,
    bytes: &[u8],
    query: &str,
) -> Result<Endpoint> {
    if operation.github() {
        return Ok(Endpoint::GitHub);
    }
    if operation.billing() {
        return Ok(Endpoint::Billing);
    }
    if operation.agent_sessions() {
        return Ok(Endpoint::AgentSessions);
    }
    match operation {
        Operation::GetHealth => return Ok(Endpoint::GetHealth),
        Operation::GetConfiguration => return Ok(Endpoint::GetConfiguration),
        Operation::SendMagicLink => return Ok(Endpoint::SendMagicLink(body(bytes)?)),
        Operation::VerifyMagicLink => return Ok(Endpoint::VerifyMagicLink(body(bytes)?)),
        Operation::VerifyPreviewSignIn => {
            return Ok(Endpoint::VerifyPreviewSignIn(object(bytes)?));
        }
        Operation::GetSession => return Ok(Endpoint::GetSession),
        Operation::SignOut => return Ok(Endpoint::SignOut),
        Operation::RotateSession => return Ok(Endpoint::RotateSession),
        _ => (),
    }
    let id = |key: &str| -> Result<Uuid> {
        match params.get(key).and_then(|value| value.parse().ok()) {
            Some(id) => Ok(id),
            None => Err(Error::InvalidInput),
        }
    };
    let workspace_slug = || {
        params
            .get("workspaceSlug")
            .and_then(|value| value.parse().ok())
            .ok_or(Error::InvalidInput)
    };
    let project_slug = || {
        params
            .get("projectSlug")
            .and_then(|value| value.parse().ok())
            .ok_or(Error::InvalidInput)
    };
    if operation == Operation::IssueCatalogueGrant {
        let input: BTreeMap<String, ()> = body(bytes)?;
        if !input.is_empty() {
            return Err(Error::InvalidInput);
        }
        return Ok(Endpoint::CatalogueGrant(
            id("projectId")?.into(),
            id("publicationId")?.into(),
        ));
    }
    let build_action = match operation {
        Operation::ListHistory => Some(BuildAction::History(id("projectId")?.into())),
        Operation::GetBuild => Some(BuildAction::Build(
            id("projectId")?.into(),
            id("buildId")?.into(),
        )),
        Operation::ListBuildLog => Some(BuildAction::Log(
            id("projectId")?.into(),
            id("buildId")?.into(),
        )),
        Operation::RequestBuild => {
            Some(BuildAction::Request(id("projectId")?.into(), body(bytes)?))
        }
        Operation::CancelBuild => {
            if !bytes.is_empty() {
                return Err(Error::InvalidInput);
            }
            Some(BuildAction::Cancel(
                id("projectId")?.into(),
                id("buildId")?.into(),
            ))
        }
        _ => None,
    };
    if let Some(action) = build_action {
        return Ok(Endpoint::Builds(action));
    }
    let read = match operation {
        Operation::ListBranches => Some(Read::Branches),
        Operation::ListPullRequests => Some(Read::PullRequests),
        Operation::ListPublications => Some(Read::History),
        Operation::GetPublication => Some(Read::Publication(id("publicationId")?.into())),
        Operation::ListScreens => Some(Read::Screens(id("publicationId")?.into())),
        Operation::GetShareLink => Some(Read::Share(id("publicationId")?.into())),
        _ => None,
    };
    if let Some(read) = read {
        return Ok(Endpoint::Viewer(input::Action {
            project: id("projectId")?.into(),
            read,
        }));
    }
    Ok(Endpoint::Platform(match operation {
        Operation::UpdateAccount => Action::Account(body(bytes)?),
        Operation::ListWorkspaces => Action::Workspaces,
        Operation::SuggestWorkspaceSlug => {
            let mut values = query_values(query)?;
            let name = values.remove("name").ok_or(Error::InvalidInput)?;
            if !values.is_empty() {
                return Err(Error::InvalidInput);
            }
            Action::SuggestWorkspaceSlug(SuggestWorkspaceSlug { name })
        }
        Operation::CreateWorkspace => Action::CreateWorkspace(body(bytes)?),
        Operation::GetWorkspace => Action::Workspace(id("workspaceId")?.into()),
        Operation::GetWorkspaceBySlug => Action::WorkspaceBySlug(workspace_slug()?),
        Operation::UpdateWorkspace => {
            Action::RenameWorkspace(id("workspaceId")?.into(), body(bytes)?)
        }
        Operation::DeleteWorkspace => {
            Action::DeleteWorkspace(id("workspaceId")?.into(), body(bytes)?)
        }
        Operation::ListMembers => Action::Members(id("workspaceId")?.into()),
        Operation::InviteMember => Action::Invite(id("workspaceId")?.into(), body(bytes)?),
        Operation::UpdateMember => Action::UpdateMember(
            id("workspaceId")?.into(),
            id("memberId")?.into(),
            body(bytes)?,
        ),
        Operation::RemoveMember => Action::RemoveMember(
            id("workspaceId")?.into(),
            id("memberId")?.into(),
            body(bytes)?,
        ),
        Operation::AcceptInvitation => {
            Action::Accept(id("workspaceId")?.into(), id("memberId")?.into())
        }
        Operation::ListProjects => Action::Projects(id("workspaceId")?.into()),
        Operation::SuggestProjectSlug => {
            let mut values = query_values(query)?;
            let repository = values.remove("repository").ok_or(Error::InvalidInput)?;
            let config_path = values.remove("configPath").ok_or(Error::InvalidInput)?;
            if !values.is_empty() {
                return Err(Error::InvalidInput);
            }
            Action::SuggestProjectSlug(
                id("workspaceId")?.into(),
                SuggestProjectSlug {
                    repository,
                    config_path,
                },
            )
        }
        Operation::CreateProject => Action::CreateProject(id("workspaceId")?.into(), body(bytes)?),
        Operation::GetProject => Action::Project(id("projectId")?.into()),
        Operation::GetProjectBySlug => Action::ProjectBySlug(workspace_slug()?, project_slug()?),
        Operation::UpdateProject => Action::UpdateProject(id("projectId")?.into(), body(bytes)?),
        Operation::DeleteProject => Action::DeleteProject(id("projectId")?.into(), body(bytes)?),
        Operation::ListProjectGrants => Action::Grants(id("projectId")?.into()),
        Operation::CreateProjectGrant => Action::CreateGrant(id("projectId")?.into(), body(bytes)?),
        Operation::UpdateProjectGrant => {
            Action::UpdateGrant(id("projectId")?.into(), id("grantId")?.into(), body(bytes)?)
        }
        Operation::RemoveProjectGrant => {
            Action::RemoveGrant(id("projectId")?.into(), id("grantId")?.into(), body(bytes)?)
        }
        Operation::ListPersonalApiKeys => Action::ApiKeys(KeyTarget::Personal, KeyAction::List),
        Operation::ListProjectApiKeys => {
            Action::ApiKeys(KeyTarget::Project(id("projectId")?.into()), KeyAction::List)
        }
        Operation::CreatePersonalApiKey => {
            let input: CreatePersonalApiKey = body(bytes)?;
            Action::ApiKeys(
                KeyTarget::Personal,
                KeyAction::Create(NewKey {
                    name: input.name,
                    scopes: input.scopes,
                    end: input.expires_in,
                    project_ids: input.project_ids,
                }),
            )
        }
        Operation::CreateProjectApiKey => {
            let input: CreateProjectApiKey = body(bytes)?;
            Action::ApiKeys(
                KeyTarget::Project(id("projectId")?.into()),
                KeyAction::Create(NewKey {
                    name: input.name,
                    scopes: input.scopes,
                    end: input.expires_in,
                    project_ids: None,
                }),
            )
        }
        Operation::RevokePersonalApiKey => {
            Action::ApiKeys(KeyTarget::Personal, KeyAction::Revoke(id("keyId")?.into()))
        }
        Operation::RevokeProjectApiKey => Action::ApiKeys(
            KeyTarget::Project(id("projectId")?.into()),
            KeyAction::Revoke(id("keyId")?.into()),
        ),
        Operation::ListPublishTargets => Action::PublishTargets(publish_target_query(query)?),
        _ => return Err(Error::OperationUnavailable),
    }))
}

fn publish_target_query(query: &str) -> Result<PublishTargetQuery> {
    let mut values = query_values(query)?;
    let repository = values.remove("repository").ok_or(Error::InvalidInput)?;
    let identity = RepositoryIdentity::parse(&repository).ok_or(Error::InvalidInput)?;
    let config_path = values.remove("configPath").ok_or(Error::InvalidInput)?;
    if !validation::config_path(&config_path) || !values.is_empty() {
        return Err(Error::InvalidInput);
    }
    Ok(PublishTargetQuery {
        repository: identity.canonical(),
        config_path,
    })
}

pub(crate) fn query_values(query: &str) -> Result<BTreeMap<String, String>> {
    let mut values = BTreeMap::new();
    for (key, value) in url::form_urlencoded::parse(query.as_bytes()) {
        if values
            .insert(key.into_owned(), value.into_owned())
            .is_some()
        {
            return Err(Error::InvalidInput);
        }
    }
    Ok(values)
}

#[cfg(test)]
#[path = "_tests_/endpoints_tests.rs"]
mod tests;
