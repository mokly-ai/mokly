//! The answer of each kind of line, from the JSON-RPC envelope to the tool
//! requests.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use serde_json::{Value, json};
use unimock::{MockFn, Unimock, matching};

use crate::tools::{ToolName, ToolOutput, ToolsMock};

use super::client::{Client, INITIALIZE};

fn error(id: Value, code: i32, message: &str) -> Value {
    json!({"jsonrpc": "2.0", "id": id, "error": {"code": code, "message": message}})
}

fn pong(id: Value) -> Value {
    json!({"jsonrpc": "2.0", "id": id, "result": {}})
}

const INVALID: &str = "Invalid JSON-RPC request.";
const PARAMS: &str = "Invalid request parameters.";

#[tokio::test]
async fn each_line_before_initialize_gets_its_answer_and_the_server_reads_on() {
    let mut client = Client::start(Unimock::new(()));
    for (line, answer) in [
        ("not json", error(Value::Null, -32700, "Invalid JSON.")),
        ("", error(Value::Null, -32700, "Invalid JSON.")),
        ("[1,2]", error(Value::Null, -32600, INVALID)),
        (
            r#"{"jsonrpc":"1.0","id":1,"method":"ping"}"#,
            error(json!(1), -32600, INVALID),
        ),
        (
            r#"{"id":2,"method":"ping"}"#,
            error(json!(2), -32600, INVALID),
        ),
        (
            r#"{"jsonrpc":"2.0","id":3}"#,
            error(json!(3), -32600, INVALID),
        ),
        (
            r#"{"jsonrpc":"2.0","id":4,"method":7}"#,
            error(json!(4), -32600, INVALID),
        ),
        (
            r#"{"jsonrpc":"2.0","id":null,"method":"ping"}"#,
            error(Value::Null, -32600, INVALID),
        ),
        (
            r#"{"jsonrpc":"2.0","id":[5],"method":"ping"}"#,
            error(Value::Null, -32600, INVALID),
        ),
        (
            r#"{"jsonrpc":"2.0","id":6,"method":"ping","params":[]}"#,
            error(json!(6), -32602, PARAMS),
        ),
        (
            r#"{"jsonrpc":"2.0","id":7,"method":"resources/list"}"#,
            error(json!(7), -32601, "Method not found."),
        ),
        (
            r#"{"jsonrpc":"2.0","id":"8","method":"tools/list"}"#,
            error(json!("8"), -32600, "Initialize the server first."),
        ),
        (
            r#"{"jsonrpc":"2.0","id":9,"method":"tools/call","params":{"name":"list_entries"}}"#,
            error(json!(9), -32600, "Initialize the server first."),
        ),
        (
            r#"{"jsonrpc":"2.0","id":10,"method":"initialize"}"#,
            error(json!(10), -32602, PARAMS),
        ),
        (
            r#"{"jsonrpc":"2.0","id":11,"method":"initialize","params":{"protocolVersion":2025}}"#,
            error(json!(11), -32602, PARAMS),
        ),
        (
            r#"{"jsonrpc":"2.0","method":"notifications/initialized"}"#,
            Value::Null,
        ),
        (
            r#"{"jsonrpc":"2.0","method":"notifications/other","params":5}"#,
            Value::Null,
        ),
        (
            r#"{"jsonrpc":"2.0","id":12.5,"method":"ping"}"#,
            pong(json!(12.5)),
        ),
        (
            r#"{"jsonrpc":"2.0","id":"ping","method":"ping"}"#,
            pong(json!("ping")),
        ),
    ] {
        client.send(line).await;
        if answer.is_null() {
            continue;
        }
        assert_eq!(client.answer().await, answer, "{line}");
    }
    let (rest, served) = client.finish().await;
    assert_eq!(rest, Vec::<Value>::new());
    assert!(matches!(served, Ok(())), "{served:?}");
}

#[tokio::test]
async fn a_line_over_1_mib_is_refused_and_a_line_of_1_mib_is_read() {
    let mut client = Client::start(Unimock::new(()));
    let line = |id: u32, total: usize| {
        let empty =
            format!(r#"{{"jsonrpc":"2.0","id":{id},"method":"ping","params":{{"pad":""}}}}"#);
        empty.replace(
            r#""pad":"""#,
            &format!(r#""pad":"{}""#, "x".repeat(total - empty.len())),
        )
    };
    client.send(&line(1, 1024 * 1024 + 1)).await;
    client.send(&line(2, 1024 * 1024)).await;
    assert_eq!(
        client.answer().await,
        error(Value::Null, -32600, "Request too large.")
    );
    assert_eq!(client.answer().await, pong(json!(2)));
    let (rest, _) = client.finish().await;
    assert_eq!(rest, Vec::<Value>::new());
}

#[tokio::test]
async fn initialize_answers_once_and_opens_the_tool_requests() {
    let tools = Unimock::new(
        ToolsMock::call
            .some_call(matching!((ToolName::ListEntries, arguments) if *arguments == json!({})))
            .answers(&|_, _, _| Box::pin(async { ToolOutput::text("listed".into()) })),
    );
    let mut client = Client::start(tools);
    client.send(INITIALIZE).await;
    assert_eq!(
        client.answer().await,
        json!({"jsonrpc": "2.0", "id": 0, "result": {
            "protocolVersion": "2025-06-18",
            "capabilities": {"tools": {}},
            "serverInfo": {"name": "mokly", "version": "1.2.3"},
            "instructions": "Mokly serves the screens of this checkout live. Call list_entries to find the path of an entry, and render_entry to see one of its views as serve shows it now. After you change a screen, a component or a style, call build_errors and fix each error that it gives, then render each changed entry and check it before you end your turn. When a message names an entry or an element, call entry_details for the entry and describe_element for the element."
        }})
    );
    client
        .send(&INITIALIZE.replace(r#""id":0"#, r#""id":1"#))
        .await;
    assert_eq!(
        client.answer().await,
        error(json!(1), -32600, "The server is already initialized.")
    );

    client
        .send(r#"{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{"cursor":"x"}}"#)
        .await;
    let listed = client.answer().await;
    let tools = listed["result"]["tools"].as_array().unwrap();
    let names: Vec<_> = tools.iter().map(|tool| tool["name"].clone()).collect();
    assert_eq!(
        names,
        [
            json!("list_entries"),
            json!("entry_details"),
            json!("render_entry"),
            json!("describe_element"),
            json!("build_errors")
        ]
    );
    for tool in tools {
        assert_eq!(tool["annotations"], json!({"readOnlyHint": true}));
        assert_eq!(tool["inputSchema"]["type"], "object");
        assert_eq!(tool["inputSchema"]["additionalProperties"], false);
        assert!(
            tool["description"]
                .as_str()
                .is_some_and(|text| !text.is_empty())
        );
    }
    assert_eq!(tools[1]["inputSchema"]["required"], json!(["path"]));
    assert_eq!(tools[3]["inputSchema"]["required"], json!(["element"]));
    assert_eq!(
        tools[3]["inputSchema"]["properties"]["element"]["type"],
        "object"
    );
    let render = &tools[2]["inputSchema"];
    assert_eq!(render["required"], json!(["path"]));
    assert_eq!(
        render["properties"]["viewport"]["enum"],
        json!(["mobile", "desktop"])
    );
    assert_eq!(
        render["properties"]["colorScheme"]["enum"],
        json!(["light", "dark"])
    );
    assert_eq!(render["properties"]["fullPage"]["type"], "boolean");
    assert_eq!(
        tools[0]["inputSchema"]["properties"]["query"]["type"],
        "string"
    );
    assert_eq!(
        tools[4],
        json!({
            "name": "build_errors",
            "description": "Wait for serve to settle and report its failed rebuild and failed views. Call this after you change a screen, a component or a style. The answer also shows any views that still wait for their first render.",
            "inputSchema": {"type": "object", "properties": {}, "additionalProperties": false},
            "annotations": {"readOnlyHint": true}
        })
    );

    for (line, answer) in [
        (
            r#"{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"nope"}}"#,
            error(json!(3), -32602, "Unknown tool: nope."),
        ),
        (
            r#"{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{}}"#,
            error(json!(4), -32602, PARAMS),
        ),
        (
            r#"{"jsonrpc":"2.0","id":5,"method":"tools/call","params":7}"#,
            error(json!(5), -32602, PARAMS),
        ),
        (
            r#"{"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"list_entries"}}"#,
            json!({"jsonrpc": "2.0", "id": 6, "result": {"content": [{"type": "text", "text": "listed"}], "isError": false}}),
        ),
    ] {
        client.send(line).await;
        assert_eq!(client.answer().await, answer, "{line}");
    }
    let (rest, _) = client.finish().await;
    assert_eq!(rest, Vec::<Value>::new());
}

#[tokio::test]
async fn initialize_answers_a_known_version_and_the_newest_otherwise() {
    for (requested, answered) in [
        ("2024-11-05", "2024-11-05"),
        ("2025-03-26", "2025-03-26"),
        ("2025-06-18", "2025-06-18"),
        ("2025-11-25", "2025-11-25"),
        ("2099-01-01", "2025-11-25"),
    ] {
        let mut client = Client::start(Unimock::new(()));
        client
            .send(&INITIALIZE.replace("2025-06-18", requested))
            .await;
        assert_eq!(
            client.answer().await["result"]["protocolVersion"],
            answered,
            "{requested}"
        );
        let (rest, _) = client.finish().await;
        assert_eq!(rest, Vec::<Value>::new());
    }
}
