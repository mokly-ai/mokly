//! `mokly mcp` reports the outcome of a watched edit and its repair.

use std::process::Stdio;
use std::time::Duration;

use serde_json::{Value, json};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader, Lines};
use tokio::process::{Child, ChildStdout, Command};
use tokio::time::timeout;

use super::mcp_command::{INITIALIZE, command};
use super::{HOME, printed, start, stop, write};

const ANSWER_LIMIT: Duration = Duration::from_secs(70);

struct Mcp {
    child: Child,
    answers: Lines<BufReader<ChildStdout>>,
    next_id: u64,
}

impl Mcp {
    async fn start(origin: &str) -> Self {
        let mut child = Command::from(command())
            .env_clear()
            .env("MOKLY_SERVE_ORIGIN", origin)
            .stdin(Stdio::piped())
            .stderr(Stdio::null())
            .kill_on_drop(true)
            .spawn()
            .unwrap();
        let answers = BufReader::new(child.stdout.take().unwrap()).lines();
        let mut mcp = Self {
            child,
            answers,
            next_id: 1,
        };
        let answer = mcp.request(INITIALIZE, 0).await;
        assert_eq!(answer["serverInfo"]["name"], "mokly");
        mcp
    }

    async fn request(&mut self, request: &str, id: u64) -> Value {
        let input = self.child.stdin.as_mut().unwrap();
        input.write_all(request.as_bytes()).await.unwrap();
        input.write_all(b"\n").await.unwrap();
        let line = timeout(ANSWER_LIMIT, self.answers.next_line())
            .await
            .unwrap()
            .unwrap()
            .unwrap();
        let answer: Value = serde_json::from_str(&line).unwrap();
        assert_eq!(answer["id"], id);
        assert_eq!(answer.get("error"), None, "{answer}");
        answer["result"].clone()
    }

    async fn call(&mut self, name: &str) -> Value {
        let id = self.next_id;
        self.next_id += 1;
        let request =
            json!({"jsonrpc": "2.0", "id": id, "method": "tools/call", "params": {"name": name}});
        let result = self.request(&request.to_string(), id).await;
        assert_eq!(result["isError"], false, "{result}");
        result["content"].clone()
    }

    async fn build_errors(&mut self) -> Value {
        let content = self.call("build_errors").await;
        assert_eq!(content.as_array().unwrap().len(), 1, "{content}");
        assert_eq!(content[0]["type"], "text");
        let state: Value = serde_json::from_str(content[0]["text"].as_str().unwrap()).unwrap();
        assert_eq!(state["settled"], true, "{state}");
        assert_eq!(state["pendingViews"], json!([]));
        state
    }

    async fn stop(mut self) {
        let status = timeout(Duration::from_secs(10), self.child.wait())
            .await
            .unwrap()
            .unwrap();
        assert_eq!(status.code(), Some(0));
    }
}

/// A rebuild held in the watch delay can be seen by a real MCP call.
pub(super) async fn assert_waiting_rebuild_line(origin: &str) {
    let mut mcp = Mcp::start(origin).await;
    let listed = mcp.call("list_entries").await;
    assert_eq!(listed.as_array().unwrap().len(), 2, "{listed}");
    assert_eq!(
        listed[1],
        json!({
            "type": "text",
            "text": "Serve's rebuild 1 has not finished, so this can show the catalogue before the newest edit. Call build_errors to wait for it."
        })
    );
    mcp.stop().await;
}

#[tokio::test]
async fn mcp_build_errors_follows_a_watched_failure_and_repair() {
    let mut serve = start("{}", &[]).await;
    let mut mcp = Mcp::start(&serve.url).await;
    let initial = mcp.build_errors().await;
    assert_eq!(initial.get("rebuild"), None);
    assert_eq!(initial.get("failedRebuild"), None);
    assert_eq!(initial["failedViews"], json!([]));

    write(serve.root.path(), HOME, "---\ntitle: Broken");
    let failed = mcp.build_errors().await;
    assert_eq!(failed["rebuild"], json!({"number": 1, "state": "failed"}));
    let printed = printed(&mut serve, HOME, 1).await;
    assert_eq!(
        failed["failedRebuild"],
        json!({"number": 1, "diagnostics": [{"code": "build-invalid", "text": printed[0]}]})
    );

    let listed = mcp.call("list_entries").await;
    assert_eq!(listed.as_array().unwrap().len(), 2, "{listed}");
    let warning = format!(
        "Serve's newest rebuild 1 failed, so this shows the last good catalogue. Call build_errors for each error. The first error: {}",
        printed[0]
    );
    assert_eq!(listed[1], json!({"type": "text", "text": warning}));

    write(
        serve.root.path(),
        HOME,
        "---\ntitle: Home\n---\n<h1>Repaired</h1>",
    );
    let repaired = mcp.build_errors().await;
    assert_eq!(
        repaired["rebuild"],
        json!({"number": 2, "state": "succeeded"})
    );
    assert_eq!(repaired.get("failedRebuild"), None);
    assert_eq!(repaired["failedViews"], json!([]));
    mcp.stop().await;
    stop(serve).await;
}
