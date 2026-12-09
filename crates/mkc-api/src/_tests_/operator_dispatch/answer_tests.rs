//! An operator reads each record with its parsed input, in the documented shape.

#![allow(clippy::unwrap_used)]

use axum::body::to_bytes;
use serde_json::{Value, json};
use unimock::{MockFn, Unimock, matching};

use crate::contract::response_capture::checked;
use crate::operator::service::{
    OperatorOverviewMock, OperatorUserMock, OperatorUsersMock, OperatorWorkspaceMock,
    OperatorWorkspacesMock,
};

use super::support::{
    SUBJECT, WORKSPACE, get, overview, router, user_detail, user_page, workspace_detail,
    workspace_page,
};

#[tokio::test]
async fn an_operator_reads_each_record_in_its_documented_shape() {
    let reads = Unimock::new((
        OperatorUsersMock
            .some_call(matching!((query) if query.search.as_deref() == Some("Sam")
                && query.after.is_none()
                && query.limit == 1))
            .answers(&|_, _| Ok(user_page())),
        OperatorUserMock
            .some_call(matching!((id) if *id == SUBJECT))
            .answers(&|_, _| Ok(user_detail())),
        OperatorWorkspacesMock
            .some_call(matching!((query) if query.search.is_none() && query.limit == 50))
            .answers(&|_, _| Ok(workspace_page())),
        OperatorWorkspaceMock
            .some_call(matching!((id) if *id == WORKSPACE))
            .answers(&|_, _| Ok(workspace_detail())),
        OperatorOverviewMock
            .some_call(matching!())
            .answers(&|_| Ok(overview())),
    ));
    let router = router(reads);
    let mut bodies = Vec::new();
    for path in [
        "/v1/operator/users?search=Sam&limit=1".to_owned(),
        format!("/v1/operator/users/{SUBJECT}"),
        "/v1/operator/workspaces".to_owned(),
        format!("/v1/operator/workspaces/{WORKSPACE}"),
        "/v1/operator/overview".to_owned(),
    ] {
        let response = checked(router.clone(), get(&path, Some("operator"))).await;
        assert_eq!(response.status(), 200, "{path}");
        let bytes = to_bytes(response.into_body(), usize::MAX).await.unwrap();
        bodies.push(serde_json::from_slice::<Value>(&bytes).unwrap());
    }
    assert_eq!(
        bodies[0],
        json!({
            "items": [{
                "id": "00000000-0000-0000-0000-000000000008",
                "email": "sam@example.com",
                "githubLogin": "samokafor",
                "createdAt": "2026-09-02T10:00:00Z",
                "lastActiveOn": null,
                "workspaceCount": 1,
            }],
            "nextCursor": "7b7d",
        })
    );
    assert_eq!(bodies[1]["activeSessions"], 1);
    assert_eq!(bodies[2]["nextCursor"], Value::Null);
    assert_eq!(bodies[3]["slug"], "fieldnotes");
    assert_eq!(
        bodies[4]["workspaces"]["plans"],
        json!([{"plan": "free", "workspaces": 1}])
    );
    assert_eq!(bodies[4]["history"][0]["day"], "2026-09-01");
}
