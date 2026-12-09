//! Serve reports the size warning of an encoded current family.

use std::sync::{Arc, Mutex};

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use unimock::{MockFn, Unimock, matching};

use crate::backend::{Documents, DocumentsMock};
use crate::publication_support::fixture_details;

use super::{DetailEncoder, EncodedDetails};

#[test]
fn reports_the_parent_component_when_a_large_variant_passes_the_limit() {
    let mut details = fixture_details();
    let parent = details.remove("components/action").unwrap();
    let mut variant = details.remove("components/action/default").unwrap();
    Arc::make_mut(&mut variant).details.description = "a".repeat(32 * 1024 * 1024);
    let reports = Arc::new(Mutex::new(Vec::new()));
    let documents: Arc<dyn Documents> = Arc::new(Unimock::new(
        DocumentsMock::report
            .each_call(matching!(_, _))
            .answers_arc(Arc::new({
                let reports = reports.clone();
                move |_, warnings, failed| reports.lock().unwrap().push((warnings.to_vec(), failed))
            })),
    ));
    EncodedDetails
        .encode(&mut [parent, variant], &documents)
        .unwrap();
    assert_eq!(
        *reports.lock().unwrap(),
        [(
            vec![Warning {
                code: "detail-size",
                subject: WarningSubject::Component("components/action".into()),
                message: "Family detail exceeds 32 MiB. Move variants to another entry, or pass less nested data.".into(),
            }],
            false
        )]
    );
}
