//! Internal reference context retained alongside public owner-only closure evidence.

use std::collections::BTreeSet;

use mokly_model::evidence::EvidenceOwner;
use serde::Serialize;

/// One reached resource of one owner behind one set of ignore regions.
#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
pub struct ReachedResource {
    /// Resolved public target route.
    pub path: String,
    /// Logical material supplier.
    pub owner: EvidenceOwner,
    /// Ids of the ignore regions around the document reference that leads to it.
    pub ignores: BTreeSet<String>,
}

/// One reached edge with its actual logical instance, never a guessed saved variant.
#[derive(Clone, Debug, Serialize)]
pub struct ResourceReach {
    /// Resolved public target route.
    pub path: String,
    /// Logical material supplier.
    pub owner: EvidenceOwner,
    /// Exact instance key in the composed view, absent on own-root or entry references.
    pub instance_key: Option<String>,
    /// Ids of the ignore regions around the reference, as in `ReachedResource`.
    pub ignores: BTreeSet<String>,
    /// Public route of the file that writes this reference, or of the document whose renderer
    /// declares it.
    pub source: String,
    /// Authored reference spelling on that side.
    pub url: String,
}
