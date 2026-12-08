//! Recorded usage keys, schemas, source locations, and input-scope ordering.

use std::collections::{BTreeMap, BTreeSet};

use crate::axes::EntryKind;
use crate::data::Props;
use crate::detail_context::invalid;
use crate::detail_validation::usage_props;
use crate::material;
use crate::public_detail::EntryDetail;
use crate::public_records::{CatalogueComponent, CatalogueComponentFields};
use crate::public_validation::hash;
use crate::read_contract::ContractViolation;
use crate::readers::ReadError;
use crate::usage::CatalogueUsage;
use crate::usage_references::{self, InstanceRef, owner_key};
use crate::usage_schemas::UsageSchemas;

/// Validate usage against the component parents of the same source side.
/// The caller supplies the base catalogue for a historical detail.
pub fn validate(
    usage: &CatalogueUsage,
    kind: EntryKind,
    components: &[CatalogueComponent],
    details: &BTreeMap<String, EntryDetail>,
) -> Result<(), ReadError> {
    validate_with(usage, kind, &mut UsageSchemas::new(components, details))
}

/// Reuse component validators across every detail in one publication.
pub fn validate_with(
    usage: &CatalogueUsage,
    kind: EntryKind,
    schemas: &mut UsageSchemas<'_>,
) -> Result<(), ReadError> {
    let CatalogueUsage::Ready {
        instances,
        slots,
        ranges,
    } = usage
    else {
        return Ok(());
    };
    if instances.iter().any(|instance| !hash(&instance.key))
        || !strictly_ascending(instances.iter().map(|instance| instance.key.as_str()))
    {
        return Err(invalid(ContractViolation::UsageOrder));
    }
    let mut orders: BTreeMap<(Option<&str>, Option<&str>), BTreeSet<u64>> = BTreeMap::new();
    for instance in instances {
        let component = instance_component(&instance.component_id, &instance.id, schemas)?;
        if material::instance_key(&instance.owner, instance.slot_key.as_deref(), &instance.id)
            != instance.key
        {
            return Err(invalid(ContractViolation::UsageKey));
        }
        let props = usage_props(&instance.props)?;
        if material::props_key(&props) != instance.props_key {
            return Err(invalid(ContractViolation::UsageKey));
        }
        instance_schema(component, &instance.component_id, &props, schemas)?;
        if instance.source.as_ref().is_some_and(|source| {
            !safe_path(&source.path)
                || source.line == 0
                || source.column == 0
                || source.line > 9_007_199_254_740_991
                || source.column > 9_007_199_254_740_991
        }) {
            return Err(invalid(ContractViolation::UsageSource));
        }
        if !orders
            .entry((owner_key(&instance.owner), instance.slot_key.as_deref()))
            .or_default()
            .insert(instance.order)
        {
            return Err(invalid(ContractViolation::UsageOrder));
        }
    }
    for order in orders.values() {
        if order.iter().copied().ne(0..order.len() as u64) {
            return Err(invalid(ContractViolation::UsageOrder));
        }
    }
    if slots.iter().any(|slot| {
        !hash(&slot.key) || material::slot_key(&slot.instance_key, &slot.name) != slot.key
    }) || !strictly_ascending(slots.iter().map(|slot| slot.key.as_str()))
    {
        return Err(invalid(ContractViolation::UsageKey));
    }
    usage_references::validate(
        instances.iter().map(InstanceRef::of_record),
        slots,
        ranges,
        kind,
        schemas,
    )
}

/// Find an instance's registered component parent and check its local id.
/// Both readers run this check once for each instance record.
pub(crate) fn instance_component<'a>(
    component_id: &str,
    id: &str,
    schemas: &UsageSchemas<'a>,
) -> Result<&'a CatalogueComponentFields, ReadError> {
    let component = schemas
        .component(component_id)
        .map(CatalogueComponent::fields)
        .ok_or_else(|| invalid(ContractViolation::UsageReference))?;
    let default_id = component.entry.path.rsplit('/').next().unwrap_or("");
    if id != default_id
        && !is_kebab_id(id)
        && !id
            .strip_prefix(default_id)
            .and_then(|suffix| suffix.strip_prefix('-'))
            .is_some_and(is_kebab_id)
    {
        return Err(invalid(ContractViolation::UsageKey));
    }
    Ok(component)
}

/// Check recorded props against the component schema, apart from a stories entry's records.
pub(crate) fn instance_schema(
    component: &CatalogueComponentFields,
    component_id: &str,
    props: &Props,
    schemas: &mut UsageSchemas<'_>,
) -> Result<(), ReadError> {
    if component.story.is_none() {
        schemas.validate(component_id, props)?;
    }
    Ok(())
}

/// Whether each key is greater than the key before it, so no key repeats.
pub(crate) fn strictly_ascending<'a>(keys: impl IntoIterator<Item = &'a str>) -> bool {
    let mut previous = None;
    keys.into_iter().all(|key| {
        let ordered = previous.is_none_or(|previous| previous < key);
        previous = Some(key);
        ordered
    })
}

fn is_kebab_id(id: &str) -> bool {
    id.split('-').all(|part| {
        !part.is_empty()
            && part
                .bytes()
                .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit())
    })
}

fn safe_path(path: &str) -> bool {
    !path.is_empty()
        && !path.starts_with('/')
        && !path.contains(['\\', ':', '\0'])
        && !path.split('/').any(|part| matches!(part, "" | "." | ".."))
}

#[cfg(test)]
#[path = "_tests_/usage_context_tests.rs"]
mod usage_context_tests;

#[cfg(test)]
#[path = "_tests_/usage_story_marker_tests.rs"]
mod usage_story_marker_tests;
