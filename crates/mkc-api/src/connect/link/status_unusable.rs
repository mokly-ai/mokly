//! Count the unusable status values of one socket, and log them twice at most.

use std::fmt;

use mokly_link::wire::status::UnusableLine;
use uuid::Uuid;

/// Why the host could not use a status value as the machine sent it.
#[derive(Clone, Copy, Debug)]
pub(super) enum Unusable {
    /// The host ignored the line, for the reason that `mokly-link` gives.
    Line(UnusableLine),
    /// The retry delay passes the stored limit, so the link record keeps the limit.
    RetryClamped,
}

impl fmt::Display for Unusable {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Line(reason) => reason.fmt(formatter),
            Self::RetryClamped => formatter
                .write_str("[mkc-api/connect/link] the serve retry delay passes the stored limit"),
        }
    }
}

/// The unusable status values of one socket, across all its status channels.
///
/// A machine controls the number of its status lines, so the log volume must
/// not follow it: one warning names the first reason, and one line gives the
/// count when the status task of the socket ends.
pub(super) struct UnusableStatus {
    link_id: Uuid,
    count: u64,
}

impl UnusableStatus {
    pub(super) fn new(link_id: Uuid) -> Self {
        Self { link_id, count: 0 }
    }

    /// Count one unusable value. The first value of the socket writes a warning.
    pub(super) fn record(&mut self, reason: Unusable) {
        self.count = self.count.saturating_add(1);
        if self.count == 1 {
            tracing::warn!(link_id = %self.link_id, %reason, "unusable connect status");
        }
    }

    /// Write the count of the socket, if it has unusable values, when its status task ends.
    pub(super) fn report(&self) {
        if self.count > 0 {
            tracing::warn!(
                link_id = %self.link_id,
                count = self.count,
                "unusable connect status count"
            );
        }
    }
}
