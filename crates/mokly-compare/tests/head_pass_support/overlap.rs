//! A composer double that shows whether two head reads run at the same time.

use std::sync::{Arc, Condvar, Mutex};

use mokly_html::composition::{ComposeRequest, Composed, Composer};
use mokly_model::review_affected::ReviewSide;

/// The start or the end of one head read.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(crate) enum Read {
    Start,
    End,
}

/// The starts and the ends of the head reads, in the order the reads made them. Each read
/// waits at its start until a second read has started. The wait has no time limit: a pass
/// that reads one view at a time never starts the second read, so the test runner's hang
/// guard stops it.
#[derive(Default)]
pub(crate) struct Overlap {
    reads: Mutex<Vec<(Read, String)>>,
    started: Condvar,
}

impl Overlap {
    /// The starts and the ends of the reads, with the entry path of each, in order.
    pub(crate) fn reads(&self) -> Vec<(Read, String)> {
        self.reads.lock().unwrap().clone()
    }

    /// Record the start of a read, then wait until a second read has started.
    fn start(&self, path: &str) {
        let mut reads = self.reads.lock().unwrap();
        reads.push((Read::Start, path.into()));
        self.started.notify_all();
        let _second = self
            .started
            .wait_while(reads, |reads| starts(reads) < 2)
            .unwrap();
    }

    fn end(&self, path: &str) {
        self.reads.lock().unwrap().push((Read::End, path.into()));
    }
}

fn starts(reads: &[(Read, String)]) -> usize {
    reads
        .iter()
        .filter(|(read, _)| *read == Read::Start)
        .count()
}

struct Held {
    inner: Arc<dyn Composer>,
    overlap: Arc<Overlap>,
}

impl Composer for Held {
    fn compose(&self, request: &ComposeRequest<'_>) -> mokly_html::error::Result<Composed> {
        let path = &request.entry.metadata.path;
        self.overlap.start(path);
        let composed = self.inner.compose(request);
        self.overlap.end(path);
        composed
    }
}

/// Wrap each side's composer, so that every composition waits until a second read has started.
pub(crate) fn hold(
    overlap: &Arc<Overlap>,
) -> impl Fn(ReviewSide, Arc<dyn Composer>) -> Arc<dyn Composer> + use<> {
    let overlap = overlap.clone();
    move |_, inner| {
        Arc::new(Held {
            inner,
            overlap: overlap.clone(),
        })
    }
}
