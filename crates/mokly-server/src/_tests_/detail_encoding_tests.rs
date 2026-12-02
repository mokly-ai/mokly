//! Serve reports the size warning of an encoded current family.

use std::sync::{Arc, Mutex};

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use unimock::{MockFn, Unimock, matching};

use crate::backend::{Documents, DocumentsMock};
use crate::publication_support::fixture_details;

use super::{DetailEncoder, EncodedDetails};

#[test]
fn reports_a_detail_size_warning_when_encoding_a_large_screen() {
    let mut screen = fixture_details().remove("product/browse/home").unwrap();
    let detail = Arc::make_mut(&mut screen);
    detail.entry.path = "home".into();
    detail.details.description = "a".repeat(32 * 1024 * 1024);
    let reports = Arc::new(Mutex::new(Vec::new()));
    let documents: Arc<dyn Documents> = Arc::new(Unimock::new(
        DocumentsMock::report
            .each_call(matching!(_, _))
            .answers_arc(Arc::new({
                let reports = reports.clone();
                move |_, warnings, failed| reports.lock().unwrap().push((warnings.to_vec(), failed))
            })),
    ));
    EncodedDetails.encode(&mut [screen], &documents).unwrap();
    assert_eq!(
        *reports.lock().unwrap(),
        [(
            vec![Warning {
                code: "detail-size",
                subject: WarningSubject::Entry("home".into()),
                message: "Family detail exceeds 32 MiB. Move variants to another entry, or pass less nested data.".into(),
            }],
            false
        )]
    );
}
