//! One view of the bytes that a published document holds, for every rule that depends on them.

use std::slice;

use crate::tree::{self, Node, Region, RegionKind};

/// Whether the published bytes hold a marker for the region.
pub(crate) fn publishes_marker(region: &Region) -> bool {
    matches!(
        region.kind,
        RegionKind::Instance { .. } | RegionKind::Slot { .. }
    )
}

/// The first node with published bytes, through regions without a marker.
pub(crate) fn first_written(nodes: &[Node]) -> Option<&Node> {
    tree::walk(nodes).find(|node| match node {
        Node::Text(text) => !text.is_empty(),
        Node::Region { region, .. } => publishes_marker(region),
        _ => true,
    })
}

/// Whether a node contributes published content or a marker.
pub(crate) fn writes_bytes(node: &Node) -> bool {
    first_written(slice::from_ref(node)).is_some()
}
