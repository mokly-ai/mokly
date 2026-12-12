//! Scope enforcement at the dispatcher entries for agent operations.

use std::sync::Arc;

use mkc_auth::identity::{CredentialKind, Identity};
use mkc_auth::scopes::Scope;
use mkc_auth::service::AuthenticatorMock;
use mkc_domain::ids::ProjectId;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::agent_logins::service::compose;
use crate::dispatch::{ApiDispatcher, Dispatcher, Request};
use crate::error::ApiError;
use crate::operation::Operation;
use crate::secret_sealing::KeyRing;

use super::fixture::{dispatcher, identity, request};

const PROJECT: ProjectId = ProjectId(Uuid::from_u128(1));
const OTHER_PROJECT: ProjectId = ProjectId(Uuid::from_u128(2));

#[test]
fn project_read_scope_cannot_read_an_agent_file_diff() {
    let dispatcher = personal_key(Scope::ProjectsRead, PROJECT);
    let read = file_diff(PROJECT);
    assert!(matches!(
        dispatcher.dispatch(read),
        Err(ApiError::ScopeMissing)
    ));
}

#[test]
fn agent_file_diff_respects_the_personal_keys_project_list() {
    let dispatcher = personal_key(Scope::AgentsRead, OTHER_PROJECT);
    let read = file_diff(PROJECT);
    assert!(matches!(dispatcher.dispatch(read), Err(ApiError::NotFound)));
}

#[test]
fn project_restricted_personal_key_cannot_set_the_workspace_agent_login() {
    let mut dispatcher = personal_key(Scope::AgentsWrite, PROJECT);
    dispatcher.agent_logins = compose(
        KeyRing::new([("test".into(), [1; 32])])
            .unwrap()
            .map(Arc::new),
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
        false,
    );
    let write = bearer_request(Operation::SetWorkspaceAgentLogin);
    assert!(matches!(
        dispatcher.dispatch(write),
        Err(ApiError::PermissionDenied)
    ));
}

fn personal_key(scope: Scope, project: ProjectId) -> ApiDispatcher {
    let key = Identity {
        credential_kind: CredentialKind::PersonalApiKey(identity().user, Some(vec![project])),
        scopes: [scope].into_iter().collect(),
        key_id: Some(Uuid::from_u128(3).into()),
    };
    let auth = Unimock::new(
        AuthenticatorMock::authenticate_key
            .some_call(matching!("key", _))
            .returns(Ok(key)),
    );
    dispatcher(Arc::new(auth), None)
}

fn file_diff(project: ProjectId) -> Request {
    let mut read = bearer_request(Operation::GetAgentTurnFileDiff);
    read.mutating = false;
    read.params = [
        ("projectId".to_owned(), project.0.to_string()),
        ("sessionId".to_owned(), Uuid::from_u128(4).to_string()),
        ("turnId".to_owned(), Uuid::from_u128(5).to_string()),
        ("index".to_owned(), "0".to_owned()),
    ]
    .into_iter()
    .collect();
    read
}

fn bearer_request(operation: Operation) -> Request {
    let mut request = request(operation, Vec::new(), None, None);
    request.credential = None;
    request.authorization = Ok(Some("key".to_owned()));
    request
}
