//! The rebuild record of one Serve process, which the build state route reports.

use std::sync::{Mutex, MutexGuard};

use mokly_model::build_state::{BuildDiagnostic, FailedRebuild, Rebuild, RebuildState};

/// How a running rebuild ended.
#[derive(Clone, Debug, PartialEq)]
pub enum RebuildResult {
    /// Serve adopted the new catalogue.
    Succeeded,
    /// Serve kept the last good catalogue. The diagnostics are the errors that it printed.
    Failed(Vec<BuildDiagnostic>),
}

/// The newest rebuild and the failure of the newest finished rebuild.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct RebuildRecord {
    /// The newest rebuild, absent before the first one.
    pub rebuild: Option<Rebuild>,
    /// The newest finished rebuild, present only while it is a failure.
    pub failed: Option<FailedRebuild>,
}

/// The rebuild queue writes each transition, and the build state route reads the record.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = RebuildsMock))]
pub trait Rebuilds: Send + Sync {
    /// The sender of a rebuild request calls this before it queues the request, so the
    /// record counts the request before the queue can take it. With no rebuild that waits
    /// or runs, a rebuild starts to wait. A running rebuild is marked, so that its end
    /// starts the next waiting rebuild.
    fn requested(&self);
    /// A watch change or a rebuild request starts a rebuild that waits. A rebuild that
    /// already waits or runs keeps its number.
    fn waiting(&self);
    /// The waiting rebuild starts to run.
    fn running(&self);
    /// The running rebuild ends with `result`. With `next`, or after a request marked the
    /// running rebuild, the following rebuild waits from the same moment, so no reader
    /// sees an idle queue between the two.
    fn finished(&self, result: RebuildResult, next: bool);
    /// The current record.
    fn record(&self) -> RebuildRecord;
}

/// The rebuild record in process memory.
#[derive(Default)]
pub struct MemoryRebuilds(Mutex<State>);

#[derive(Default)]
struct State {
    record: RebuildRecord,
    /// A request came while the newest rebuild ran.
    followed: bool,
}

impl MemoryRebuilds {
    fn state(&self) -> MutexGuard<'_, State> {
        self.0.lock().unwrap_or_else(|error| error.into_inner())
    }
}

impl Rebuilds for MemoryRebuilds {
    fn requested(&self) {
        let mut state = self.state();
        match state.record.rebuild {
            Some(rebuild) if rebuild.state == RebuildState::Running => state.followed = true,
            Some(rebuild) if rebuild.state == RebuildState::Waiting => {}
            previous => state.record.rebuild = Some(next(previous, RebuildState::Waiting)),
        }
    }

    fn waiting(&self) {
        let record = &mut self.state().record;
        if !active(record.rebuild) {
            record.rebuild = Some(next(record.rebuild, RebuildState::Waiting));
        }
    }

    fn running(&self) {
        let record = &mut self.state().record;
        record.rebuild = Some(match record.rebuild {
            Some(rebuild) if rebuild.state == RebuildState::Waiting => Rebuild {
                state: RebuildState::Running,
                ..rebuild
            },
            Some(rebuild) if rebuild.state == RebuildState::Running => rebuild,
            previous => next(previous, RebuildState::Running),
        });
    }

    fn finished(&self, result: RebuildResult, next_waits: bool) {
        let mut state = self.state();
        let followed = std::mem::take(&mut state.followed);
        let record = &mut state.record;
        let Some(rebuild) = record.rebuild.filter(|rebuild| active(Some(*rebuild))) else {
            return;
        };
        let (state, failed) = match result {
            RebuildResult::Succeeded => (RebuildState::Succeeded, None),
            RebuildResult::Failed(diagnostics) => (
                RebuildState::Failed,
                Some(FailedRebuild {
                    number: rebuild.number,
                    diagnostics,
                }),
            ),
        };
        let finished = Rebuild { state, ..rebuild };
        record.failed = failed;
        record.rebuild = Some(if next_waits || followed {
            next(Some(finished), RebuildState::Waiting)
        } else {
            finished
        });
    }

    fn record(&self) -> RebuildRecord {
        self.state().record.clone()
    }
}

/// Whether a rebuild waits or runs.
fn active(rebuild: Option<Rebuild>) -> bool {
    rebuild.is_some_and(|rebuild| {
        matches!(rebuild.state, RebuildState::Waiting | RebuildState::Running)
    })
}

/// The rebuild after `previous`, in `state`.
fn next(previous: Option<Rebuild>, state: RebuildState) -> Rebuild {
    Rebuild {
        number: previous.map_or(1, |rebuild| rebuild.number.saturating_add(1)),
        state,
    }
}

#[cfg(test)]
#[path = "_tests_/rebuilds_tests.rs"]
mod rebuilds_tests;
