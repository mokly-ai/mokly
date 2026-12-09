//! The largest cost of a Claude model request, which Mokly holds on Mokly
//! credits before the gateway forwards the request.
//!
//! Each input token takes at least one byte of the body, so the body's size
//! bounds the input, apart from images, whose tokens have a cap whatever
//! their data, and from the prompts that the provider adds. The whitespace
//! between the JSON values is no input, so it does not count. An input that
//! the body does not hold has no bound, so such a request has no largest
//! cost.

use thiserror::Error;

use super::price_table::{token_prices, with_us_inference};
use super::request_body;

/// Input tokens that the provider adds to one request at most, such as the
/// system prompts of tool use and of the client tools.
const REQUEST_OVERHEAD_TOKENS: u64 = 10_000;
/// Input tokens of one image at most, whatever its source or its size.
const IMAGE_TOKENS: u64 = 5_000;

/// Why a request has no largest cost that its body bounds.
#[derive(Clone, Copy, Debug, Error, PartialEq, Eq)]
pub enum UnboundedRequest {
    /// The body is no Messages request with a model, a positive `max_tokens`
    /// and messages.
    #[error("[mkc-billing/agent_usage] the body is no readable model request")]
    Unreadable,
    /// A document whose text the body does not hold: a PDF, or a document
    /// from a URL or a file.
    #[error("[mkc-billing/agent_usage] the request reads a document from outside its body")]
    Document,
    /// A tool that the provider runs, such as web search.
    #[error("[mkc-billing/agent_usage] the request names a tool that the provider runs")]
    ProviderTool,
    /// An MCP server that the provider calls.
    #[error("[mkc-billing/agent_usage] the request names an MCP server")]
    McpServer,
    /// A container of the provider's code execution.
    #[error("[mkc-billing/agent_usage] the request uses a container")]
    Container,
}

impl UnboundedRequest {
    /// A fixed text of the cause, for a log line.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Unreadable => "unreadable",
            Self::Document => "document",
            Self::ProviderTool => "provider tool",
            Self::McpServer => "mcp server",
            Self::Container => "container",
        }
    }
}

/// The largest cost in nanocents of the Claude Messages request `body`.
///
/// It is the list price of the body's model, in fast mode and with US-only
/// inference when the body asks for them, for `max_tokens` of output and
/// for each input token at the highest input price.
pub fn largest_request_cost(body: &[u8]) -> Result<i64, UnboundedRequest> {
    let request = request_body::read(body).ok_or(UnboundedRequest::Unreadable)?;
    let scan = request.scan()?;
    let input = significant_bytes(body)
        .saturating_sub(scan.image_data_bytes)
        .saturating_add(scan.images.saturating_mul(IMAGE_TOKENS))
        .saturating_add(REQUEST_OVERHEAD_TOKENS);
    let fast = request
        .speed
        .as_deref()
        .is_some_and(|speed| speed != "standard");
    let prices = token_prices(Some(&request.model), fast, u128::from(input));
    let cost = i128::from(input) * i128::from(prices.largest_input())
        + i128::from(request.max_tokens) * i128::from(prices.output);
    let cost = if request
        .inference_geo
        .as_deref()
        .is_some_and(|geo| geo != "global")
    {
        with_us_inference(cost)
    } else {
        cost
    };
    Ok(i64::try_from(cost).unwrap_or(i64::MAX))
}

/// The bytes of the JSON text `body` other than the whitespace between its
/// values. Each byte inside a string counts, whitespace included.
fn significant_bytes(body: &[u8]) -> u64 {
    let mut count: u64 = 0;
    let mut in_string = false;
    let mut escaped = false;
    for &byte in body {
        if in_string {
            count += 1;
            if escaped {
                escaped = false;
            } else if byte == b'\\' {
                escaped = true;
            } else if byte == b'"' {
                in_string = false;
            }
        } else if !matches!(byte, b' ' | b'\t' | b'\n' | b'\r') {
            count += 1;
            in_string = byte == b'"';
        }
    }
    count
}

#[cfg(test)]
#[path = "../_tests_/request_cost_tests.rs"]
mod tests;
