//! Publication-local prop validators shared by every recorded component instance.

use std::collections::BTreeMap;

use crate::data::Props;
use crate::detail_context::invalid;
use crate::detail_validation::{accepts, compile_schema, validation_context};
use crate::prop_schema::PropSchema;
use crate::public_detail::EntryDetail;
use crate::public_records::CatalogueComponent;
use crate::read_contract::ContractViolation;
use crate::readers::ReadError;
use crate::validation::PropValidator;

/// Lazily compile each component schema at most once per publication.
pub struct UsageSchemas<'a> {
    pub(crate) components: &'a [CatalogueComponent],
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

    pub(crate) fn from_entries(
        components: &'a [CatalogueComponent],
        entries: impl IntoIterator<Item = &'a EntryDetail>,
    ) -> Self {
        let schemas = entries
            .into_iter()
            .filter_map(|entry| {
                entry
                    .prop_schema
                    .as_ref()
                    .map(|schema| (entry.entry.path.as_str(), schema))
            })
            .collect();
        Self::with_source(components, SchemaSource::Schemas(schemas))
    }

    fn with_source(components: &'a [CatalogueComponent], details: SchemaSource<'a>) -> Self {
        Self {
            components,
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

    pub(crate) fn component(&self, path: &str) -> Option<&CatalogueComponent> {
        self.by_path.get(path).copied()
    }

    pub(crate) fn validate(&mut self, path: &str, props: &Props) -> Result<(), ReadError> {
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
        if !accepts(&self.validators[path], props, &context) {
            return Err(invalid(ContractViolation::UsageProps));
        }
        Ok(())
    }
}

#[cfg(test)]
#[path = "_tests_/usage_schemas_tests.rs"]
mod usage_schemas_tests;
