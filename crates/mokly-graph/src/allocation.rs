//! Allocator block accounting for comparison capture.

/// Upper bound on the mimalloc v3 block for one request on x86-64.
/// Requests through 64 bytes follow the minimum size and alignment rules.
/// Larger requests round up by at most 25%. Above 512 KiB the size classes
/// bound the allocator's page-rounded blocks.
pub fn block_bytes(request: usize) -> usize {
    let words = request.div_ceil(8);
    match words {
        0 | 1 => words * 8,
        2..=8 => words.next_multiple_of(2) * 8,
        _ => {
            let index = words - 1;
            let shift = index.ilog2() - 2;
            let top = (index >> shift) & 3;
            ((5 + top) << shift).saturating_mul(8)
        }
    }
}

#[cfg(test)]
#[path = "_tests_/allocation_tests.rs"]
mod allocation_tests;
