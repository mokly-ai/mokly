//! Share rendered parses across documents with a byte-bounded, least recently used cache.

use std::collections::BTreeMap;
use std::sync::{Arc, LazyLock, Mutex, OnceLock, PoisonError};

use crate::parse_capacity;
use crate::parse_result::ParsedBody;

/// Keep a working set of parsed bodies below the much larger document render cache.
const MAX_BYTES: usize = 32 * 1024 * 1024;

type Key = [u8; 32];

pub(crate) trait ParseCache: Send + Sync {
    fn get_or_parse(&self, key: Key, parse: &dyn Fn() -> ParsedBody) -> Arc<ParsedBody>;
}

pub(crate) fn shared() -> &'static dyn ParseCache {
    static CACHE: LazyLock<MemoryParseCache> = LazyLock::new(|| MemoryParseCache::new(MAX_BYTES));
    &*CACHE
}

struct MemoryParseCache {
    bound: usize,
    state: Mutex<State>,
}

#[derive(Default)]
struct State {
    entries: BTreeMap<Key, Entry>,
    access: BTreeMap<u64, Key>,
    pending: BTreeMap<Key, Arc<OnceLock<Arc<ParsedBody>>>>,
    next_access: u64,
    bytes: usize,
}

struct Entry {
    parsed: Arc<ParsedBody>,
    accessed: u64,
    bytes: usize,
}

impl MemoryParseCache {
    fn new(bound: usize) -> Self {
        Self {
            bound,
            state: Mutex::default(),
        }
    }
}

impl ParseCache for MemoryParseCache {
    fn get_or_parse(&self, key: Key, parse: &dyn Fn() -> ParsedBody) -> Arc<ParsedBody> {
        let pending = {
            let mut state = self.state.lock().unwrap_or_else(PoisonError::into_inner);
            if let Some(parsed) = state.get(key) {
                return parsed;
            }
            Arc::clone(state.pending.entry(key).or_default())
        };
        let parsed = pending.get_or_init(|| {
            let parsed = Arc::new(parse());
            let bytes = parse_capacity::retained(&parsed);
            let mut state = self.state.lock().unwrap_or_else(PoisonError::into_inner);
            state.insert(key, Arc::clone(&parsed), bytes, self.bound);
            state.pending.remove(&key);
            parsed
        });
        Arc::clone(parsed)
    }
}

impl State {
    fn get(&mut self, key: Key) -> Option<Arc<ParsedBody>> {
        let entry = self.entries.get_mut(&key)?;
        self.access.remove(&entry.accessed);
        entry.accessed = self.next_access;
        self.next_access += 1;
        self.access.insert(entry.accessed, key);
        Some(Arc::clone(&entry.parsed))
    }

    fn insert(&mut self, key: Key, parsed: Arc<ParsedBody>, bytes: usize, bound: usize) {
        if bytes > bound {
            return;
        }
        while self.bytes > bound - bytes {
            let Some((_, oldest)) = self.access.pop_first() else {
                break;
            };
            if let Some(entry) = self.entries.remove(&oldest) {
                self.bytes -= entry.bytes;
            }
        }
        let accessed = self.next_access;
        self.next_access += 1;
        self.bytes += bytes;
        self.access.insert(accessed, key);
        self.entries.insert(
            key,
            Entry {
                parsed,
                accessed,
                bytes,
            },
        );
    }
}

#[cfg(test)]
#[path = "_tests_/parse_cache_tests.rs"]
mod parse_cache_tests;
