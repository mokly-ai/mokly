//! Family size warnings use a component subject for component parents and an entry
//! subject for other parents.

use mokly_model::axes::EntryKind;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::public_detail::DetailEntry;

use crate::diagnostic::{Warning, WarningSubject};

const DETAIL_SIZE_MESSAGE: Fixed = fixed!(
    "Family detail exceeds 32 MiB. Move variants to another entry, or pass less nested data."
);

/// Build a size warning for the parent path with the subject for its entry kind.
/// Use a component subject for a component parent and an entry subject for other parents.
pub fn detail_size(parent: &DetailEntry) -> Warning {
    let subject = match parent.kind {
        EntryKind::Component => WarningSubject::Component(parent.path.clone()),
        EntryKind::Document | EntryKind::Page | EntryKind::Screen | EntryKind::UseCase => {
            WarningSubject::Entry(parent.path.clone())
        }
    };
    Warning {
        code: "detail-size",
        subject,
        message: DETAIL_SIZE_MESSAGE.into(),
    }
}

#[cfg(test)]
#[path = "_tests_/detail_warnings_tests.rs"]
mod detail_warnings_tests;
