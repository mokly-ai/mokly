//! Reuse the index layout and component validators across a publication's current files.

use std::collections::BTreeMap;

use crate::detail_context::{invalid, validate_fence, validate_member_record};
use crate::detail_fields::MemberFields;
use crate::detail_index::{self, Record};
use crate::detail_read::DetailFileRead;
use crate::detail_view_check;
use crate::projection;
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
    /// Index the current records and take each component schema from the head of its
    /// component family file.
    pub fn new(
        index: &'a CatalogueReadModel,
        component_files: impl IntoIterator<Item = &'a DetailFileRead>,
    ) -> Self {
        Self::with_schemas(
            index,
            UsageSchemas::from_files(&index.components, component_files),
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

    /// Require one full family in index order. Check the fence once, each entry against its
    /// index record, each table record once, and each view through the keys of the table.
    pub fn validate_family(&mut self, file: &DetailFileRead) -> Result<(), ReadError> {
        let members = self
            .families
            .get(file.path())
            .ok_or_else(|| invalid(ContractViolation::DetailFence))?;
        if file
            .entries()
            .map(|entry| entry.path())
            .ne(members.iter().copied())
        {
            return Err(invalid(ContractViolation::DetailFence));
        }
        validate_fence(
            file.identity(),
            file.revision(),
            file.snapshot_id(),
            self.index,
        )?;
        for entry in file.entries() {
            let record = self
                .records
                .get(entry.path())
                .filter(|record| record.kind == entry.kind())
                .ok_or_else(|| invalid(ContractViolation::DetailKind))?;
            let detail_id = match record.variant_of {
                Some(path) => self
                    .records
                    .get(path)
                    .filter(|parent| parent.kind == record.kind)
                    .and_then(|parent| parent.detail_id),
                None => record.detail_id,
            };
            let member =
                MemberFields::of_entry(file.detail_id(), file.revision().is_some(), &entry);
            validate_member_record(&member, record, detail_id, &mut self.schemas)?;
        }
        detail_view_check::check_table(file, &mut self.schemas)?;
        for entry in file.entries() {
            if self
                .records
                .get(entry.path())
                .is_some_and(|record| record.visual.is_some())
            {
                for view in entry.views() {
                    detail_view_check::check_view(&view, entry.kind(), &self.schemas)?;
                }
            }
        }
        Ok(())
    }
}

#[cfg(test)]
#[path = "_tests_/family_validation_tests.rs"]
mod family_validation_tests;
