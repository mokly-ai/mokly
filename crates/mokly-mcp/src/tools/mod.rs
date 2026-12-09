//! The `list_entries` and `render_entry` tools.

mod entries;
mod entry_list;
mod errors;
mod output;
mod render;
mod schema;
mod set;
mod view;

pub use output::{Content, ToolOutput};
pub use schema::{ToolDescriptor, ToolName};
pub use set::{McpTools, Tools};

#[cfg(any(test, feature = "mock"))]
pub use set::ToolsMock;

#[cfg(test)]
#[path = "_tests_/support.rs"]
mod support;
