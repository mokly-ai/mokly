//! The files whose change can repair a failed sidecar request.

use std::collections::BTreeMap;

/// Each file that a failed request read or looked for, by its logical name. The value is the
/// state of the file before the read, as `device:file:length:modified`, or none for a file that
/// the request did not find.
pub type FailedLookups = BTreeMap<String, Option<String>>;
