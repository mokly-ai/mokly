//! One ordered record of base reports during static head preparation.

use std::sync::{Mutex, MutexGuard};

mod reporters;

type Report = Box<dyn FnOnce() + Send>;

/// Holds base reports until the head ends and the dependency choice is settled.
pub struct BaseReports {
    record: Mutex<Record>,
}

impl Default for BaseReports {
    fn default() -> Self {
        Self {
            record: Mutex::new(Record {
                head_open: true,
                holding: false,
                dropped: false,
                log: Vec::new(),
                held: Vec::new(),
            }),
        }
    }
}

impl BaseReports {
    fn record(&self) -> MutexGuard<'_, Record> {
        self.record
            .lock()
            .unwrap_or_else(|error| error.into_inner())
    }

    fn deliver(&self, report: Report) {
        self.record().deliver(report);
    }

    pub(crate) fn close(&self) {
        self.record().head_open = false;
    }

    pub(crate) fn open(&self) {
        let mut record = self.record();
        record.head_open = true;
        for report in record.log.drain(..) {
            report();
        }
    }

    pub(crate) fn hold(&self) {
        self.record().holding = true;
    }

    pub(crate) fn settle(&self, keep: bool) {
        let mut record = self.record();
        record.holding = false;
        let held = std::mem::take(&mut record.held);
        if keep {
            for report in held {
                record.deliver(report);
            }
        }
    }

    pub(crate) fn drop_all(&self) {
        let mut record = self.record();
        record.dropped = true;
        record.holding = false;
        record.log.clear();
        record.held.clear();
    }

    fn dropped(&self) -> bool {
        self.record().dropped
    }
}

struct Record {
    head_open: bool,
    holding: bool,
    dropped: bool,
    log: Vec<Report>,
    held: Vec<Report>,
}

impl Record {
    fn deliver(&mut self, report: Report) {
        if self.dropped {
            return;
        }
        if self.holding {
            self.held.push(report);
        } else if self.head_open {
            report();
        } else {
            self.log.push(report);
        }
    }
}
