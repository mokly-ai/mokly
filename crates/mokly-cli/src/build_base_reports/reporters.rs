//! Adapters record base output before the terminal and the shared cache reporter.

use std::cell::Cell;
use std::marker::PhantomData;
use std::path::{Path, PathBuf};
use std::rc::Rc;
use std::sync::Arc;

use mokly_catalogue::diagnostic::Warning;
use mokly_compare::cache_types::{ReportScope, Reporter};
use mokly_compare::comparison_steps::Step;

use crate::build::BuildChanges;
use crate::cancellation::Cancellation;
use crate::redaction::{Message, SafeText};
use crate::static_build::{Phase, Phases, RenderCount};

use super::BaseReports;

impl BaseReports {
    /// Queue comparison phase events from the base.
    pub fn phases(self: &Arc<Self>, inner: Arc<dyn Phases>) -> Arc<dyn Phases> {
        Arc::new(BasePhases {
            reports: self.clone(),
            inner,
        })
    }

    /// Queue cache announcements from source and dependency preparation.
    pub fn reporter(self: &Arc<Self>, inner: Arc<dyn Reporter>) -> Arc<dyn Reporter> {
        Arc::new(BaseReporter {
            reports: self.clone(),
            inner,
        })
    }

    /// Queue bundle cache announcements for source roots other than the head.
    pub fn bundle_reporter(
        self: &Arc<Self>,
        head_root: &Path,
        inner: Arc<dyn Reporter>,
    ) -> Arc<dyn Reporter> {
        Arc::new(BundleReporter {
            head_root: head_root.into(),
            base: BaseReporter {
                reports: self.clone(),
                inner,
            },
        })
    }

    /// Cancel base work when either the head fails or the command stops.
    pub fn cancellation(self: &Arc<Self>, command: Arc<dyn Cancellation>) -> Arc<dyn Cancellation> {
        Arc::new(BaseCancellation {
            reports: self.clone(),
            command,
        })
    }
}

struct BasePhases {
    reports: Arc<BaseReports>,
    inner: Arc<dyn Phases>,
}

impl BasePhases {
    fn report(&self, report: impl FnOnce(&dyn Phases) + Send + 'static) {
        let phases = self.inner.clone();
        self.reports
            .deliver(Box::new(move || report(phases.as_ref())));
    }
}

impl Phases for BasePhases {
    fn start(&self, phase: Phase) {
        self.report(move |phases| phases.start(phase));
    }
    fn step(&self, step: Step) {
        self.report(move |phases| phases.step(step));
    }
    fn render_count(&self, count: RenderCount) {
        self.report(move |phases| phases.render_count(count));
    }
    fn diagnostic(&self, message: &Message) {
        let message = message.clone();
        self.report(move |phases| phases.diagnostic(&message));
    }
    fn note(&self, message: &SafeText) {
        let message = message.clone();
        self.report(move |phases| phases.note(&message));
    }
    fn warnings(&self, warnings: &[Warning]) {
        self.inner.warnings(warnings);
    }
    fn changes(&self, changes: &BuildChanges) {
        self.inner.changes(changes);
    }
}

struct BaseReporter {
    reports: Arc<BaseReports>,
    inner: Arc<dyn Reporter>,
}

impl Reporter for BaseReporter {
    fn opened(&self, directory: &Path) {
        let reporter = self.inner.clone();
        let directory = directory.to_owned();
        self.reports
            .deliver(Box::new(move || reporter.opened(&directory)));
    }
}

struct BundleReporter {
    head_root: PathBuf,
    base: BaseReporter,
}

thread_local! {
    static BASE_SCOPE: Cell<bool> = const { Cell::new(false) };
}

struct SourceScope {
    previous: bool,
    _thread: PhantomData<Rc<()>>,
}

impl ReportScope for SourceScope {}

impl Drop for SourceScope {
    fn drop(&mut self) {
        BASE_SCOPE.set(self.previous);
    }
}

impl Reporter for BundleReporter {
    fn scope(&self, root: &Path) -> Option<Box<dyn ReportScope>> {
        Some(Box::new(SourceScope {
            previous: BASE_SCOPE.replace(root != self.head_root),
            _thread: PhantomData,
        }))
    }

    fn opened(&self, directory: &Path) {
        if BASE_SCOPE.get() {
            self.base.opened(directory);
        } else {
            self.base.inner.opened(directory);
        }
    }
}

struct BaseCancellation {
    reports: Arc<BaseReports>,
    command: Arc<dyn Cancellation>,
}

impl Cancellation for BaseCancellation {
    fn requested(&self) -> bool {
        self.command.requested() || self.reports.dropped()
    }

    fn interrupt(&self) -> bool {
        self.command.interrupt()
    }
}
