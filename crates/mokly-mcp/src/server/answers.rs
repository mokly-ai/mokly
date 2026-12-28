//! The answers of the server: JSON-RPC results and protocol errors.

use serde::Serialize;

use crate::tools::{ToolDescriptor, ToolName, ToolOutput};

use super::id::RequestId;

/// The protocol versions that the server knows.
const VERSIONS: [&str; 4] = ["2024-11-05", "2025-03-26", "2025-06-18", NEWEST];
/// The newest protocol version, which the server answers to a version that
/// it does not know.
const NEWEST: &str = "2025-11-25";

/// The instructions of the `initialize` answer.
const INSTRUCTIONS: &str = "Mokly serves the screens of this checkout live. Call list_entries to find the path of an entry, and render_entry to see one of its views as serve shows it now. After you change a screen, a component or a style, call build_errors and fix each error that it gives, then render each changed entry and check it before you end your turn. When a message names an entry or an element, call entry_details for the entry and describe_element for the element.";

/// One JSON-RPC answer.
#[derive(Debug, Serialize)]
pub(super) struct Answer {
    jsonrpc: &'static str,
    id: Option<RequestId>,
    #[serde(skip_serializing_if = "Option::is_none")]
    result: Option<Outcome>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<RpcError>,
}

/// The result of a request.
#[derive(Debug, Serialize)]
#[serde(untagged)]
enum Outcome {
    Initialized(Box<Initialized>),
    Empty(Empty),
    Tools(ToolList),
    Call(ToolOutput),
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct Initialized {
    protocol_version: &'static str,
    capabilities: Capabilities,
    server_info: ServerInfo,
    instructions: &'static str,
}

#[derive(Debug, Serialize)]
struct Capabilities {
    tools: Empty,
}

#[derive(Debug, Serialize)]
struct ServerInfo {
    name: &'static str,
    version: String,
}

#[derive(Debug, Serialize)]
struct Empty {}

#[derive(Debug, Serialize)]
struct ToolList {
    tools: Vec<ToolDescriptor>,
}

#[derive(Debug, Serialize)]
struct RpcError {
    code: i32,
    message: String,
}

/// A request that the server refuses, or fails to answer, with a protocol
/// error.
#[derive(Debug, PartialEq, Eq)]
pub(super) enum ProtocolError {
    /// A line is not JSON.
    InvalidJson,
    /// A line is JSON, but not a JSON-RPC 2.0 message.
    InvalidRequest,
    /// A line is longer than 1 MiB.
    TooLarge,
    /// A tool request came before `initialize`.
    NotInitialized,
    /// A second `initialize` came.
    AlreadyInitialized,
    /// A request uses the ID of a call that still runs.
    IdInUse,
    /// The server does not know the method.
    MethodNotFound,
    /// The parameters of a method are not valid.
    InvalidParams,
    /// A tool call names a tool that the server does not have.
    UnknownTool { name: String },
    /// A tool call panicked.
    Internal,
}

impl ProtocolError {
    fn code(&self) -> i32 {
        match self {
            Self::InvalidJson => -32700,
            Self::InvalidRequest
            | Self::TooLarge
            | Self::NotInitialized
            | Self::AlreadyInitialized
            | Self::IdInUse => -32600,
            Self::MethodNotFound => -32601,
            Self::InvalidParams | Self::UnknownTool { .. } => -32602,
            Self::Internal => -32603,
        }
    }

    fn message(&self) -> String {
        match self {
            Self::InvalidJson => "Invalid JSON.".into(),
            Self::InvalidRequest => "Invalid JSON-RPC request.".into(),
            Self::TooLarge => "Request too large.".into(),
            Self::NotInitialized => "Initialize the server first.".into(),
            Self::AlreadyInitialized => "The server is already initialized.".into(),
            Self::IdInUse => "Request ID is already in use.".into(),
            Self::MethodNotFound => "Method not found.".into(),
            Self::InvalidParams => "Invalid request parameters.".into(),
            Self::UnknownTool { name } => format!("Unknown tool: {name}."),
            Self::Internal => "The tool failed inside the server.".into(),
        }
    }
}

impl Answer {
    /// A protocol error.
    pub(super) fn error(id: Option<RequestId>, error: ProtocolError) -> Self {
        Self {
            jsonrpc: "2.0",
            id,
            result: None,
            error: Some(RpcError {
                code: error.code(),
                message: error.message(),
            }),
        }
    }

    /// The answer of `initialize`, with the protocol version that the server
    /// and the client share.
    pub(super) fn initialized(id: RequestId, requested: &str, version: &str) -> Self {
        let protocol_version = VERSIONS
            .into_iter()
            .find(|known| *known == requested)
            .unwrap_or(NEWEST);
        Self::result(
            id,
            Outcome::Initialized(Box::new(Initialized {
                protocol_version,
                capabilities: Capabilities { tools: Empty {} },
                server_info: ServerInfo {
                    name: "mokly",
                    version: version.to_owned(),
                },
                instructions: INSTRUCTIONS,
            })),
        )
    }

    /// The answer of `ping`.
    pub(super) fn pong(id: RequestId) -> Self {
        Self::result(id, Outcome::Empty(Empty {}))
    }

    /// The answer of `tools/list`: every tool, with no pagination.
    pub(super) fn tools(id: RequestId) -> Self {
        Self::result(
            id,
            Outcome::Tools(ToolList {
                tools: ToolName::ALL.map(ToolName::descriptor).to_vec(),
            }),
        )
    }

    /// The answer of `tools/call`.
    pub(super) fn call(id: RequestId, output: ToolOutput) -> Self {
        Self::result(id, Outcome::Call(output))
    }

    fn result(id: RequestId, outcome: Outcome) -> Self {
        Self {
            jsonrpc: "2.0",
            id: Some(id),
            result: Some(outcome),
            error: None,
        }
    }
}
