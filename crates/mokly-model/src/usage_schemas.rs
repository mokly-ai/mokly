//! Publication-local prop validators shared by every recorded component instance.

use std::collections::BTreeMap;

use crate::axes::EntryKind;
use crate::data::Props;
use crate::detail_context::invalid;
use crate::detail_read::DetailFileRead;
use crate::detail_validation::{accepts, compile_schema, validation_context};
use crate::prop_schema::PropSchema;
use crate::public_detail::EntryDetail;
use crate::public_records::CatalogueComponent;
use crate::read_contract::ContractViolation;
use crate::readers::ReadError;
use crate::validation::PropValidator;

/// Lazily compile each component schema at most once per publication.
pub struct UsageSchemas<'a> {
    by_path: BTreeMap<&'a str, &'a CatalogueComponent>,
    details: SchemaSource<'a>,
    validators: BTreeMap<String, PropValidator>,
    #[cfg(test)]
    compilations: usize,
}

enum SchemaSource<'a> {
    Details(&'a BTreeMap<String, EntryDetail>),
    Schemas(BTreeMap<&'a str, &'a PropSchema>),
}

impl<'a> UsageSchemas<'a> {
    /// Start a validation pass without compiling unused schemas.
    pub fn new(
        components: &'a [CatalogueComponent],
        details: &'a BTreeMap<String, EntryDetail>,
    ) -> Self {
        Self::with_source(components, SchemaSource::Details(details))
    }

    /// Take each component schema from the head of its component family file.
    pub(crate) fn from_files(
        components: &'a [CatalogueComponent],
        files: impl IntoIterator<Item = &'a DetailFileRead>,
    ) -> Self {
        let schemas = files
            .into_iter()
            .filter(|file| file.kind() == EntryKind::Component)
            .filter_map(|file| file.prop_schema().map(|schema| (file.path(), schema)))
            .collect();
        Self::with_source(components, SchemaSource::Schemas(schemas))
    }

    fn with_source(components: &'a [CatalogueComponent], details: SchemaSource<'a>) -> Self {
        Self {
            by_path: components
                .iter()
                .filter(|component| component.variant_of().is_none())
                .map(|component| (component.fields().entry.path.as_str(), component))
                .collect(),
            validators: BTreeMap::new(),
            details,
            #[cfg(test)]
            compilations: 0,
        }
    }

    /// The registered component parent at a path.
    pub(crate) fn component(&self, path: &str) -> Option<&'a CatalogueComponent> {
        self.by_path.get(path).copied()
    }

    /// Check the props of a usage record against the schema of its component.
    pub(crate) fn validate(&mut self, path: &str, props: &Props) -> Result<(), ReadError> {
        self.check(path, props, ContractViolation::UsageProps)
    }

    /// Check a component variant's own props against the schema of its parent. Props that the
    /// schema refuses fail with `PropsSchema`, as for every other member. A missing or invalid
    /// parent schema fails as for a usage record.
    pub(crate) fn validate_member(&mut self, parent: &str, props: &Props) -> Result<(), ReadError> {
        self.check(parent, props, ContractViolation::PropsSchema)
    }

    /// Compile the schema at `path` at most once, and fail with `refused` when it refuses the
    /// props.
    fn check(
        &mut self,
        path: &str,
        props: &Props,
        refused: ContractViolation,
    ) -> Result<(), ReadError> {
        #[cfg(test)]
        SCHEMA_VALIDATIONS.with(|count| count.set(count.get() + 1));
        let context = validation_context(path);
        if !self.validators.contains_key(path) {
            let schema = match &self.details {
                SchemaSource::Details(details) => details
                    .get(path)
                    .filter(|detail| detail.entry.path == path)
                    .and_then(|detail| detail.prop_schema.as_ref()),
                SchemaSource::Schemas(schemas) => schemas.get(path).copied(),
            }
            .ok_or_else(|| invalid(ContractViolation::UsageReference))?;
            let validator = match compile_schema(schema, &context) {
                Ok(validator) => validator,
                Err(_) => return Err(invalid(ContractViolation::UsageProps)),
            };
            self.validators.insert(path.into(), validator);
            #[cfg(test)]
            {
                self.compilations += 1;
            }
        }
        match self.validators.get(path) {
            Some(validator) if accepts(validator, props, &context) => Ok(()),
            _ => Err(invalid(refused)),
        }
    }
}

#[cfg(test)]
thread_local! {
    static SCHEMA_VALIDATIONS: std::cell::Cell<usize> = const { std::cell::Cell::new(0) };
}

/// Count the prop schema validations that this thread ran.
#[cfg(test)]
pub(crate) fn schema_validations() -> usize {
    SCHEMA_VALIDATIONS.with(std::cell::Cell::get)
}

#[cfg(test)]
#[path = "_tests_/usage_schemas_tests.rs"]
mod usage_schemas_tests;
