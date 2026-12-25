//! Tell which files each place of a moved view compares with a file of the other view.

use std::collections::{BTreeMap, BTreeSet};

use mokly_graph::closure::Closure;
use mokly_model::review_affected::ReviewSide;

use crate::material::mapped;
use crate::resource_pairing::{Place, Usage};

use super::component;

/// The references that the places follow, each with the file that writes it.
#[derive(Default)]
pub(super) struct Loads(BTreeMap<(String, Usage), bool>);

impl Loads {
    /// Record the reference of each view that leads to a place. `own` tells whether the place
    /// compares the base file with its alias or its own path.
    pub(super) fn insert(&mut self, sources: [&str; 2], place: &Place, own: bool) {
        for (side, source, path) in [
            (ReviewSide::Before, sources[0], &place.before),
            (ReviewSide::After, sources[1], &place.after),
        ] {
            let usage = (side, path.clone(), place.component.clone());
            *self.0.entry((source.into(), usage)).or_default() |= own;
        }
    }

    /// The files that every reference of a component compares with another file than their alias
    /// or their own path. One reference that no place follows keeps the file out.
    pub(super) fn placed(
        &self,
        closures: [&Closure; 2],
        paths: &BTreeMap<String, String>,
    ) -> BTreeSet<Usage> {
        let mut usages = [BTreeSet::new(), BTreeSet::new()];
        let unmapped = BTreeMap::new();
        for (side, closure, paths) in [
            (ReviewSide::Before, closures[0], paths),
            (ReviewSide::After, closures[1], &unmapped),
        ] {
            for reference in &closure.references {
                let component = component(reference).map(|path| mapped(path, paths));
                let load = (
                    reference.source.clone(),
                    (side, reference.path.clone(), component),
                );
                let placed = self.0.get(&load) == Some(&false);
                usages[usize::from(placed)].insert(load.1);
            }
        }
        let [kept, placed] = usages;
        &placed - &kept
    }
}
