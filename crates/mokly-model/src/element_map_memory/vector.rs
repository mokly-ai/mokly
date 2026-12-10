//! Vectors with fixed slot costs and metered capacity changes.

use std::ops::{Deref, DerefMut};
use std::vec::IntoIter;

use super::{LookupBudget, MemoryLease, MemoryLimit, WithLease, array};

/// A lookup vector whose capacity is charged at a fixed cost per slot.
pub struct BudgetVec<T, const SLOT: u64> {
    values: Vec<T>,
    lease: MemoryLease,
    capacity: usize,
}

impl<T, const SLOT: u64> BudgetVec<T, SLOT> {
    /// Start an empty vector on the budget.
    pub fn new(budget: &LookupBudget) -> Self {
        Self {
            values: Vec::new(),
            lease: budget.lease(),
            capacity: 0,
        }
    }

    /// Reserve space for an exact number of slots.
    pub fn with_capacity(budget: &LookupBudget, capacity: usize) -> Result<Self, MemoryLimit> {
        let mut table = Self::new(budget);
        table.grow(capacity)?;
        Ok(table)
    }

    /// Reserve an exact length and initialize each slot.
    pub fn from_fn(
        budget: &LookupBudget,
        len: usize,
        mut value: impl FnMut() -> T,
    ) -> Result<Self, MemoryLimit> {
        let mut table = Self::with_capacity(budget, len)?;
        table.values.resize_with(len, &mut value);
        Ok(table)
    }

    /// Replace this table with an empty peer and transfer its storage.
    pub fn take(&mut self) -> Self {
        let peer = Self {
            values: Vec::new(),
            lease: self.lease.empty_peer(),
            capacity: 0,
        };
        std::mem::replace(self, peer)
    }

    /// Append a value after reserving capacity if needed.
    pub fn push(&mut self, value: T) -> Result<(), MemoryLimit> {
        if self.values.len() == self.capacity {
            let next = self
                .capacity
                .checked_add(1)
                .and_then(usize::checked_next_power_of_two)
                .ok_or(MemoryLimit)?
                .max(4);
            self.grow(next)?;
        }
        self.values.push(value);
        Ok(())
    }

    /// Append an iterator of values through the same reservation path.
    pub fn extend(&mut self, values: impl IntoIterator<Item = T>) -> Result<(), MemoryLimit> {
        for value in values {
            self.push(value)?;
        }
        Ok(())
    }

    /// Remove and return the final value.
    pub fn pop(&mut self) -> Option<T> {
        self.values.pop()
    }

    /// Remove all values while retaining the capacity.
    pub fn clear(&mut self) {
        self.values.clear();
    }

    /// Retain only the selected values, with the same capacity.
    pub fn retain(&mut self, predicate: impl FnMut(&T) -> bool) {
        self.values.retain(predicate);
    }

    /// Give the allocation and its lease to the caller. The reservation ends
    /// when the caller drops the lease.
    pub fn into_parts(self) -> (Vec<T>, MemoryLease) {
        (self.values, self.lease)
    }

    fn grow(&mut self, capacity: usize) -> Result<(), MemoryLimit> {
        if capacity <= self.capacity {
            return Ok(());
        }
        let previous = self.lease.bytes;
        let next = array(capacity, SLOT)?;
        self.lease
            .resize(previous.checked_add(next).ok_or(MemoryLimit)?)?;
        if self
            .values
            .try_reserve_exact(capacity - self.values.len())
            .is_err()
        {
            self.lease.release_to(previous);
            return Err(MemoryLimit);
        }
        self.lease.release_to(next);
        self.capacity = capacity;
        Ok(())
    }
}

impl<T, const SLOT: u64> Deref for BudgetVec<T, SLOT> {
    type Target = [T];

    fn deref(&self) -> &[T] {
        &self.values
    }
}

impl<T, const SLOT: u64> DerefMut for BudgetVec<T, SLOT> {
    fn deref_mut(&mut self) -> &mut [T] {
        &mut self.values
    }
}

/// Consuming iterator that keeps a vector's reservation live.
pub struct BudgetVecIter<T>(WithLease<IntoIter<T>, MemoryLease>);

impl<T> Iterator for BudgetVecIter<T> {
    type Item = T;

    fn next(&mut self) -> Option<T> {
        self.0.next()
    }

    fn size_hint(&self) -> (usize, Option<usize>) {
        self.0.size_hint()
    }
}

impl<T> DoubleEndedIterator for BudgetVecIter<T> {
    fn next_back(&mut self) -> Option<T> {
        self.0.next_back()
    }
}

impl<T> ExactSizeIterator for BudgetVecIter<T> {}

impl<T, const SLOT: u64> IntoIterator for BudgetVec<T, SLOT> {
    type Item = T;
    type IntoIter = BudgetVecIter<T>;

    fn into_iter(self) -> Self::IntoIter {
        BudgetVecIter(WithLease {
            iter: self.values.into_iter(),
            _lease: self.lease,
        })
    }
}

impl<'a, T, const SLOT: u64> IntoIterator for &'a BudgetVec<T, SLOT> {
    type Item = &'a T;
    type IntoIter = std::slice::Iter<'a, T>;

    fn into_iter(self) -> Self::IntoIter {
        self.values.iter()
    }
}
