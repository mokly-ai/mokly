//! The files whose change can repair a failed sidecar request.

use std::collections::BTreeMap;

use crate::results::Dependency;

/// Each file that a failed request read or looked for, by its logical name. The value is the
/// state of the file before the read, as `device:file:length:modified`, or none for a file that
/// the request did not find. A file that a PostCSS plugin read and that is gone has the state
/// `gone`, which no file has. A place without a file where Serve limits the rebuilds of a new one has
/// the state [`LIMITED`].
pub type FailedLookups = BTreeMap<String, Option<String>>;

/// The state of a place without a file where Serve limits the rebuilds of a new one.
pub const LIMITED: &str = "limited";

/// What can repair a failed PostCSS request.
#[derive(Debug, Default)]
pub struct PostcssRepairs {
    /// The files that the request read or looked for.
    pub files: FailedLookups,
    /// The folders that the plugins reported before the failure.
    pub folders: Vec<Dependency>,
}
