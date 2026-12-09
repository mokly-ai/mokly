//! The read of a request body allocates no memory for each of its blocks.

#![allow(clippy::unwrap_used)]

use std::alloc::System;

use mkc_billing::agent_usage::largest_request_cost;
use stats_alloc::{INSTRUMENTED_SYSTEM, Region, StatsAlloc};

#[global_allocator]
static GLOBAL: &StatsAlloc<System> = &INSTRUMENTED_SYSTEM;

/// The blocks of the body: 200,000 blocks of 12 bytes.
const BLOCKS: usize = 200_000;

#[test]
fn the_cost_of_a_body_of_many_blocks_allocates_nothing_for_each_block() {
    let blocks = vec![r#"{"type":"a"}"#; BLOCKS].join(",");
    let body = format!(
        r#"{{"model":"claude-sonnet-5-5","max_tokens":1,"messages":[{{"role":"user","content":[{blocks}]}}]}}"#
    );

    let region = Region::new(GLOBAL);
    let cost = largest_request_cost(body.as_bytes());
    let allocated = region.change().bytes_allocated;

    // (2 600 085 + 10 000) × 400 000 plus 1 × 1 000 000.
    assert_eq!(cost, Ok(1_044_035_000_000));
    // A list of the blocks alone takes more than 1 MiB.
    assert!(
        allocated < 64 * 1024,
        "the read allocated {allocated} bytes"
    );
}
