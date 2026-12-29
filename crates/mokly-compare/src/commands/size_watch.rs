//! The byte bound of a running install: a full count each second, and an early
//! count when the free space of the volume shows a fast writer.

use std::path::Path;
use std::time::Duration;

use mokly_git::control::Clock;

use crate::cache_types::Storage;
use crate::error::{Error, InternalError, Result};
use crate::storage_tree::vanished;

/// Longest time from one full count to the next.
const COUNT_INTERVAL: Duration = Duration::from_secs(1);
/// Shortest pause after an early count that found the tree within its bound.
/// It limits the counts that another writer on the same volume can cause.
const EARLY_PAUSE: Duration = Duration::from_millis(100);

/// Checks the tree of one manager command against its byte bound.
///
/// Each count walks the complete tree, so it runs once each second. Between two
/// counts, each check reads only the free space of the volume. A fall by more
/// than the bytes that the last count left starts an early count at once. An early
/// count never moves the count of the second. It ends the install only when the
/// tree passed its bound or on a cancellation. Every other failure waits for the
/// count of the second, so an early count adds no new way to fail an install.
pub(super) struct SizeWatch<'a> {
    storage: &'a dyn Storage,
    clock: &'a dyn Clock,
    root: &'a Path,
    limit: u64,
    due: Duration,
    early: Duration,
    room: Option<Room>,
}

/// The state of the volume and the tree at the last full count.
struct Room {
    /// Free bytes of the volume, read before the count, so that a write during
    /// the count lowers the free space too.
    free: u64,
    /// Bytes that the tree could still grow within its bound.
    left: u64,
}

impl<'a> SizeWatch<'a> {
    /// A watch whose first check counts the tree.
    pub(super) fn new(
        storage: &'a dyn Storage,
        clock: &'a dyn Clock,
        root: &'a Path,
        limit: u64,
    ) -> Self {
        Self {
            storage,
            clock,
            root,
            limit,
            due: Duration::ZERO,
            early: Duration::ZERO,
            room: None,
        }
    }

    /// Fail when the tree passed its bound. Files that vanish during a count and
    /// a volume that does not report its free space never fail an install.
    pub(super) fn check(&mut self, now: Duration) -> Result<()> {
        let due = now >= self.due;
        if !due && (now < self.early || self.room.is_none()) {
            return Ok(());
        }
        let free = self.storage.free(self.root).ok();
        if !due && !self.filled(free) {
            return Ok(());
        }
        self.room = match self.storage.size(self.root, self.limit) {
            Ok(bytes) => free.map(|free| Room {
                free,
                left: self.limit.saturating_sub(bytes),
            }),
            Err(Error::Internal(InternalError::Io { source })) if due && vanished(&source) => None,
            Err(error) if due || matches!(error, Error::CacheLimit { .. } | Error::Cancelled) => {
                return Err(error);
            }
            Err(_) => {
                self.room = None;
                return Ok(());
            }
        };
        if due {
            self.due = now.saturating_add(COUNT_INTERVAL);
        } else {
            let ended = self.clock.now();
            let pause = ended.saturating_sub(now).max(EARLY_PAUSE);
            self.early = ended.saturating_add(pause);
        }
        Ok(())
    }

    /// Whether the volume lost more bytes since the last count than the tree
    /// could still grow.
    fn filled(&self, free: Option<u64>) -> bool {
        match (&self.room, free) {
            (Some(room), Some(free)) => room.free.saturating_sub(free) > room.left,
            _ => false,
        }
    }
}
