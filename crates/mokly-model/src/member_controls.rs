//! The prop schema, controls and control order that one family member uses.

use std::collections::{BTreeMap, BTreeSet};

use crate::controls::ComponentControl;
use crate::prop_schema::PropSchema;
use crate::public_detail::EntryDetail;

/// The editable fields of one visual family member: the family's prop schema and control
/// order, and the member's own controls when it holds them, else the family's controls.
///
/// Only a current component variant holds its own controls, and only when they differ from
/// the controls of its family. Every other member uses the controls of its family.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct MemberControls<'a> {
    /// The family's prop schema.
    pub prop_schema: &'a PropSchema,
    /// The member's own controls, or the family's controls.
    pub controls: &'a BTreeMap<String, ComponentControl>,
    /// The family's editable keys in declaration order.
    pub control_order: &'a [String],
}

impl<'a> MemberControls<'a> {
    /// Resolve a member from the head fields of its family and its own controls. `None` when
    /// the family holds no schema, controls or control order, as for a page.
    pub fn resolve(
        prop_schema: Option<&'a PropSchema>,
        controls: Option<&'a BTreeMap<String, ComponentControl>>,
        control_order: Option<&'a [String]>,
        own_controls: Option<&'a BTreeMap<String, ComponentControl>>,
    ) -> Option<Self> {
        let family_controls = controls?;
        Some(Self {
            prop_schema: prop_schema?,
            controls: own_controls.unwrap_or(family_controls),
            control_order: control_order?,
        })
    }

    /// Resolve an in-memory member. A screen, a component parent and a removed visual entry
    /// hold a copy of each head field. A current component variant holds no schema and no
    /// control order, so `family_parent`, the detail of its family parent, supplies them, and
    /// its own controls replace the parent's when it holds them.
    pub fn of_detail(
        member: &'a EntryDetail,
        family_parent: Option<&'a EntryDetail>,
    ) -> Option<Self> {
        if member.prop_schema.is_some() {
            return Self::resolve(
                member.prop_schema.as_ref(),
                member.controls.as_ref(),
                member.control_order.as_deref(),
                None,
            );
        }
        let parent = family_parent?;
        Self::resolve(
            parent.prop_schema.as_ref(),
            parent.controls.as_ref(),
            parent.control_order.as_deref(),
            member.controls.as_ref(),
        )
    }

    /// Whether the controls hold one control for each key of the control order, and no other.
    pub(crate) fn match_order(&self) -> bool {
        match_order(self.controls, self.control_order)
    }
}

/// Whether `order` names each key once, and `controls` hold one control for each key of
/// `order` and no other.
pub(crate) fn match_order(controls: &BTreeMap<String, ComponentControl>, order: &[String]) -> bool {
    order.len() == controls.len()
        && order.iter().collect::<BTreeSet<_>>().len() == order.len()
        && order.iter().all(|key| controls.contains_key(key))
}
