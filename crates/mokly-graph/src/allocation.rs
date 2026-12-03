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

/// An owned byte buffer with an allocation request equal to its length.
///
/// Mimalloc can keep the old block when `realloc` shrinks a vector to at least
/// half the block size. A fresh copy avoids retaining a block up to twice the
/// charged length after a vector shrinks.
#[repr(transparent)]
pub struct ExactBytes(Box<[u8]>);

impl ExactBytes {
    /// Copy bytes into a fresh allocation sized for the slice.
    pub fn copy_from(bytes: &[u8]) -> Self {
        Self(Box::from(bytes))
    }

    /// Length of the stored bytes.
    pub fn len(&self) -> usize {
        self.0.len()
    }

    /// Whether the buffer contains zero bytes.
    pub fn is_empty(&self) -> bool {
        self.0.is_empty()
    }

    /// Charge the allocator block that holds the bytes.
    pub fn retained_bytes(&self) -> usize {
        block_bytes(self.len())
    }
}

impl AsRef<[u8]> for ExactBytes {
    fn as_ref(&self) -> &[u8] {
        &self.0
    }
}

#[cfg(test)]
#[path = "_tests_/allocation_tests.rs"]
mod allocation_tests;
