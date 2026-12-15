//! Non-object arguments for all MCP tools.

use std::sync::Arc;

use serde_json::json;
use unimock::Unimock;

use crate::serve::OriginError;
use crate::tools::support::text;
use crate::tools::{McpTools, ToolName};

#[tokio::test]
async fn each_tool_rejects_non_object_arguments_before_reading_serve() {
    let tools = McpTools::new(
        Err(OriginError::Missing),
        Arc::new(Unimock::new(())),
        Arc::new(Unimock::new(())),
    );
    for (tool, name) in [
        (ToolName::ListEntries, "list_entries"),
        (ToolName::RenderEntry, "render_entry"),
        (ToolName::BuildErrors, "build_errors"),
    ] {
        for (arguments, cause) in [
            (json!([]), "sequence"),
            (json!(["shop/cart"]), "sequence"),
            (json!(null), "null"),
            (json!(true), "boolean `true`"),
            (json!(7), "integer `7`"),
            (json!(-1), "integer `-1`"),
            (json!(1.5), "floating point `1.5`"),
            (json!("shop/cart"), "string \"shop/cart\""),
        ] {
            let expected = format!(
                "The arguments of {name} are not valid: invalid type: {cause}, expected an object."
            );
            assert_eq!(
                text(&tools, tool, arguments.clone()).await,
                (expected, true),
                "{name}: {arguments}"
            );
        }
    }
}
