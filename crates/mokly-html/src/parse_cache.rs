//! Share rendered parses across documents with a byte-bounded, least recently used cache.

use std::collections::BTreeMap;
use std::sync::{Arc, LazyLock, Mutex, OnceLock, PoisonError};

use crate::parse_capacity;
use crate::parse_result::ParsedBody;

/// Keep a working set of parsed bodies below the much larger document render cache.
const MAX_BYTES: usize = 32 * 1024 * 1024;

type Key = [u8; 32];

/// Shares parsed bodies and work in progress across composition requests.
pub(crate) trait ParseCache: Send + Sync {
    /// Look up a body and register as a user of its pending parse on a miss.
    fn register(&self, key: Key) -> ParseRequest<'_>;
}

/// The process-wide cache for parsed bodies.
pub(crate) fn shared() -> &'static dyn ParseCache {
    static CACHE: LazyLock<MemoryParseCache> = LazyLock::new(|| MemoryParseCache::new(MAX_BYTES));
    &*CACHE
}

/// A byte-bounded store for parsed bodies and their pending parses.
pub(crate) struct MemoryParseCache {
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
    fn register(&self, key: Key) -> ParseRequest<'_> {
        let mut state = self.state.lock().unwrap_or_else(PoisonError::into_inner);
        if let Some(parsed) = state.get(key) {
            return ParseRequest::Cached(parsed);
        }
        ParseRequest::Pending {
            cache: self,
            key,
            cell: Arc::clone(state.pending.entry(key).or_default()),
        }
    }
}

/// A registered lookup that can finish outside the cache state lock.
pub(crate) enum ParseRequest<'a> {
    /// The body was already parsed when this request registered.
    Cached(Arc<ParsedBody>),
    /// The body remains to be parsed or is being parsed by another request.
    Pending {
        /// The cache that stores the completed parse.
        cache: &'a MemoryParseCache,
        /// The key that identifies the requested body.
        key: Key,
        /// The cell that keeps the result for registered requests.
        cell: Arc<OnceLock<Arc<ParsedBody>>>,
    },
}

impl ParseRequest<'_> {
    /// Return the cached body or share the result of the pending parse.
    pub(crate) fn wait(self, parse: &dyn Fn() -> ParsedBody) -> Arc<ParsedBody> {
        let (cache, key, cell) = match self {
            Self::Cached(parsed) => return parsed,
            Self::Pending { cache, key, cell } => (cache, key, cell),
        };
        let parsed = cell.get_or_init(|| {
            let parsed = Arc::new(parse());
            let bytes = parse_capacity::retained(&parsed);
            let mut state = cache.state.lock().unwrap_or_else(PoisonError::into_inner);
            state.insert(key, Arc::clone(&parsed), bytes, cache.bound);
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
