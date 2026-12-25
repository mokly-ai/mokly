//! Packed resource closure retained by a comparison capture.

use std::collections::{BTreeMap, BTreeSet};
use std::mem;

use mokly_catalogue::diagnostic::Warning;
use mokly_model::evidence::EvidenceOwner;
use serde::{Deserialize, Serialize};

use crate::allocation::ExactBytes;
use crate::closure::Closure;
use crate::document_error::Result;
use crate::packed_records;
use crate::resource_reach::{ReachedResource, ResourceReach};

/// A captured closure with compressed records and plain warnings.
pub struct PackedClosure {
    records: ExactBytes,
    warnings: Box<[Warning]>,
}

impl PackedClosure {
    /// Pack the resource closure for capture.
    pub fn pack(closure: Closure) -> Result<Self> {
        let Closure {
            warnings,
            files,
            edges,
            evidence,
            hints,
            references,
        } = closure;
        let records = packed_records::pack(&ClosureRecords {
            files,
            edges,
            evidence: evidence.into_iter().map(EvidenceRecord::from).collect(),
            hints: hints.into_iter().map(EvidenceRecord::from).collect(),
            references: references.into_iter().map(ReachRecord::from).collect(),
        })?;
        Ok(Self {
            records,
            warnings: Box::from(warnings.as_slice()),
        })
    }

    /// Restore the captured resource closure.
    pub fn unpack(&self) -> Result<Closure> {
        let ClosureRecords {
            files,
            edges,
            evidence,
            hints,
            references,
        } = packed_records::unpack(&self.records)?;
        Ok(Closure {
            warnings: self.warnings.to_vec(),
            files,
            edges,
            evidence: evidence.into_iter().map(ReachedResource::from).collect(),
            hints: hints.into_iter().map(ReachedResource::from).collect(),
            references: references.into_iter().map(ResourceReach::from).collect(),
        })
    }

    /// Charge the inline closure and all of its allocated blocks.
    pub fn retained_bytes(&self) -> usize {
        mem::size_of::<Self>()
            + self.records.retained_bytes()
            + packed_records::warning_bytes(&self.warnings)
    }
}

#[derive(Deserialize, Serialize)]
struct ClosureRecords {
    files: BTreeSet<String>,
    edges: BTreeMap<String, Vec<String>>,
    evidence: Vec<EvidenceRecord>,
    hints: Vec<EvidenceRecord>,
    references: Vec<ReachRecord>,
}

#[derive(Deserialize, Serialize)]
struct EvidenceRecord {
    path: String,
    owner: EvidenceOwnerRecord,
    ignores: BTreeSet<String>,
}

impl From<ReachedResource> for EvidenceRecord {
    fn from(evidence: ReachedResource) -> Self {
        let ReachedResource {
            path,
            owner,
            ignores,
        } = evidence;
        Self {
            path,
            owner: owner.into(),
            ignores,
        }
    }
}

impl From<EvidenceRecord> for ReachedResource {
    fn from(evidence: EvidenceRecord) -> Self {
        let EvidenceRecord {
            path,
            owner,
            ignores,
        } = evidence;
        Self {
            path,
            owner: owner.into(),
            ignores,
        }
    }
}

#[derive(Deserialize, Serialize)]
struct ReachRecord {
    path: String,
    owner: EvidenceOwnerRecord,
    instance_key: Option<String>,
    ignores: BTreeSet<String>,
    source: String,
    url: String,
}

impl From<ResourceReach> for ReachRecord {
    fn from(reach: ResourceReach) -> Self {
        let ResourceReach {
            path,
            owner,
            instance_key,
            ignores,
            source,
            url,
        } = reach;
        Self {
            path,
            owner: owner.into(),
            instance_key,
            ignores,
            source,
            url,
        }
    }
}

impl From<ReachRecord> for ResourceReach {
    fn from(reach: ReachRecord) -> Self {
        let ReachRecord {
            path,
            owner,
            instance_key,
            ignores,
            source,
            url,
        } = reach;
        Self {
            path,
            owner: owner.into(),
            instance_key,
            ignores,
            source,
            url,
        }
    }
}

#[derive(Deserialize, Serialize)]
enum EvidenceOwnerRecord {
    Entry,
    Component { path: String },
}

impl From<EvidenceOwner> for EvidenceOwnerRecord {
    fn from(owner: EvidenceOwner) -> Self {
        match owner {
            EvidenceOwner::Entry => Self::Entry,
            EvidenceOwner::Component { path } => Self::Component { path },
        }
    }
}

impl From<EvidenceOwnerRecord> for EvidenceOwner {
    fn from(owner: EvidenceOwnerRecord) -> Self {
        match owner {
            EvidenceOwnerRecord::Entry => Self::Entry,
            EvidenceOwnerRecord::Component { path } => Self::Component { path },
        }
    }
}
