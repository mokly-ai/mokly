//! Only an operator reaches an operator read; every other caller gets `not-found` before
//! the input is read.

#![allow(clippy::unwrap_used)]

use axum::Router;
use axum::body::to_bytes;
use serde_json::Value;
use unimock::Unimock;

use crate::contract::response_capture::checked;

use super::support::{get, router};

/// Reads whose input is malformed: an operator gets `validation-failed` for each.
const MALFORMED: [&str; 5] = [
    "/v1/operator/overview?days=7",
    "/v1/operator/users?cursor=zz",
    "/v1/operator/users/not-a-uuid",
    "/v1/operator/workspaces?limit=0",
    "/v1/operator/workspaces/00000000-0000-0000-0000-000000000009?extra=1",
];

#[tokio::test]
async fn every_other_caller_gets_not_found_before_the_input_is_read() {
    let router = router(Unimock::new(()));
    for path in MALFORMED {
        assert_eq!(
            answer(&router, path, Some("operator")).await,
            (400, "validation-failed".to_owned()),
            "{path}"
        );
        for credential in [None, Some("unknown"), Some("expired"), Some("member")] {
            assert_eq!(
                answer(&router, path, credential).await,
                (404, "not-found".to_owned()),
                "{path} {credential:?}"
            );
        }
    }
}

/// The status and the reason of a read that reaches no operator read.
async fn answer(router: &Router, path: &str, credential: Option<&str>) -> (u16, String) {
    let response = checked(router.clone(), get(path, credential)).await;
    let status = response.status().as_u16();
    let bytes = to_bytes(response.into_body(), usize::MAX).await.unwrap();
    let body: Value = serde_json::from_slice(&bytes).unwrap();
    (status, body["error"]["reason"].as_str().unwrap().to_owned())
}
