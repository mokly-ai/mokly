//! Source-owned diagnostic text shares the pending record while head text stays immediate.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, Weak};

use mokly_cli::redaction::Message;
use mokly_model::message_text::MessageText;
use mokly_sidecar::operations::Operation;
use mokly_sidecar::storybook::MainWrites;
use mokly_sidecar::workers::Diagnostics;

use crate::diagnostic_lines::DiagnosticLines;
use crate::serve_eager_events::PreparationEvents;

pub(super) trait DiagnosticRouting: DiagnosticLines {
    fn directory(&self, root: &Path, directory: &Path) -> bool;
    fn prepare(&self, root: &Path, events: Arc<dyn PreparationEvents>);
    fn finish(&self, root: &Path, events: &Arc<dyn PreparationEvents>, accepted: bool);
    fn normal(&self, root: &Path);
}

#[derive(Default, PartialEq, Eq)]
enum Delivery {
    Pending,
    #[default]
    Normal,
    Suppressed,
}

#[derive(Default)]
struct Route {
    owner: Option<Weak<dyn PreparationEvents>>,
    delivery: Delivery,
    readers: usize,
}

type Routes = Arc<Mutex<BTreeMap<PathBuf, Route>>>;

pub(super) struct RootDiagnostics {
    inner: Arc<dyn DiagnosticLines>,
    routes: Routes,
}

impl RootDiagnostics {
    pub(super) fn new(inner: Arc<dyn DiagnosticLines>) -> Self {
        Self {
            inner,
            routes: Arc::default(),
        }
    }

    /// Open one reader of the delivery of `root`.
    fn sink(&self, root: &Path) -> Arc<RootSink> {
        self.routes
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .entry(root.into())
            .or_default()
            .readers += 1;
        Arc::new(RootSink {
            inner: self.inner.clone(),
            root: root.into(),
            routes: self.routes.clone(),
        })
    }
}

impl Diagnostics for RootDiagnostics {
    fn for_source_root(&self, root: &Path) -> Option<Arc<dyn Diagnostics>> {
        Some(self.sink(root))
    }
    fn emit(&self, message: &MessageText) {
        self.inner.emit(message);
    }
    fn timing(&self, line: &str) {
        self.inner.timing(line);
    }
    fn operation(&self, operation: Operation, pid: u32) {
        self.inner.operation(operation, pid);
    }
    fn main_writes(&self, writes: &MainWrites) {
        self.inner.main_writes(writes);
    }
}

impl DiagnosticLines for RootDiagnostics {
    fn line(&self, message: &Message) {
        self.inner.line(message);
    }
    fn lines_for_source_root(&self, root: &Path) -> Option<Arc<dyn DiagnosticLines>> {
        Some(self.sink(root))
    }
}

impl DiagnosticRouting for RootDiagnostics {
    fn directory(&self, root: &Path, directory: &Path) -> bool {
        let target = {
            let routes = self
                .routes
                .lock()
                .unwrap_or_else(|error| error.into_inner());
            match routes.get(root) {
                Some(route) if route.delivery == Delivery::Suppressed => return true,
                Some(route) if route.delivery == Delivery::Pending => {
                    route.owner.as_ref().and_then(Weak::upgrade)
                }
                _ => return false,
            }
        };
        if let Some(target) = target {
            target.opened(directory);
        }
        true
    }
    fn prepare(&self, root: &Path, events: Arc<dyn PreparationEvents>) {
        let mut routes = self
            .routes
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let route = routes.entry(root.into()).or_default();
        route.owner = Some(Arc::downgrade(&events));
        route.delivery = Delivery::Pending;
    }
    fn finish(&self, root: &Path, events: &Arc<dyn PreparationEvents>, accepted: bool) {
        let mut routes = self
            .routes
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let Some(route) = routes.get_mut(root) else {
            return;
        };
        if !route
            .owner
            .as_ref()
            .is_some_and(|owner| owner.ptr_eq(&Arc::downgrade(events)))
        {
            return;
        }
        route.delivery = if accepted {
            Delivery::Normal
        } else {
            Delivery::Suppressed
        };
        if route.readers == 0 {
            routes.remove(root);
        }
    }
    fn normal(&self, root: &Path) {
        let mut routes = self
            .routes
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        let Some(route) = routes.get_mut(root) else {
            return;
        };
        route.owner = None;
        route.delivery = Delivery::Normal;
        if route.readers == 0 {
            routes.remove(root);
        }
    }
}

struct RootSink {
    inner: Arc<dyn DiagnosticLines>,
    root: PathBuf,
    routes: Routes,
}

impl RootSink {
    /// The delivery of this root: the pending preparation, the terminal
    /// (`Some(None)`), or nothing for a suppressed preparation.
    fn route(&self) -> Option<Option<Arc<dyn PreparationEvents>>> {
        let routes = self
            .routes
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        routes
            .get(&self.root)
            .map(|route| match route.delivery {
                Delivery::Pending => route.owner.as_ref().and_then(Weak::upgrade).map(Some),
                Delivery::Normal => Some(None),
                Delivery::Suppressed => None,
            })
            .unwrap_or(Some(None))
    }
}

impl Diagnostics for RootSink {
    fn emit(&self, message: &MessageText) {
        match self.route() {
            Some(Some(events)) => events.diagnostic(Message::new().text(message)),
            Some(None) => self.inner.emit(message),
            None => {}
        }
    }
    fn timing(&self, line: &str) {
        self.inner.timing(line);
    }
    fn operation(&self, operation: Operation, pid: u32) {
        self.inner.operation(operation, pid);
    }
    fn main_writes(&self, writes: &MainWrites) {
        self.inner.main_writes(writes);
    }
}

impl DiagnosticLines for RootSink {
    fn line(&self, message: &Message) {
        match self.route() {
            Some(Some(events)) => events.diagnostic(message.clone()),
            Some(None) => self.inner.line(message),
            None => {}
        }
    }
}

impl Drop for RootSink {
    fn drop(&mut self) {
        let mut routes = self
            .routes
            .lock()
            .unwrap_or_else(|error| error.into_inner());
        if let Some(route) = routes.get_mut(&self.root) {
            route.readers -= 1;
            if route.readers == 0
                && (route.delivery != Delivery::Pending
                    || route
                        .owner
                        .as_ref()
                        .is_none_or(|owner| owner.strong_count() == 0))
            {
                routes.remove(&self.root);
            }
        }
    }
}
