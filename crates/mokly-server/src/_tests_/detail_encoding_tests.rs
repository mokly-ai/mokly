//! Serve reports the size warning of an encoded current family.

use std::sync::{Arc, Mutex};

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_model::fixed;
use unimock::{MockFn, Unimock, matching};

use crate::backend::{Documents, DocumentsMock};
use crate::publication_support::fixture_details;

use super::{DetailEncoder, EncodedDetails};

#[test]
fn reports_entry_and_component_subjects_for_large_screen_and_component_families() {
    let mut details = fixture_details();
    let reports = Arc::new(Mutex::new(Vec::new()));
    let documents: Arc<dyn Documents> = Arc::new(Unimock::new(
        DocumentsMock::report
            .each_call(matching!(_, _))
            .answers_arc(Arc::new({
                let reports = reports.clone();
                move |_, warnings, failed| reports.lock().unwrap().push((warnings.to_vec(), failed))
            })),
    ));
    for (parent_path, variant_path) in [
        ("product/browse/home", "product/browse/home/empty"),
        ("components/action", "components/action/default"),
    ] {
        let parent = details.remove(parent_path).unwrap();
        let mut variant = details.remove(variant_path).unwrap();
        Arc::make_mut(&mut variant).details.description = "a".repeat(32 * 1024 * 1024);
        EncodedDetails
            .encode(&mut [parent, variant], &documents)
            .unwrap();
    }
    assert_eq!(
        *reports.lock().unwrap(),
        [
            (
                vec![Warning {
                    code: "detail-size",
                    subject: WarningSubject::Entry("product/browse/home".into()),
                    message: fixed!("Family detail exceeds 32 MiB. Move variants to another entry, or pass less nested data.").into(),
                }],
                false,
            ),
            (
                vec![Warning {
                    code: "detail-size",
                    subject: WarningSubject::Component("components/action".into()),
                    message: fixed!("Family detail exceeds 32 MiB. Move variants to another entry, or pass less nested data.").into(),
                }],
                false,
            ),
        ]
    );
}
