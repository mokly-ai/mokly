//! Build matching and material inputs once after exact codec equality is proved.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_graph::cache::Artifact;
use mokly_graph::closure::Closure;
use mokly_html::composition::Composed;
use mokly_html::tree::Node;

use crate::comparison_preparation::PreparedView;
use crate::comparison_resources::Resources;
use crate::instance_policy::{self, Transparency};
use crate::material::paired_ignores;
use crate::{equal_material, matching_tree, view_material};

pub(crate) fn prepare(
    artifacts: [Option<Arc<Artifact>>; 2],
    closures: [Closure; 2],
    routes: [Option<&str>; 2],
    paths: &BTreeMap<String, String>,
    moved: bool,
    equal_document: bool,
    transparent: &Transparency,
) -> PreparedView {
    let [before, after] = documents(&artifacts);
    let nodes = [before, after].map(|document| document.map(|document| document.tree.as_slice()));
    let ignored = paired_ignores(if equal_document {
        [None, nodes[1]]
    } else {
        nodes
    });
    let material = match (moved, before, after) {
        (false, Some(_), Some(document))
            if equal_document && instance_policy::same_for(document, transparent) =>
        {
            Some(equal_material::compare(document, &ignored))
        }
        (false, Some(before), Some(after)) => Some(view_material::compare(
            before,
            after,
            [
                &format!("static/mokly-generated/{}", routes[0].unwrap_or("")),
                &format!("static/mokly-generated/{}", routes[1].unwrap_or("")),
            ],
            paths,
            &BTreeMap::new(),
            transparent,
            &ignored,
        )),
        _ => None,
    };
    let tree = |nodes: &[Node], paths: &BTreeMap<_, _>| {
        Arc::new(matching_tree::document(nodes, paths, &ignored))
    };
    let current = nodes[1].map(|nodes| tree(nodes, &BTreeMap::new()));
    let trees = if equal_document {
        [current.clone(), current]
    } else {
        [nodes[0].map(|nodes| tree(nodes, paths)), current]
    };
    PreparedView {
        recorder: None,
        artifacts,
        resources: Resources::join(closures, &ignored),
        trees,
        ignored,
        material,
        equal_document,
    }
}

/// Borrow composed documents while retaining their owning artifact handles.
pub(crate) fn documents(artifacts: &[Option<Arc<Artifact>>; 2]) -> [Option<&Composed>; 2] {
    [
        artifacts[0].as_ref().map(|artifact| {
            artifact
                .document
                .as_ref()
                .expect("the graph composes a document for every base comparison view plan")
        }),
        artifacts[1].as_ref().map(|artifact| {
            artifact
                .document
                .as_ref()
                .expect("the graph composes a document for every current comparison view plan")
        }),
    ]
}
