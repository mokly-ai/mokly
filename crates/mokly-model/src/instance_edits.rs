//! Temporary prop edits of component instances inside one rendered view.

use std::collections::{BTreeMap, BTreeSet};

use crate::data::Props;

/// The edits of a render by instance key. The key names the same instance in each
/// viewport and scheme, because it covers the instance's owner and id, never its props.
pub type InstanceEdits = BTreeMap<String, InstanceEdit>;

/// The edited top-level props of one instance.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct InstanceEdit {
    /// The instance's component. An edit never applies to another component.
    pub component_path: String,
    /// The values that replace the instance's own values.
    pub set: Props,
    /// The optional props that the instance leaves out.
    pub unset: BTreeSet<String>,
}

impl InstanceEdit {
    /// Apply the edit to the props that the view gives the instance.
    pub fn apply(&self, props: &mut Props) {
        props.retain(|name, _| !self.unset.contains(name));
        props.extend(self.set.clone());
    }
}
