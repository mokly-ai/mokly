//! Contextual checks of a read file: each table record once, then each view by key.

use crate::axes::EntryKind;
use crate::detail_context::invalid;
use crate::detail_entry_read::ViewRead;
use crate::detail_read::DetailFileRead;
use crate::detail_usage_read::{self, EncodedUsage};
use crate::detail_validation::usage_props;
use crate::public_detail_file::DetailFileUsage;
use crate::read_contract::ContractViolation;
use crate::readers::ReadError;
use crate::usage_context::{instance_component, instance_schema, strictly_ascending};
use crate::usage_references::{self, InstanceRef};
use crate::usage_schemas::UsageSchemas;

/// Check the component, the local id and the props schema of each table instance once.
pub(crate) fn check_table(
    file: &DetailFileRead,
    schemas: &mut UsageSchemas<'_>,
) -> Result<(), ReadError> {
    for instance in file.instances() {
        let component = instance_component(&instance.component_id, &instance.id, schemas)?;
        let props = usage_props(&instance.props)?;
        instance_schema(component, &instance.component_id, &props, schemas)?;
    }
    Ok(())
}

/// Check one view through the keys of the table: the encoded instance order, one record for
/// each key, the slot order, and the references, cycles, slot names and regions.
pub(crate) fn check_view(
    view: &ViewRead<'_>,
    kind: EntryKind,
    schemas: &UsageSchemas<'_>,
) -> Result<(), ReadError> {
    let DetailFileUsage::Ready {
        instances,
        slots,
        ranges,
    } = view.positions()
    else {
        return Ok(());
    };
    let EncodedUsage {
        instances,
        slots,
        ranges,
    } = detail_usage_read::encoded(view.table(), instances, slots, ranges);
    if instances.windows(2).any(|pair| {
        (pair[0].order, pair[0].record.key.as_str()) >= (pair[1].order, pair[1].record.key.as_str())
    }) {
        return Err(invalid(ContractViolation::UsageOrder));
    }
    let mut records: Vec<_> = instances.iter().map(|instance| instance.record).collect();
    records.sort_by(|left, right| left.key.cmp(&right.key));
    if !strictly_ascending(records.iter().map(|record| record.key.as_str())) {
        return Err(invalid(ContractViolation::UsageOrder));
    }
    if !strictly_ascending(slots.iter().map(|slot| slot.key.as_str())) {
        return Err(invalid(ContractViolation::UsageKey));
    }
    usage_references::validate(
        records.into_iter().map(InstanceRef::of_table),
        slots,
        ranges,
        kind,
        schemas,
    )
}
