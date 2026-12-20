//! Family size warnings name the parent with the subject for its entry kind.

use mokly_model::axes::EntryKind;
use mokly_model::fixed;
use mokly_model::public_detail::DetailEntry;

use crate::diagnostic::{Warning, WarningSubject};

use super::detail_size;

#[test]
fn uses_component_and_entry_subjects_for_component_and_screen_parents() {
    let component = DetailEntry {
        path: "ui/button".into(),
        kind: EntryKind::Component,
        snapshot_id: None,
    };
    assert_eq!(
        detail_size(&component),
        Warning {
            code: "detail-size",
            subject: WarningSubject::Component("ui/button".into()),
            message: fixed!("Family detail exceeds 32 MiB. Move variants to another entry, or pass less nested data.").into(),
        },
    );

    let screen = DetailEntry {
        path: "product/home".into(),
        kind: EntryKind::Screen,
        snapshot_id: None,
    };
    assert_eq!(
        detail_size(&screen),
        Warning {
            code: "detail-size",
            subject: WarningSubject::Entry("product/home".into()),
            message: fixed!("Family detail exceeds 32 MiB. Move variants to another entry, or pass less nested data.").into(),
        },
    );
}
