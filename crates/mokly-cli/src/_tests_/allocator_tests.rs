//! Capture charges cover the actual blocks of the binary's global allocator.

use libmimalloc_sys::{mi_free, mi_malloc, mi_usable_size};
use mokly_graph::allocation::block_bytes;

#[test]
fn capture_charge_bounds_mimalloc_usable_sizes() {
    const LARGE: usize = 512 * 1024;
    const LIMIT: usize = 1024 * 1024;
    let requests =
        (1..=128)
            .chain((129..=LIMIT).step_by(997))
            .chain([LARGE - 1, LARGE, LARGE + 1, LIMIT]);
    for request in requests {
        let block = block_bytes(request);
        let usable = usable_size(request);
        assert!(block >= usable, "request {request}: {block} < {usable}");
        if request <= LARGE {
            assert_eq!(block, usable, "request of {request} bytes");
        }
    }
}

fn usable_size(request: usize) -> usize {
    // SAFETY: Check the allocation before querying it and free it exactly once.
    unsafe {
        let pointer = mi_malloc(request);
        assert!(!pointer.is_null(), "allocate {request} bytes");
        let usable = mi_usable_size(pointer);
        mi_free(pointer);
        usable
    }
}
