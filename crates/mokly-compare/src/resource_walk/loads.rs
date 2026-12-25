//! Tell which references of a moved view a place compares with a file of the other view.

use std::collections::{BTreeMap, BTreeSet};

use mokly_graph::closure::Closure;
use mokly_model::review_affected::ReviewSide;

use crate::material::mapped;
use crate::resource_pairing::{OpenLoads, Usage};

use super::component;

/// One written reference: the view, the file that writes it, its address, and its component.
#[derive(Eq, Ord, PartialEq, PartialOrd)]
struct Load {
    side: ReviewSide,
    source: String,
    url: String,
    component: Option<String>,
}

/// The references that the places follow. The value tells whether a place of the reference
/// compares the base file with its alias or its own path.
#[derive(Default)]
pub(super) struct Loads(BTreeMap<Load, bool>);

impl Loads {
    pub(super) fn insert(
        &mut self,
        side: ReviewSide,
        [source, url]: [&str; 2],
        component: Option<&str>,
        own: bool,
    ) {
        let load = Load {
            side,
            source: source.into(),
            url: url.into(),
            component: component.map(str::to_owned),
        };
        *self.0.entry(load).or_default() |= own;
    }

    /// The files that every reference of a component compares with another file than their alias
    /// or their own path, and the references that no place follows.
    pub(super) fn coverage(
        &self,
        closures: [&Closure; 2],
        paths: &BTreeMap<String, String>,
    ) -> (BTreeSet<Usage>, OpenLoads) {
        let mut usages = [BTreeSet::new(), BTreeSet::new()];
        let mut open = OpenLoads::new();
        let unmapped = BTreeMap::new();
        for (side, closure, paths) in [
            (ReviewSide::Before, closures[0], paths),
            (ReviewSide::After, closures[1], &unmapped),
        ] {
            for reference in &closure.references {
                let component = component(reference).map(|path| mapped(path, paths));
                let load = Load {
                    side,
                    source: reference.source.clone(),
                    url: reference.url.clone(),
                    component: component.clone(),
                };
                let own = self.0.get(&load);
                if own.is_none() {
                    open.entry((side, reference.path.clone()))
                        .or_default()
                        .insert((load.source, load.component));
                }
                usages[usize::from(own == Some(&false))].insert((
                    side,
                    reference.path.clone(),
                    component,
                ));
            }
        }
        let [kept, placed] = usages;
        (&placed - &kept, open)
    }
}
