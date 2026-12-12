//! The read of a request body allocates no memory for each of its messages,
//! blocks or tools.

#![allow(clippy::unwrap_used)]

use std::alloc::System;

use mkc_billing::agent_usage::largest_request_cost;
use stats_alloc::{INSTRUMENTED_SYSTEM, Region, StatsAlloc};

#[global_allocator]
static GLOBAL: &StatsAlloc<System> = &INSTRUMENTED_SYSTEM;

/// The elements of each list of a body.
const ELEMENTS: usize = 200_000;

/// The cases share one test, because the allocator counts every thread.
#[test]
fn the_cost_of_a_body_of_many_elements_allocates_nothing_for_each_element() {
    let blocks = vec![r#"{"type":"text","text":""}"#; ELEMENTS].join(",");
    let messages = vec![r#"{"role":"user","content":""}"#; ELEMENTS].join(",");
    let tools = vec![r#"{"type":"custom","name":"t","input_schema":{}}"#; ELEMENTS].join(",");
    let bodies = [
        (
            "blocks",
            format!(
                r#"{{"model":"claude-sonnet-5-5","max_tokens":1,"messages":[{{"role":"user","content":[{blocks}]}}]}}"#
            ),
        ),
        (
            "messages",
            format!(r#"{{"model":"claude-sonnet-5-5","max_tokens":1,"messages":[{messages}]}}"#),
        ),
        (
            "tools",
            format!(
                r#"{{"model":"claude-sonnet-5-5","max_tokens":1,"messages":[],"tools":[{tools}]}}"#
            ),
        ),
    ];

    for (case, body) in bodies {
        let region = Region::new(GLOBAL);
        let cost = largest_request_cost(body.as_bytes());
        let allocated = region.change().bytes_allocated;

        // Each body passes the 1 000 000 tokens of context of Claude Sonnet
        // 5.5: 1 000 000 × 400 000 plus 1 × 1 000 000.
        assert_eq!(cost, Ok(400_001_000_000), "{case}");
        // A list of one byte for each element takes more than 195 KiB.
        assert!(
            allocated < 64 * 1024,
            "the read of the {case} allocated {allocated} bytes"
        );
    }
}
