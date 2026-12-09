//! Commands, answers, events and the size limit of the DevTools pipe, over
//! in-memory streams.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use serde_json::{Value, json};
use tokio::io::{AsyncWriteExt, DuplexStream, ReadHalf, WriteHalf, duplex, split};

use crate::browser::commands::{Command, TargetCreated};
use crate::browser::frames::FrameReader;

use super::{Cdp, CdpError};

/// The browser end of an in-memory pipe.
struct Browser {
    reader: FrameReader,
    writer: WriteHalf<DuplexStream>,
}

impl Browser {
    /// Write one message and its NUL byte.
    async fn send(&mut self, message: &str) {
        self.writer.write_all(message.as_bytes()).await.unwrap();
        self.writer.write_all(&[0]).await.unwrap();
    }

    /// End the pipe after the messages that it holds.
    async fn close(&mut self) {
        self.writer.shutdown().await.unwrap();
    }

    /// Read the next command that the server wrote.
    async fn received(&mut self) -> Value {
        let mut message = Vec::new();
        assert!(self.reader.next(&mut message).await.unwrap());
        serde_json::from_slice(&message).unwrap()
    }
}

fn pipe(limit: usize) -> (Cdp, Browser) {
    let (server, browser) = duplex(1 << 20);
    let (server_reads, server_writes): (ReadHalf<DuplexStream>, _) = split(server);
    let (browser_reads, browser_writes) = split(browser);
    (
        Cdp::new(Box::new(server_reads), Box::new(server_writes), limit),
        Browser {
            reader: FrameReader::new(Box::new(browser_reads), 1 << 20),
            writer: browser_writes,
        },
    )
}

const OPEN: Command<'static> = Command::CreateTarget { url: "about:blank" };

/// The target of an answer, or the text of its error.
fn target(created: Result<TargetCreated, CdpError>) -> Result<String, String> {
    match created {
        Ok(created) => Ok(created.target_id),
        Err(error) => Err(error.to_string()),
    }
}

#[tokio::test]
async fn a_command_gets_the_answer_with_its_id_and_skips_other_answers() {
    let (mut cdp, mut browser) = pipe(1 << 20);
    browser
        .send(r#"{"id":7,"result":{"targetId":"other"}}"#)
        .await;
    browser
        .send(r#"{"id":1,"result":{"targetId":"page"},"sessionId":"S"}"#)
        .await;
    let created = cdp.call::<TargetCreated>(Some("S"), &OPEN).await;
    assert_eq!(target(created), Ok("page".into()));
    assert_eq!(
        browser.received().await,
        json!({"id": 1, "method": "Target.createTarget", "params": {"url": "about:blank"}, "sessionId": "S"})
    );
    browser
        .send(r#"{"id":2,"result":{"targetId":"next"}}"#)
        .await;
    let created = cdp.call::<TargetCreated>(None, &OPEN).await;
    assert_eq!(target(created), Ok("next".into()));
    assert_eq!(
        browser.received().await,
        json!({"id": 2, "method": "Target.createTarget", "params": {"url": "about:blank"}})
    );
}

#[tokio::test]
async fn an_event_that_comes_while_a_command_waits_is_kept_for_its_session() {
    let (mut cdp, mut browser) = pipe(1 << 20);
    browser
        .send(r#"{"method":"Page.loadEventFired","params":{},"sessionId":"other"}"#)
        .await;
    browser
        .send(r#"{"method":"Page.loadEventFired","params":{"timestamp":1},"sessionId":"S"}"#)
        .await;
    browser
        .send(r#"{"id":1,"result":{"targetId":"page"}}"#)
        .await;
    browser.close().await;
    assert_eq!(target(cdp.call(None, &OPEN).await), Ok("page".into()));
    let first = cdp.event("S", "Page.loadEventFired").await;
    assert!(matches!(first, Ok(())), "{first:?}");
    let second = cdp.event("S", "Page.loadEventFired").await;
    assert!(matches!(second, Err(CdpError::Closed)), "{second:?}");
}

#[tokio::test]
async fn forgotten_events_do_not_count_and_a_later_event_does() {
    let (mut cdp, mut browser) = pipe(1 << 20);
    browser
        .send(r#"{"method":"Page.loadEventFired","params":{},"sessionId":"S"}"#)
        .await;
    browser
        .send(r#"{"id":1,"result":{"targetId":"page"}}"#)
        .await;
    browser
        .send(r#"{"method":"Page.frameNavigated","params":{},"sessionId":"S"}"#)
        .await;
    browser
        .send(r#"{"method":"Page.loadEventFired","params":{},"sessionId":"S"}"#)
        .await;
    browser.close().await;
    assert_eq!(target(cdp.call(None, &OPEN).await), Ok("page".into()));
    cdp.forget_events();
    let later = cdp.event("S", "Page.loadEventFired").await;
    assert!(matches!(later, Ok(())), "{later:?}");
    let none = cdp.event("S", "Page.loadEventFired").await;
    assert!(matches!(none, Err(CdpError::Closed)), "{none:?}");
}

#[tokio::test]
async fn a_refusal_and_an_answer_of_the_wrong_shape_are_errors() {
    let (mut cdp, mut browser) = pipe(1 << 20);
    browser
        .send(r#"{"id":1,"error":{"code":-32601,"message":"'Page.nothing' wasn't found"}}"#)
        .await;
    browser.send(r#"{"id":2,"result":{}}"#).await;
    browser.send("not json").await;
    let refused = cdp.call::<TargetCreated>(None, &OPEN).await;
    assert!(
        matches!(&refused, Err(CdpError::Failed { message }) if message == "'Page.nothing' wasn't found"),
        "{refused:?}"
    );
    let wrong = cdp.call::<TargetCreated>(None, &OPEN).await;
    assert!(matches!(wrong, Err(CdpError::Answer { .. })), "{wrong:?}");
    let unreadable = cdp.call::<TargetCreated>(None, &OPEN).await;
    assert!(
        matches!(unreadable, Err(CdpError::Answer { .. })),
        "{unreadable:?}"
    );
}

#[tokio::test]
async fn a_message_over_the_limit_or_an_ended_pipe_stops_the_command() {
    let answer = r#"{"id":1,"result":{"targetId":"page"}}"#;
    let (mut cdp, mut browser) = pipe(answer.len());
    browser.send(answer).await;
    browser
        .send(r#"{"id":2,"result":{"targetId":"pages"}}"#)
        .await;
    assert_eq!(target(cdp.call(None, &OPEN).await), Ok("page".into()));
    let large = cdp.call::<TargetCreated>(None, &OPEN).await;
    assert!(matches!(large, Err(CdpError::TooLarge)), "{large:?}");

    let (mut cdp, mut browser) = pipe(1 << 20);
    browser.writer.write_all(b"{\"id\":1,").await.unwrap();
    browser.close().await;
    assert!(matches!(
        cdp.call::<TargetCreated>(None, &OPEN).await,
        Err(CdpError::Closed)
    ));
}
