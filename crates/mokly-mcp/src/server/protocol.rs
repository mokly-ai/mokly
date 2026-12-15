//! Read one line as a JSON-RPC message, before any state of the session.

use serde_json::{Map, Value};

use crate::tools::ToolName;

use super::answers::ProtocolError;
use super::id::RequestId;

/// One line of standard input, read as a message.
#[derive(Debug, PartialEq)]
pub(super) enum Message {
    /// A line that gets this protocol error at once.
    Refused {
        id: Option<RequestId>,
        error: ProtocolError,
    },
    /// A notification, which gets no answer. `notifications/cancelled` names
    /// the request that it stops.
    Notification { cancelled: Option<RequestId> },
    /// A request with its ID.
    Request { id: RequestId, method: Method },
}

/// The method of a request and its parameters.
#[derive(Debug, PartialEq)]
pub(super) enum Method {
    /// `initialize`, with the protocol version of the client when the
    /// parameters give one.
    Initialize { version: Option<String> },
    /// `ping`.
    Ping,
    /// `tools/list`.
    ListTools,
    /// `tools/call`: the tool and its arguments, or the error of the
    /// parameters.
    CallTool {
        call: Result<(ToolName, Value), ProtocolError>,
    },
    /// Parameters that are present and not an object.
    InvalidParams,
    /// A method that the server does not know.
    Unknown,
}

/// Read one line. A request object must have `"jsonrpc": "2.0"` and a string
/// method. An ID, when present, must be a number or a string.
pub(super) fn read(line: &[u8]) -> Message {
    let Ok(value) = serde_json::from_slice::<Value>(line) else {
        return refused(None, ProtocolError::InvalidJson);
    };
    let Value::Object(mut fields) = value else {
        return refused(None, ProtocolError::InvalidRequest);
    };
    let id = match fields.get("id") {
        None => None,
        Some(raw) => match RequestId::read(raw) {
            Some(id) => Some(id),
            None => return refused(None, ProtocolError::InvalidRequest),
        },
    };
    let version = fields.get("jsonrpc").and_then(Value::as_str) == Some("2.0");
    let (true, Some(Value::String(method))) = (version, fields.remove("method")) else {
        return refused(id, ProtocolError::InvalidRequest);
    };
    let params = fields.remove("params");
    let Some(id) = id else {
        return Message::Notification {
            cancelled: cancelled(&method, params),
        };
    };
    let params = match params {
        None => None,
        Some(Value::Object(params)) => Some(params),
        Some(_) => {
            return Message::Request {
                id,
                method: Method::InvalidParams,
            };
        }
    };
    let method = match method.as_str() {
        "initialize" => Method::Initialize {
            version: params
                .as_ref()
                .and_then(|params| params.get("protocolVersion"))
                .and_then(Value::as_str)
                .map(str::to_owned),
        },
        "ping" => Method::Ping,
        "tools/list" => Method::ListTools,
        "tools/call" => Method::CallTool {
            call: tool_call(params),
        },
        _ => Method::Unknown,
    };
    Message::Request { id, method }
}

fn refused(id: Option<RequestId>, error: ProtocolError) -> Message {
    Message::Refused { id, error }
}

/// The request that `notifications/cancelled` stops.
fn cancelled(method: &str, params: Option<Value>) -> Option<RequestId> {
    if method != "notifications/cancelled" {
        return None;
    }
    params?.get("requestId").and_then(RequestId::read)
}

/// The tool and the arguments of `tools/call`. No arguments give an empty
/// object. Arguments that are not an object go to the tool, which refuses
/// them with a tool error.
fn tool_call(params: Option<Map<String, Value>>) -> Result<(ToolName, Value), ProtocolError> {
    let Some(mut params) = params else {
        return Err(ProtocolError::InvalidParams);
    };
    let Some(Value::String(name)) = params.remove("name") else {
        return Err(ProtocolError::InvalidParams);
    };
    let Some(tool) = ToolName::parse(&name) else {
        return Err(ProtocolError::UnknownTool { name });
    };
    let arguments = params
        .remove("arguments")
        .unwrap_or_else(|| Value::Object(Map::new()));
    Ok((tool, arguments))
}
