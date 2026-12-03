//! Hand-worked mimalloc size classes used in the capture charge.

use super::block_bytes;

#[test]
fn block_bytes_rounds_requests_to_mimalloc_size_classes() {
    for (request, block) in [
        (0, 0),
        (1, 8),
        (8, 8),
        (9, 16),
        (24, 32),
        (33, 48),
        (64, 64),
        (65, 80),
        (128, 128),
        (129, 160),
        (4_096, 4_096),
        (4_097, 5_120),
        (34_755, 40_960),
    ] {
        assert_eq!(block_bytes(request), block, "request of {request} bytes");
    }
}
