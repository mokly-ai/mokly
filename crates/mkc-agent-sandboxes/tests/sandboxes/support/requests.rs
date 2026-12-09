//! The provider, code and token requests that the jobs send, as the spec gives them.

use std::time::Duration;

use mkc_agent_sandboxes::codes::CodeRequest;
use mkc_branch_sandbox::request::{
    CheckoutRequest, CloneToken, ConnectCode, ConnectRequest, InstallRequest, SandboxRecord,
};

use super::database::{CONFIG_PATH, project};
use super::records::{branch_name, operation_id, sandbox_id};

/// The API origin of the worker.
pub(crate) const API_ORIGIN: &str = "https://api.mokly.test";

/// The Contents read token that GitHub gives for the clone.
pub(crate) const CLONE_TOKEN: &str = "clone-token";

/// The provider reference of the record of number `number`.
pub(crate) fn reference(number: u128) -> String {
    format!("sbx-{number}")
}

/// The connect code of the record of number `number`.
pub(crate) fn code(number: u128) -> String {
    format!("code-{number}")
}

/// The provider correlation of record `number`, whose branch is in project `project_number`.
pub(crate) fn correlation(number: u128, project_number: u128) -> SandboxRecord {
    SandboxRecord {
        id: sandbox_id(number),
        create_operation_id: operation_id(number),
        project_id: project(project_number).0,
    }
}

/// The check out of a first start of record `number` on branch `number` of project 1.
pub(crate) fn checkout(number: u128) -> CheckoutRequest {
    CheckoutRequest {
        repository: "acme/web-1".into(),
        start_branch: "main".into(),
        agent_branch: branch_name(number),
        prefer_pushed: false,
        token: CloneToken::new(CLONE_TOKEN),
    }
}

/// The check out of a start after a loss of record `number`: it prefers the agent branch as
/// pushed.
pub(crate) fn checkout_after_loss(number: u128) -> CheckoutRequest {
    CheckoutRequest {
        prefer_pushed: true,
        ..checkout(number)
    }
}

/// The connect code request of record `number` on branch `number` of project 1.
pub(crate) fn code_request(number: u128) -> CodeRequest {
    CodeRequest {
        sandbox_id: sandbox_id(number),
        project_id: project(1),
        branch: branch_name(number),
    }
}

/// The start of `mokly connect` of record `number`.
pub(crate) fn connect(number: u128) -> ConnectRequest {
    ConnectRequest {
        record_id: sandbox_id(number),
        config_path: CONFIG_PATH.into(),
        endpoint: "https://api.mokly.test/v1/connect/exchange".into(),
        code: ConnectCode::new(code(number)),
    }
}

/// The dependency install of every record, with its 10-minute limit.
pub(crate) fn install() -> InstallRequest {
    InstallRequest {
        config_path: CONFIG_PATH.into(),
        time_limit: Duration::from_secs(600),
    }
}
