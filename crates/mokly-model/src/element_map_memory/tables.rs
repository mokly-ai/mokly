//! Budgeted lookup tables with deterministic size bounds.

use std::borrow::Borrow;
use std::cell::Cell;
use std::collections::btree_map::Entry;
use std::collections::{BTreeMap, HashMap, btree_map};

use super::{LookupBudget, MemoryLease, MemoryLimit, WithLease, heap};

/// A string-ID hash table that pays for all buckets before inserting entries.
pub struct BudgetHashMap<'a> {
    values: HashMap<&'a str, u32>,
    capacity: usize,
    _lease: MemoryLease,
}

impl<'a> BudgetHashMap<'a> {
    /// Reserve a fixed maximum number of distinct entries.
    pub fn with_capacity(budget: &LookupBudget, count: usize) -> Result<Self, MemoryLimit> {
        let bytes = if count == 0 {
            0
        } else {
            let buckets = ((count as u64)
                .checked_mul(8)
                .ok_or(MemoryLimit)?
                .div_ceil(7))
            .max(4)
            .checked_next_power_of_two()
            .ok_or(MemoryLimit)?;
            heap(
                buckets
                    .checked_mul(32)
                    .and_then(|n| n.checked_add(64))
                    .ok_or(MemoryLimit)?,
            )?
        };
        let lease = budget.reserve(bytes)?;
        let mut values = HashMap::new();
        if values.try_reserve(count).is_err() {
            return Err(MemoryLimit);
        }
        Ok(Self {
            values,
            capacity: count,
            _lease: lease,
        })
    }

    /// Get or insert within the prepaid capacity.
    pub fn get_or_insert_with(
        &mut self,
        key: &'a str,
        value: impl FnOnce() -> u32,
    ) -> Result<&mut u32, MemoryLimit> {
        if self.values.len() == self.capacity && !self.values.contains_key(&key) {
            return Err(MemoryLimit);
        }
        Ok(self.values.entry(key).or_insert_with(value))
    }
}

/// A prepaid pool for both maps' region indexes.
pub struct TreePool {
    remaining: Cell<u64>,
    _lease: MemoryLease,
}

impl TreePool {
    /// Reserve the region workspace before allocating either side's indexes.
    pub fn for_regions(budget: &LookupBudget, count: usize) -> Result<Self, MemoryLimit> {
        let bytes = if count == 0 {
            0
        } else {
            heap(
                (count as u64)
                    .checked_mul(512)
                    .and_then(|n| n.checked_add(4096))
                    .ok_or(MemoryLimit)?,
            )?
        };
        Ok(Self {
            remaining: Cell::new(bytes),
            _lease: budget.reserve(bytes)?,
        })
    }

    /// Create an index with a fixed entry allowance from this pool.
    pub fn tree<K: Ord, V, const KEY: u64, const VALUE: u64>(
        &self,
        count: usize,
    ) -> Result<BudgetTree<'_, K, V, KEY, VALUE>, MemoryLimit> {
        let left = self
            .remaining
            .get()
            .checked_sub(tree_bytes::<KEY, VALUE>(count)?)
            .ok_or(MemoryLimit)?;
        self.remaining.set(left);
        Ok(BudgetTree {
            values: BTreeMap::new(),
            account: TreeAccount::Prepaid {
                _pool: self,
                capacity: count,
            },
        })
    }
}

enum TreeAccount<'pool> {
    Live(MemoryLease),
    Prepaid {
        _pool: &'pool TreePool,
        capacity: usize,
    },
}

/// An insert-only ordered table with fixed key and value slot costs.
pub struct BudgetTree<'pool, K, V, const KEY: u64, const VALUE: u64> {
    values: BTreeMap<K, V>,
    account: TreeAccount<'pool>,
}

impl<K: Ord, V, const KEY: u64, const VALUE: u64> BudgetTree<'static, K, V, KEY, VALUE> {
    /// Start an empty table that pays before inserting each new entry.
    pub fn new(budget: &LookupBudget) -> Self {
        Self {
            values: BTreeMap::new(),
            account: TreeAccount::Live(budget.lease()),
        }
    }
}

impl<'pool, K: Ord, V, const KEY: u64, const VALUE: u64> BudgetTree<'pool, K, V, KEY, VALUE> {
    /// Read the number of entries.
    pub fn len(&self) -> usize {
        self.values.len()
    }

    /// Check whether the table is empty.
    pub fn is_empty(&self) -> bool {
        self.values.is_empty()
    }

    /// Read a value by key.
    pub fn get<Q: Ord + ?Sized>(&self, key: &Q) -> Option<&V>
    where
        K: Borrow<Q>,
    {
        self.values.get(key)
    }

    /// Iterate in key order.
    pub fn iter(&self) -> btree_map::Iter<'_, K, V> {
        self.values.iter()
    }

    /// Insert or replace a value.
    pub fn insert(&mut self, key: K, value: V) -> Result<(), MemoryLimit> {
        match self.entry(key)? {
            Entry::Occupied(mut entry) => {
                entry.insert(value);
            }
            Entry::Vacant(entry) => {
                entry.insert(value);
            }
        }
        Ok(())
    }

    /// Return an existing value or insert a new value after paying for it.
    pub fn get_or_insert_with(
        &mut self,
        key: K,
        value: impl FnOnce() -> V,
    ) -> Result<&mut V, MemoryLimit> {
        Ok(self.entry(key)?.or_insert_with(value))
    }

    /// Consume the table in key order and keep its reservation through iteration.
    pub fn into_entries(self) -> impl Iterator<Item = (K, V)> + use<'pool, K, V, KEY, VALUE> {
        WithLease {
            iter: self.values.into_iter(),
            _lease: self.account,
        }
    }

    fn entry(&mut self, key: K) -> Result<Entry<'_, K, V>, MemoryLimit> {
        let len = self.values.len().checked_add(1).ok_or(MemoryLimit)?;
        let entry = self.values.entry(key);
        if let Entry::Vacant(_) = entry {
            match &mut self.account {
                TreeAccount::Live(lease) => lease.resize(tree_bytes::<KEY, VALUE>(len)?)?,
                TreeAccount::Prepaid { capacity, .. } if len <= *capacity => (),
                TreeAccount::Prepaid { .. } => return Err(MemoryLimit),
            }
        }
        Ok(entry)
    }
}

/// Rust's insert-only tree has 11 slots and at least five entries per non-root node.
fn tree_bytes<const KEY: u64, const VALUE: u64>(len: usize) -> Result<u64, MemoryLimit> {
    if len == 0 {
        return Ok(0);
    }
    let nodes = 1 + (len as u64 - 1) / 5;
    let branches = (nodes + 3) / 6;
    let leaf = KEY
        .checked_add(VALUE)
        .and_then(|stride| stride.checked_mul(11))
        .and_then(|slots| slots.checked_add(32))
        .ok_or(MemoryLimit)?;
    let leaf_bytes = heap(leaf)?;
    let branch_bytes = heap(leaf.checked_add(96).ok_or(MemoryLimit)?)?;
    let leaves = (nodes - branches)
        .checked_mul(leaf_bytes)
        .ok_or(MemoryLimit)?;
    branches
        .checked_mul(branch_bytes)
        .and_then(|total| total.checked_add(leaves))
        .ok_or(MemoryLimit)
}
