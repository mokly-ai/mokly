//! Calls that run at the same time: the order of their answers, a
//! cancellation, a busy ID, a panic, the end of the input, and a stop, also
//! while the client does not read an answer.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::future::pending;
use std::sync::Arc;
use std::time::Duration;

use serde_json::{Value, json};
use tokio::sync::Notify;
use tokio::time::timeout;
use unimock::{MockFn, Unimock, matching};

use crate::tools::{ToolName, ToolOutput, ToolsMock};

use super::ServerError;
use super::client::{Client, Log};

/// Tells a test that a call future was dropped, and writes "call stopped" in
/// its log.
#[derive(Default)]
struct Probe {
    notify: Notify,
    log: Log,
}

/// Marks the probe when the future that holds it drops.
struct Dropped(Arc<Probe>);

impl Drop for Dropped {
    fn drop(&mut self) {
        self.0.log.lock().unwrap().push("call stopped");
        self.0.notify.notify_one();
    }
}

/// Tools whose call with the query "held" waits until `release` is notified,
/// whose call with the query "stuck" never ends and marks `probe` when it
/// stops, and whose call with the query "broken" panics. Every other call
/// answers at once with its query.
fn tools(release: Arc<Notify>, probe: Arc<Probe>) -> Unimock {
    Unimock::new(
        ToolsMock::call
            .each_call(matching!(ToolName::ListEntries, _))
            .answers_arc(Arc::new(move |_, _, arguments: Value| {
                let query = arguments["query"].as_str().unwrap_or_default().to_owned();
                let release = release.clone();
                let dropped = Dropped(probe.clone());
                Box::pin(async move {
                    match query.as_str() {
                        "held" => release.notified().await,
                        "broken" => panic!("a bug of the tool"),
                        "stuck" => {
                            let _dropped = dropped;
                            pending::<()>().await;
                        }
                        _ => {}
                    }
                    ToolOutput::text(query)
                })
            })),
    )
}

fn call(id: u32, query: &str) -> String {
    format!(
        r#"{{"jsonrpc":"2.0","id":{id},"method":"tools/call","params":{{"name":"list_entries","arguments":{{"query":"{query}"}}}}}}"#
    )
}

fn listed(id: u32, query: &str) -> Value {
    json!({"jsonrpc": "2.0", "id": id, "result": {"content": [{"type": "text", "text": query}], "isError": false}})
}

fn pong(id: u32) -> Value {
    json!({"jsonrpc": "2.0", "id": id, "result": {}})
}

#[tokio::test]
async fn answers_come_in_the_order_in_which_the_calls_end() {
    let release = Arc::new(Notify::new());
    let mut client = Client::initialized(tools(release.clone(), Arc::default())).await;
    client.send(&call(1, "held")).await;
    client.send(&call(2, "quick")).await;
    assert_eq!(client.answer().await, listed(2, "quick"));
    release.notify_one();
    assert_eq!(client.answer().await, listed(1, "held"));
    let (rest, _) = client.finish().await;
    assert_eq!(rest, Vec::<Value>::new());
}

#[tokio::test]
async fn a_cancelled_call_stops_gets_no_answer_and_frees_its_id() {
    let probe = Arc::new(Probe::default());
    let mut client = Client::initialized(tools(Arc::default(), probe.clone())).await;
    client.send(&call(1, "stuck")).await;
    client
        .send(r#"{"jsonrpc":"2.0","method":"notifications/cancelled","params":{"requestId":1,"reason":"user"}}"#)
        .await;
    assert!(
        timeout(Duration::from_secs(10), probe.notify.notified())
            .await
            .is_ok(),
        "the cancelled call still runs"
    );
    client
        .send(r#"{"jsonrpc":"2.0","id":1,"method":"ping"}"#)
        .await;
    assert_eq!(client.answer().await, pong(1));
    let (rest, _) = client.finish().await;
    assert_eq!(rest, Vec::<Value>::new());
}

#[tokio::test]
async fn the_id_of_a_running_call_is_refused_until_the_call_ends() {
    let release = Arc::new(Notify::new());
    let mut client = Client::initialized(tools(release.clone(), Arc::default())).await;
    client.send(&call(7, "held")).await;
    client.send(&call(7, "quick")).await;
    assert_eq!(
        client.answer().await,
        json!({"jsonrpc": "2.0", "id": 7, "error": {"code": -32600, "message": "Request ID is already in use."}})
    );
    release.notify_one();
    assert_eq!(client.answer().await, listed(7, "held"));
    client.send(&call(7, "quick")).await;
    assert_eq!(client.answer().await, listed(7, "quick"));
    let (rest, _) = client.finish().await;
    assert_eq!(rest, Vec::<Value>::new());
}

#[tokio::test]
async fn the_end_of_the_input_stops_each_running_call_before_the_server_returns() {
    let probe = Arc::new(Probe::default());
    let tools = tools(Arc::default(), probe.clone());
    let mut client = Client::initialized_logged(tools, probe.log.clone()).await;
    client.send(&call(1, "stuck")).await;
    client
        .send(r#"{"jsonrpc":"2.0","id":2,"method":"ping"}"#)
        .await;
    assert_eq!(client.answer().await, pong(2));
    let (rest, served) = client.finish().await;
    assert_eq!(rest, Vec::<Value>::new());
    assert!(matches!(served, Ok(())), "{served:?}");
    assert_eq!(
        *probe.log.lock().unwrap(),
        ["call stopped", "server returned"]
    );
}

#[tokio::test]
async fn a_stop_stops_each_running_call_before_the_server_returns_with_its_input_open() {
    let probe = Arc::new(Probe::default());
    let tools = tools(Arc::default(), probe.clone());
    let mut client = Client::initialized_logged(tools, probe.log.clone()).await;
    client.send(&call(1, "stuck")).await;
    client
        .send(r#"{"jsonrpc":"2.0","id":2,"method":"ping"}"#)
        .await;
    assert_eq!(client.answer().await, pong(2));
    let served = client.stop().await;
    assert!(matches!(served, Ok(())), "{served:?}");
    assert_eq!(
        *probe.log.lock().unwrap(),
        ["call stopped", "server returned"]
    );
}

/// Wait until the call with the query "stuck" stops.
async fn stopped(probe: &Probe) {
    assert!(
        timeout(Duration::from_secs(10), probe.notify.notified())
            .await
            .is_ok(),
        "the call still runs"
    );
}

/// A client that sent a "stuck" call with the ID 1 and a ping with the ID 2,
/// and whose server now waits in the write of the pong.
async fn unread_pong(probe: &Arc<Probe>) -> Client {
    let tools = tools(Arc::default(), probe.clone());
    let mut client = Client::initialized_narrow(tools, probe.log.clone()).await;
    client.send(&call(1, "stuck")).await;
    client
        .send(r#"{"jsonrpc":"2.0","id":2,"method":"ping"}"#)
        .await;
    client.answer_begins().await;
    client
}

#[tokio::test(start_paused = true)]
async fn a_stop_ends_the_server_while_the_client_does_not_read_an_answer() {
    let probe = Arc::new(Probe::default());
    let client = unread_pong(&probe).await;
    let served = client.stop().await;
    assert!(matches!(served, Ok(())), "{served:?}");
    assert_eq!(
        *probe.log.lock().unwrap(),
        ["call stopped", "server returned"]
    );
}

#[tokio::test(start_paused = true)]
async fn a_client_that_still_reads_after_a_stop_gets_its_whole_answer() {
    let mut client = unread_pong(&Arc::default()).await;
    client.send_stop();
    let (rest, served) = client.finish().await;
    assert_eq!(rest, [pong(2)]);
    assert!(matches!(served, Ok(())), "{served:?}");
}

#[tokio::test(start_paused = true)]
async fn an_output_that_closes_after_a_stop_with_an_unread_answer_is_a_failed_output() {
    let probe = Arc::new(Probe::default());
    let mut client = unread_pong(&probe).await;
    client.send_stop();
    stopped(&probe).await;
    let served = client.close_output().await;
    assert!(
        matches!(served, Err(ServerError::Output { .. })),
        "{served:?}"
    );
}

#[tokio::test(start_paused = true)]
async fn the_end_of_the_input_stops_each_running_call_while_an_answer_waits_for_its_read() {
    let probe = Arc::new(Probe::default());
    let mut client = unread_pong(&probe).await;
    client.end_input().await;
    stopped(&probe).await;
    assert_eq!(*probe.log.lock().unwrap(), ["call stopped"]);
    let served = client.stop().await;
    assert!(matches!(served, Ok(())), "{served:?}");
}

#[tokio::test]
async fn a_cancellation_stops_its_call_while_an_answer_waits_for_its_read() {
    let probe = Arc::new(Probe::default());
    let mut client = unread_pong(&probe).await;
    client
        .send(r#"{"jsonrpc":"2.0","method":"notifications/cancelled","params":{"requestId":1}}"#)
        .await;
    stopped(&probe).await;
    let (rest, served) = client.finish().await;
    assert_eq!(rest, [pong(2)]);
    assert!(matches!(served, Ok(())), "{served:?}");
}

#[tokio::test]
async fn a_client_that_reads_after_the_end_of_its_input_gets_each_ready_answer_in_order() {
    let probe = Arc::new(Probe::default());
    let mut client = unread_pong(&probe).await;
    for id in 3..=6 {
        client
            .send(&format!(r#"{{"jsonrpc":"2.0","id":{id},"method":"ping"}}"#))
            .await;
    }
    client.end_input().await;
    stopped(&probe).await;
    let (rest, served) = client.finish().await;
    assert_eq!(rest, [pong(2), pong(3), pong(4), pong(5), pong(6)]);
    assert!(matches!(served, Ok(())), "{served:?}");
}

#[tokio::test]
async fn a_call_that_panics_gets_an_internal_error_and_frees_its_id() {
    let mut client = Client::initialized(tools(Arc::default(), Arc::default())).await;
    client.send(&call(5, "broken")).await;
    assert_eq!(
        client.answer().await,
        json!({"jsonrpc": "2.0", "id": 5, "error": {"code": -32603, "message": "The tool failed inside the server."}})
    );
    client.send(&call(5, "quick")).await;
    assert_eq!(client.answer().await, listed(5, "quick"));
    let (rest, _) = client.finish().await;
    assert_eq!(rest, Vec::<Value>::new());
}
