//! The `list_entries`, `entry_details`, `render_entry`, `describe_element`
//! and `build_errors` tools.

mod answer_size;
mod build_error_answer;
mod build_errors;
mod component_lines;
mod describe_element;
mod diagnostic_text;
mod entries;
mod entry_details;
mod entry_list;
mod errors;
mod output;
mod rebuild_line;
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

#[cfg(test)]
#[path = "_tests_/rebuild_line_tests.rs"]
mod rebuild_line_tests;
