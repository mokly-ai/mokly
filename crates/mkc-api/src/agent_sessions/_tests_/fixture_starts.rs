//! Agent branch and session starts through the fixture's routes.

use mkc_domain::ids::ProjectId;
use serde_json::{Value, json};

use super::support::{Fixture, PROJECT, Reader, branch, branches, post};

impl Fixture {
    pub(super) async fn start(&self, reader: Reader) -> Value {
        self.create_branch(PROJECT, reader, "feat/review", "First message")
            .await["session"]
            .clone()
    }

    pub(super) async fn create_branch(
        &self,
        project: ProjectId,
        reader: Reader,
        start_branch: &str,
        message: &str,
    ) -> Value {
        self.response(
            post(
                reader,
                &branches(project),
                json!({"startBranch": start_branch, "message": message}),
            ),
            201,
        )
        .await
    }

    pub(super) async fn add_session(
        &self,
        reader: Reader,
        session: &Value,
        message: &str,
    ) -> Value {
        self.response(
            post(
                reader,
                &format!("{}/sessions", branch(PROJECT, &session["agentBranchId"])),
                json!({"message": message}),
            ),
            201,
        )
        .await
    }
}
