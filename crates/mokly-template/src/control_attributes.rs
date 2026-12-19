//! Control attributes on a component element and their reserved prop spellings.

use mokly_model::fixed;
use mokly_model::fixed::Fixed;

/// The control attribute that keeps or removes an element.
pub const CONDITION: Fixed = fixed!("mokly-if");

/// The instance prop is reserved even on components with no HTML element.
pub const INSTANCE_PROP: &str = "moklyInstance";

const CONTROLS: &[(&str, &str)] = &[
    ("to", "to"),
    ("fragment", "fragment"),
    ("slot", "slot"),
    ("mokly-instance", INSTANCE_PROP),
    ("mokly-viewport", "moklyViewport"),
    (CONDITION.as_str(), "moklyIf"),
];

/// Whether this HTML attribute controls a component call.
pub fn is_control_attribute(name: &str) -> bool {
    CONTROLS
        .iter()
        .any(|(attribute, _)| name.eq_ignore_ascii_case(attribute))
}

/// Whether an HTML component element reserves this exact prop name.
pub fn is_control_prop(name: &str) -> bool {
    CONTROLS.iter().any(|(_, prop)| name == *prop)
}

/// The value-path consumer for one actual HTML attribute.
pub(crate) fn path_role(name: &str, component: bool) -> Option<crate::value_path::PathKind> {
    use crate::value_path::PathKind;

    if name.eq_ignore_ascii_case(CONDITION.as_str()) {
        Some(PathKind::Condition)
    } else if component && !is_control_attribute(name) {
        Some(PathKind::Prop)
    } else {
        None
    }
}
