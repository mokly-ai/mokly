//! One path that a load of a Storybook `main.*` changed, as the last load left it.

use crate::serve_main_content::Content;
use crate::serve_main_limits::{Count, REBUILD_LIMIT};

/// One path as the last load left it.
#[derive(Default)]
pub(super) struct Record {
    pub(super) content: Content,
    /// A load of the last preparation read or found another content than it left.
    pub(super) changed: bool,
    /// A load of the last preparation made the path, or removed it.
    pub(super) moved: bool,
    /// A load of the present rebuild changed the path, or tried to.
    pub(super) touched: bool,
    /// The rebuilds that began since a load read or changed the path.
    pub(super) idle: u32,
    pub(super) count: Count,
}

impl Record {
    /// A preparation begins, which is the first one of its rebuild when `first` is true.
    pub(super) fn begin(&mut self, first: bool) {
        self.changed = false;
        self.moved = false;
        self.touched &= !first;
        self.idle = self.idle.saturating_add(first.into());
        self.count.begin(first);
    }

    /// The present rebuild removed the path. Later, a person can make and remove it again.
    pub(super) fn removed(&self) -> bool {
        self.touched && !self.content.present()
    }

    /// Nothing is at the path, the last ten rebuilds left it alone, and it has no count to keep.
    pub(super) fn ended(&self) -> bool {
        self.idle > REBUILD_LIMIT && !self.content.present() && self.count.zero()
    }
}
