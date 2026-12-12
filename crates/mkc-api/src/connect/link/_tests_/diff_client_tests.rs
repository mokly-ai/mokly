//! Replica HTTP failures preserve the diff error and record a safe warning.

#![allow(clippy::unwrap_used)]

use std::collections::BTreeMap;
use std::net::Ipv4Addr;

use axum::Router;
use axum::http::StatusCode;
use bytes::Bytes;
use mokly_test_support::capture::Trace;
use runner_protocol::ids::RootId;
use tokio::net::TcpListener;
use tracing::Level;
use tracing::instrument::WithSubscriber;
use uuid::Uuid;

use super::{
    ANSWER_LIMIT, HyperReplicaDiffClient, ReplicaDiffClient, RunnerDiffError, RunnerDiffRequest,
};

#[tokio::test]
async fn replica_diff_warns_once_for_each_invalid_response() {
    let cases: [(StatusCode, Bytes, &[_]); 3] = [
        (
            StatusCode::BAD_REQUEST,
            Bytes::new(),
            &[
                (
                    "message",
                    "diff response from replica returned an unexpected status",
                ),
                ("status", "400 Bad Request"),
            ],
        ),
        (
            StatusCode::OK,
            Bytes::from(vec![b' '; ANSWER_LIMIT + 1]),
            &[
                (
                    "message",
                    "diff response from replica exceeded the byte limit",
                ),
                ("limit_bytes", "16777216"),
            ],
        ),
        (
            StatusCode::OK,
            Bytes::from_static(br#""fixture-private""#),
            &[
                ("message", "decode diff response from replica failed"),
                ("error", "Data"),
                ("line", "1"),
                ("column", "17"),
            ],
        ),
    ];
    let link = Uuid::from_u128(73);
    let client = HyperReplicaDiffClient::default();
    let mut actual = Vec::new();
    let mut expected = Vec::new();
    for (status, body, fields) in cases {
        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).await.unwrap();
        let address = listener.local_addr().unwrap();
        let server = tokio::spawn(async move {
            let app = Router::new().fallback(move || async move { (status, body) });
            axum::serve(listener, app).await.unwrap();
        });
        let trace = Trace::default();
        let request = RunnerDiffRequest {
            root_id: RootId::new("repo").unwrap(),
            path: "src/main.rs".into(),
        };
        let result = client
            .send(address, link, request)
            .with_subscriber(trace.dispatcher())
            .await;
        server.abort();
        let _ = server.await;

        let warnings = trace
            .events()
            .into_iter()
            .filter(|event| event.level == Level::WARN)
            .map(|event| event.fields.into_iter().collect::<BTreeMap<_, _>>())
            .collect::<Vec<_>>();
        actual.push((result, warnings));
        let mut warning = BTreeMap::from([
            ("address".into(), address.to_string()),
            ("link_id".into(), link.to_string()),
        ]);
        warning.extend(
            fields
                .iter()
                .map(|&(name, value)| (name.into(), value.into())),
        );
        expected.push((Err(RunnerDiffError::Failed), vec![warning]));
    }
    assert_eq!(actual, expected);
}
