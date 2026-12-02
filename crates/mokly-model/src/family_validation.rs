//! Reuse the index layout and component validators across a publication's current files.

use std::collections::BTreeMap;

use crate::detail_context::{invalid, validate_fence, validate_record};
use crate::detail_index::{self, Record};
use crate::projection;
use crate::public_detail::EntryDetail;
use crate::public_index::CatalogueReadModel;
use crate::read_contract::ContractViolation;
use crate::readers::ReadError;
use crate::usage_schemas::UsageSchemas;

/// Context for validating the current detail files of one publication.
pub struct FamilyValidation<'a> {
    index: &'a CatalogueReadModel,
    families: BTreeMap<&'a str, Vec<&'a str>>,
    records: BTreeMap<&'a str, Record<'a>>,
    schemas: UsageSchemas<'a>,
}

impl<'a> FamilyValidation<'a> {
    /// Index the current records and borrow schemas from the decoded component families.
    pub fn new(
        index: &'a CatalogueReadModel,
        component_entries: impl IntoIterator<Item = &'a EntryDetail>,
    ) -> Self {
        Self::with_schemas(
            index,
            UsageSchemas::from_entries(&index.components, component_entries),
        )
    }

    pub(crate) fn with_schemas(index: &'a CatalogueReadModel, schemas: UsageSchemas<'a>) -> Self {
        Self {
            index,
            families: projection::families(index),
            records: detail_index::records(index)
                .map(|record| (record.entry.path.as_str(), record))
                .collect(),
            schemas,
        }
    }

    /// Require one full decoded family in index order, then validate its members.
    pub fn validate_family(&mut self, entries: &[EntryDetail]) -> Result<(), ReadError> {
        let parent = entries
            .first()
            .ok_or_else(|| invalid(ContractViolation::DetailPath))?;
        let members = self
            .families
            .get(parent.entry.path.as_str())
            .ok_or_else(|| invalid(ContractViolation::DetailFence))?;
        if entries
            .iter()
            .map(|entry| entry.entry.path.as_str())
            .ne(members.iter().copied())
        {
            return Err(invalid(ContractViolation::DetailFence));
        }
        for entry in entries {
            validate_fence(entry, self.index)?;
            let record = self
                .records
                .get(entry.entry.path.as_str())
                .filter(|record| record.kind == entry.entry.kind)
                .ok_or_else(|| invalid(ContractViolation::DetailKind))?;
            let detail_id = match record.variant_of {
                Some(path) => self
                    .records
                    .get(path)
                    .filter(|parent| parent.kind == record.kind)
                    .and_then(|parent| parent.detail_id),
                None => record.detail_id,
            };
            validate_record(entry, record, detail_id, &mut self.schemas)?;
        }
        Ok(())
    }
}
