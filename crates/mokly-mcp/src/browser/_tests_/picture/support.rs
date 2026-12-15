//! The scripted browser of the picture tests and its answers.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use mokly_model::axes::ColorScheme;
use serde_json::Value;
use tokio::io::{AsyncWriteExt, duplex, split};
use url::Url;

use crate::browser::capture::{Frame, Layout, Picture, PictureRequest};
use crate::browser::cdp::{Cdp, CdpError};
use crate::browser::frames::FrameReader;
use crate::browser::picture::take;

/// The address of the document of each request.
pub(super) const DOCUMENT: &str = "http://127.0.0.1:4173/static/page/index.html";

/// The answers to the steps up to the load and the fonts, with the load event
/// of the document after the answer of `Page.navigate`. The document answered
/// 200.
pub(super) fn loaded(navigated: &str) -> Vec<String> {
    vec![
        r#"{"id":1,"result":{"targetId":"T"}}"#.into(),
        r#"{"id":2,"result":{"sessionId":"S"}}"#.into(),
        r#"{"id":3,"result":{},"sessionId":"S"}"#.into(),
        r#"{"id":4,"result":{},"sessionId":"S"}"#.into(),
        r#"{"id":5,"result":{},"sessionId":"S"}"#.into(),
        r#"{"id":6,"result":{},"sessionId":"S"}"#.into(),
        format!(r#"{{"id":7,"result":{navigated},"sessionId":"S"}}"#),
        r#"{"method":"Page.loadEventFired","params":{"timestamp":1},"sessionId":"S"}"#.into(),
        status(200),
    ]
}

/// The answer of the wait for the fonts, with the HTTP status of the
/// document.
pub(super) fn status(status: u16) -> String {
    format!(
        r#"{{"id":8,"result":{{"result":{{"type":"number","value":{status}}}}},"sessionId":"S"}}"#
    )
}

/// Run the steps against the answers, and give the result and each command
/// that the browser received.
pub(super) async fn run(
    request: PictureRequest,
    answers: Vec<String>,
) -> (Result<Picture, CdpError>, Vec<Value>) {
    let (server, browser) = duplex(1 << 20);
    let (server_reads, server_writes) = split(server);
    let (browser_reads, mut browser_writes) = split(browser);
    for answer in answers {
        browser_writes.write_all(answer.as_bytes()).await.unwrap();
        browser_writes.write_all(&[0]).await.unwrap();
    }
    browser_writes.shutdown().await.unwrap();
    let result = {
        let mut cdp = Cdp::new(Box::new(server_reads), Box::new(server_writes), 1 << 20);
        take(&mut cdp, &request).await
    };
    let mut reader = FrameReader::new(Box::new(browser_reads), 1 << 20);
    let mut commands = Vec::new();
    let mut message = Vec::new();
    while reader.next(&mut message).await.unwrap() {
        commands.push(serde_json::from_slice(&message).unwrap());
    }
    (result, commands)
}

/// The method of each command, in order.
pub(super) fn methods(commands: &[Value]) -> Vec<&str> {
    commands
        .iter()
        .map(|command| command["method"].as_str().unwrap_or_default())
        .collect()
}

pub(super) fn request(frame: Frame, scheme: ColorScheme, layout: Layout) -> PictureRequest {
    PictureRequest {
        url: Url::parse(DOCUMENT).unwrap(),
        frame,
        scheme,
        layout,
    }
}

pub(super) fn with(mut answers: Vec<String>, more: &[&str]) -> Vec<String> {
    answers.extend(more.iter().map(|answer| (*answer).to_owned()));
    answers
}

/// The answer of a screenshot with ID `id`.
pub(super) fn shot(id: u32) -> String {
    format!(r#"{{"id":{id},"result":{{"data":"iVBORw0KGgo="}},"sessionId":"S"}}"#)
}

/// The answer of a command with ID `id` that gives an empty result.
pub(super) fn done(id: u32) -> String {
    format!(r#"{{"id":{id},"result":{{}},"sessionId":"S"}}"#)
}

/// The answer of an evaluation with ID `id` that gives `value`.
pub(super) fn evaluated(id: u32, value: &str) -> String {
    format!(
        r#"{{"id":{id},"result":{{"result":{{"type":"object","value":{value}}}}},"sessionId":"S"}}"#
    )
}
