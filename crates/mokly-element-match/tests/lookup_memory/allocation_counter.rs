//! Count heap requests on the test thread through the system allocator.

use std::alloc::{GlobalAlloc, Layout, System};
use std::cell::Cell;

thread_local! {
    static ACTIVE: Cell<Option<Counts>> = const { Cell::new(None) };
}

#[derive(Clone, Copy, Debug, Default)]
pub(super) struct Counts {
    pub(super) live: usize,
    pub(super) peak: usize,
    pub(super) requests: usize,
    pub(super) largest: usize,
}

pub(super) struct CountingAllocator;

// Safety: Each call forwards the allocation contract unchanged to System.
// Counting uses a thread-local cell without allocation or locks.
unsafe impl GlobalAlloc for CountingAllocator {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        // Safety: The caller supplies System's layout.
        let pointer = unsafe { System.alloc(layout) };
        if !pointer.is_null() {
            record(0, layout.size());
        }
        pointer
    }

    unsafe fn alloc_zeroed(&self, layout: Layout) -> *mut u8 {
        // Safety: The caller supplies System's layout.
        let pointer = unsafe { System.alloc_zeroed(layout) };
        if !pointer.is_null() {
            record(0, layout.size());
        }
        pointer
    }

    unsafe fn dealloc(&self, pointer: *mut u8, layout: Layout) {
        // Safety: The caller supplies the original System pointer and layout.
        unsafe { System.dealloc(pointer, layout) };
        record(layout.size(), 0);
    }

    unsafe fn realloc(&self, pointer: *mut u8, layout: Layout, size: usize) -> *mut u8 {
        // Safety: The caller supplies the original System pointer and layout.
        let resized = unsafe { System.realloc(pointer, layout, size) };
        if !resized.is_null() {
            record(0, size);
            record(layout.size(), 0);
        }
        resized
    }
}

fn record(freed: usize, requested: usize) {
    let _ = ACTIVE.try_with(|state| {
        if let Some(mut counts) = state.get() {
            counts.live = counts.live.saturating_sub(freed) + requested;
            counts.peak = counts.peak.max(counts.live);
            counts.requests += usize::from(requested != 0);
            counts.largest = counts.largest.max(requested);
            state.set(Some(counts));
        }
    });
}

pub(super) fn observe<T>(run: impl FnOnce() -> T) -> (T, Counts) {
    ACTIVE.set(Some(Counts::default()));
    let result = run();
    (result, ACTIVE.replace(None).unwrap())
}

pub(super) fn sample() -> Counts {
    ACTIVE.get().unwrap()
}
