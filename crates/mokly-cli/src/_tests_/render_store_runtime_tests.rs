//! Only terminal current Changes state permits writing and the query owns no
//! publication. Each store fault prints its line of the cache warnings.

use std::sync::{Arc, Mutex};

use mokly_cli::output::Mode;
use mokly_compare::render_pending::{StoreObserver, StoreWarning};
use mokly_graph::document_store::EntryFault;
use mokly_graph::write_activity::WriteReadiness;
use mokly_model::public_metadata::ChangesStatus;
use mokly_server::publication::{Publications, SharedPublication};

use crate::bundle_runtime::bundle_output_tests::recorded;
use crate::serve_rebuild::serve_rebuild_tests::initial;

use super::{CurrentChanges, Reported};

#[test]
fn readiness_reads_each_current_terminal_state_without_retaining_its_publication() {
    for (status, expected) in [
        (ChangesStatus::Pending, false),
        (ChangesStatus::Preparing, false),
        (ChangesStatus::Disabled, false),
        (ChangesStatus::Ready, true),
        (ChangesStatus::Unavailable, true),
    ] {
        let query = {
            let mut snapshot = (*initial()).clone();
            snapshot.index.changes_status = status;
            let publications: Arc<dyn Publications> =
                Arc::new(SharedPublication::new(Arc::new(snapshot)));
            let query = CurrentChanges(Arc::downgrade(&publications));
            assert_eq!(query.ready(), expected, "{status:?}");
            query
        };
        assert!(
            !query.ready(),
            "the writer query must not keep a historical graph alive"
        );
    }
}

#[test]
fn damaged_entry_and_unusable_directory_print_the_cache_warning_of_each_mode() {
    let cases = [
        (
            Mode::Plain,
            StoreWarning::Entry(EntryFault::Damaged),
            "[mokly/warning] A cached document could not be reused. Rendering it again.",
        ),
        (
            Mode::Rich,
            StoreWarning::Directory,
            "  ! The rendered document cache is unavailable. Rendering without it.",
        ),
    ];
    for (mode, warning, expected) in cases {
        let messages = Arc::new(Mutex::new(vec![]));
        let observer = Reported {
            diagnostics: Arc::new(recorded(messages.clone())),
            mode,
        };
        observer.warning(warning);
        assert_eq!(*messages.lock().unwrap(), [expected], "{warning:?}");
    }
}
