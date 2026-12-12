//! The MCP stdio transport: one JSON-RPC 2.0 message on each line.

mod answers;
mod id;
mod lines;
mod protocol;
mod session;

pub use session::{McpServer, ServerError, StdioServer};
