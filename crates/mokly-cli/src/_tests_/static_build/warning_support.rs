//! Assembly warning outcomes and captured phase reports.

use std::sync::{Arc, Mutex};

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_model::detail_encoding::EncodeError;
use mokly_model::fixed;
use mokly_static::error::{Error, Result};
use unimock::{MockFn, Unimock, matching};

use crate::build::BuildChanges;
use crate::static_build::PhasesMock;

use super::support::{Case, record};

#[derive(Clone, Copy, Default, Eq, PartialEq)]
pub(super) enum AssemblyCase {
    #[default]
    Silent,
    Warn,
    TooLarge,
}

impl AssemblyCase {
    pub(super) fn emit(self, warnings: &dyn Fn(Warning)) -> Result<()> {
        if self != Self::Silent {
            warnings(size_warning());
        }
        if self == Self::TooLarge {
            return Err(Error::FamilyTooLarge {
                source: EncodeError::TooLarge {
                    path: "home".into(),
                },
            });
        }
        Ok(())
    }
}

pub(super) fn size_warning() -> Warning {
    Warning {
        code: "detail-size",
        subject: WarningSubject::Entry("home".into()),
        message: fixed!(
            "Family detail exceeds 32 MiB. Move variants to another entry, or pass less nested data."
        )
        .into(),
    }
}

pub(super) type WarningReports = Arc<Mutex<Vec<Warning>>>;

/// The phase calls that the scenario reaches: `prepares` when the preparation succeeds
/// and `assembles` when assembly starts.
pub(super) fn phases(
    case: Case,
    renders: bool,
    prepares: bool,
    assembles: bool,
    events: Arc<Mutex<Vec<&'static str>>>,
    reports: WarningReports,
) -> Unimock {
    if !renders {
        return Unimock::new(());
    }
    let start = PhasesMock::start.each_call(matching!(_)).returns(());
    let written = assembles && case.fail != "assemble" && case.assembly != AssemblyCase::Silent;
    let cancelled = case.cancelled || case.fail == "interrupted install";
    let warns = !cancelled && (case.warnings || written);
    let warning_events = events.clone();
    let warnings = PhasesMock::warnings
        .some_call(matching!(_))
        .answers_arc(Arc::new(move |_, warnings| {
            record(&warning_events, "warnings");
            reports.lock().unwrap().extend_from_slice(warnings);
        }))
        .once();
    let changes = PhasesMock::changes
        .some_call(matching!((changes) if matches!(changes, BuildChanges::Ready(_))))
        .answers_arc(Arc::new(move |_, _| record(&events, "changes")));
    match (warns, case.ready && prepares) {
        (false, false) => Unimock::new(start),
        (true, false) => Unimock::new((start, warnings)),
        (false, true) => Unimock::new((start, changes)),
        (true, true) => Unimock::new((start, warnings, changes)),
    }
}
