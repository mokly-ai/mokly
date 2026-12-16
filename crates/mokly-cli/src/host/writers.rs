//! Drain host output on dedicated threads without holding a queue lock during I/O.

use std::io;
use std::sync::{Arc, Condvar, Mutex, PoisonError, mpsc};
use std::thread;
use std::time::Duration;

/// The waiting data of one output stream.
pub(super) trait Pending: Default + Send + 'static {
    /// One unit that the writer takes before writing.
    type Unit;

    /// Take the next unit and remove it from the waiting budget.
    fn take(&mut self) -> Option<Self::Unit>;
}

/// Shared access to one writer's waiting data.
pub(super) struct Queue<Q> {
    state: Mutex<State<Q>>,
    ready: Condvar,
}

struct State<Q> {
    pending: Q,
    closed: bool,
}

impl<Q: Pending> Queue<Q> {
    /// Update the waiting data, unless this queue has closed.
    pub(super) fn enqueue<R>(&self, update: impl FnOnce(&mut Q) -> R) -> Option<R> {
        let result = {
            let mut state = self.state.lock().unwrap_or_else(PoisonError::into_inner);
            if state.closed {
                return None;
            }
            update(&mut state.pending)
        };
        self.ready.notify_one();
        Some(result)
    }

    fn next(&self) -> Option<Q::Unit> {
        let mut state = self.state.lock().unwrap_or_else(PoisonError::into_inner);
        loop {
            if let Some(unit) = state.pending.take() {
                return Some(unit);
            }
            if state.closed {
                return None;
            }
            state = self
                .ready
                .wait(state)
                .unwrap_or_else(PoisonError::into_inner);
        }
    }

    fn close(&self) {
        self.state
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .closed = true;
        self.ready.notify_one();
    }

    fn discard(&self) {
        let mut state = self.state.lock().unwrap_or_else(PoisonError::into_inner);
        state.closed = true;
        state.pending = Q::default();
    }
}

/// Close a writer's queue independently of any senders that still exist.
pub struct Drain {
    close: Box<dyn Fn() + Send + Sync>,
    finished: mpsc::Receiver<()>,
}

impl Drain {
    /// Close the queue and return whether the writer finished within the allowance.
    pub fn finish(self, allowance: Duration) -> bool {
        (self.close)();
        self.finished.recv_timeout(allowance).is_ok()
    }
}

impl Drop for Drain {
    fn drop(&mut self) {
        (self.close)();
    }
}

/// Start a named writer that drains its queue until it closes or a write fails.
pub(super) fn spawn<Q: Pending>(
    name: &str,
    mut write: impl FnMut(Q::Unit) -> io::Result<()> + Send + 'static,
) -> io::Result<(Arc<Queue<Q>>, Drain)> {
    let queue: Arc<Queue<Q>> = Arc::new(Queue {
        state: Mutex::new(State {
            pending: Q::default(),
            closed: false,
        }),
        ready: Condvar::new(),
    });
    let writer = queue.clone();
    let (finished, done) = mpsc::channel();
    thread::Builder::new().name(name.into()).spawn(move || {
        while let Some(unit) = writer.next() {
            if write(unit).is_err() {
                writer.discard();
                break;
            }
        }
        let _ = finished.send(());
    })?;
    let closer = queue.clone();
    Ok((
        queue,
        Drain {
            close: Box::new(move || closer.close()),
            finished: done,
        },
    ))
}
