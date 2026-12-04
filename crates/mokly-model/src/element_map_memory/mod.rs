//! Fixed reservations for the reader and matcher of one element lookup.

use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use crate::output::validation::FILE_LIMIT;

mod tables;
mod vector;

pub use tables::{BudgetHashMap, BudgetTree, TreePool};
pub use vector::BudgetVec;

const PAGE: u64 = 4096;
const SMALL_BLOCK: u64 = 64 * 1024;
const LOOKUP_BASE: u64 = 2 * (FILE_LIMIT as u64 + PAGE) + SMALL_BLOCK;
const DECODER_BASE: u64 = 128 * 1024;

/// Memory allowance of one element reference lookup.
pub const LOOKUP_MEMORY_BUDGET: u64 = 1 << 30;

/// The memory budget shared by both map reads and their alignment.
#[derive(Debug)]
pub struct LookupBudget {
    usage: Arc<Mutex<Usage>>,
}

impl LookupBudget {
    /// Start one lookup, including space for two file-limit input buffers.
    pub fn new() -> Self {
        Self {
            usage: Arc::new(Mutex::new(Usage {
                live: LOOKUP_BASE,
                peak: LOOKUP_BASE,
            })),
        }
    }

    /// Observe the reservations after the alignment consumes the budget.
    #[doc(hidden)]
    pub fn stats(&self) -> LookupMemoryStats {
        LookupMemoryStats(Arc::clone(&self.usage))
    }

    /// Reserve bytes before allocating a lookup table.
    #[doc(hidden)]
    pub fn reserve(&self, bytes: u64) -> Result<MemoryLease, MemoryLimit> {
        let mut lease = self.lease();
        lease.resize(bytes)?;
        Ok(lease)
    }

    /// Create a lease for storage that starts empty.
    pub(crate) fn lease(&self) -> MemoryLease {
        MemoryLease {
            usage: Arc::clone(&self.usage),
            bytes: 0,
        }
    }

    pub(crate) fn decoder(&self, input_len: usize) -> Result<MemoryLease, MemoryLimit> {
        let len = (input_len as u64).max(8);
        let grown = len.checked_mul(2).ok_or(MemoryLimit)?;
        let bytes = heap(grown)?
            .checked_add(heap(len)?)
            .and_then(|bytes| bytes.checked_add(DECODER_BASE))
            .ok_or(MemoryLimit)?;
        self.reserve(bytes)
    }
}

impl Default for LookupBudget {
    fn default() -> Self {
        Self::new()
    }
}

/// Read-only access to the live and peak charge of one lookup.
#[doc(hidden)]
#[derive(Debug)]
pub struct LookupMemoryStats(Arc<Mutex<Usage>>);

impl LookupMemoryStats {
    /// Bytes currently reserved.
    pub fn live_bytes(&self) -> u64 {
        lock(&self.0).live
    }

    /// Highest total reservation so far.
    pub fn peak_bytes(&self) -> u64 {
        lock(&self.0).peak
    }
}

#[derive(Debug)]
struct Usage {
    live: u64,
    peak: u64,
}

fn lock(usage: &Mutex<Usage>) -> MutexGuard<'_, Usage> {
    usage.lock().unwrap_or_else(PoisonError::into_inner)
}

/// A reservation exceeded the memory allowance.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct MemoryLimit;

/// Holds a reservation for the lifetime of a lookup allocation.
#[derive(Debug)]
pub struct MemoryLease {
    usage: Arc<Mutex<Usage>>,
    bytes: u64,
}

impl MemoryLease {
    pub(crate) fn is_for(&self, budget: &LookupBudget) -> bool {
        Arc::ptr_eq(&self.usage, &budget.usage)
    }

    pub(crate) fn copy_string(&mut self, value: &str) -> Result<String, MemoryLimit> {
        let previous = self.bytes;
        let next = previous
            .checked_add(heap(value.len() as u64)?)
            .ok_or(MemoryLimit)?;
        self.resize(next)?;
        let mut owned = String::new();
        if owned.try_reserve_exact(value.len()).is_err() {
            self.release_to(previous);
            return Err(MemoryLimit);
        }
        owned.push_str(value);
        Ok(owned)
    }

    fn empty_peer(&self) -> Self {
        Self {
            usage: Arc::clone(&self.usage),
            bytes: 0,
        }
    }

    fn resize(&mut self, bytes: u64) -> Result<(), MemoryLimit> {
        let mut usage = lock(&self.usage);
        let next = (usage.live - self.bytes)
            .checked_add(bytes)
            .filter(|&total| total <= LOOKUP_MEMORY_BUDGET)
            .ok_or(MemoryLimit)?;
        usage.live = next;
        usage.peak = usage.peak.max(next);
        self.bytes = bytes;
        Ok(())
    }

    fn release_to(&mut self, bytes: u64) {
        lock(&self.usage).live -= self.bytes - bytes;
        self.bytes = bytes;
    }
}

impl Drop for MemoryLease {
    fn drop(&mut self) {
        if self.bytes != 0 {
            self.release_to(0);
        }
    }
}

fn heap(bytes: u64) -> Result<u64, MemoryLimit> {
    match bytes {
        0 => Ok(0),
        n if n < SMALL_BLOCK => Ok(((n + 31) & !15).max(32)),
        n => n
            .checked_add(32 + PAGE - 1)
            .map(|end| end & !(PAGE - 1))
            .ok_or(MemoryLimit),
    }
}

fn array(len: usize, stride: u64) -> Result<u64, MemoryLimit> {
    heap((len as u64).checked_mul(stride).ok_or(MemoryLimit)?)
}

/// Own the iterator before its reservation so destruction frees storage first.
struct WithLease<I, L> {
    iter: I,
    _lease: L,
}

impl<I: Iterator, L> Iterator for WithLease<I, L> {
    type Item = I::Item;

    fn next(&mut self) -> Option<Self::Item> {
        self.iter.next()
    }

    fn size_hint(&self) -> (usize, Option<usize>) {
        self.iter.size_hint()
    }
}

impl<I: DoubleEndedIterator, L> DoubleEndedIterator for WithLease<I, L> {
    fn next_back(&mut self) -> Option<Self::Item> {
        self.iter.next_back()
    }
}

impl<I: ExactSizeIterator, L> ExactSizeIterator for WithLease<I, L> {}
