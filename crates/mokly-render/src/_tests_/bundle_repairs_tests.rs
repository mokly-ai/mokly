//! A failure after a good bundle gets the places that a failed renderer missed, and a good build
//! does not.

use std::collections::BTreeSet;
use std::fs;
use std::path::Path;
use std::sync::Arc;

use mokly_catalogue::working_tree::WorkingTree;
use mokly_css::watch_inputs::WatchInputs;
use mokly_sidecar::failed_lookups::FailedLookups;
use mokly_source_interface::read_states::ReadStates;

use super::{BundleRepairs, Kept};
use crate::side::SideInputs;
use crate::watch_mapping::watch_mapping_tests::side;

fn kept(root: &Path) -> (BundleRepairs, Arc<ReadStates>) {
    let reads = Arc::new(ReadStates::new(Arc::new(WorkingTree)));
    let file = |name: &str| (name.to_owned(), None);
    let repairs = BundleRepairs::default();
    *repairs.lock() = Some(Kept {
        files: WatchInputs {
            files: BTreeSet::from(["kit/read.ts".into()]),
            ..WatchInputs::default()
        },
        reads: reads.clone(),
        places: FailedLookups::from([file("kit/created.ts"), file("kit/gone.ts")]),
        root: root.into(),
        side: SideInputs {
            source_root: root.into(),
            repository_roots: vec![root.into()],
            ..side()
        },
        tree: Arc::new(WorkingTree),
    });
    (repairs, reads)
}

#[test]
fn a_failure_gets_the_missed_places_with_their_states_and_a_good_build_gets_none() {
    let temporary = tempfile::tempdir().unwrap();
    let root = dunce::canonicalize(temporary.path()).unwrap();
    fs::create_dir(root.join("kit")).unwrap();
    let (repairs, reads) = kept(&root);
    // A graph that compiled later read this file.
    fs::write(root.join("kit/created.ts"), "").unwrap();
    reads.observe(&root.join("kit/created.ts"));
    assert!(!reads.changed(&root.join("kit/created.ts")));
    let lookups = repairs.take().unwrap();
    assert!(
        lookups
            .inputs
            .files
            .iter()
            .eq(["kit/created.ts", "kit/gone.ts", "kit/read.ts"])
    );
    assert!(reads.changed(&root.join("kit/created.ts")));
    assert!(!reads.changed(&root.join("kit/gone.ts")));
    assert!(repairs.take().is_none());

    let (repairs, reads) = kept(&root);
    reads.observe(&root.join("kit/created.ts"));
    repairs.clear();
    assert!(repairs.take().is_none());
    assert!(!reads.changed(&root.join("kit/created.ts")));
}
