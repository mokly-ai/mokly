//! Keep host output on dedicated threads that may outlive shutdown.

use std::io::{self, Write};
use std::sync::{Arc, Mutex, PoisonError, mpsc};
use std::thread;
use std::time::Duration;

/// Enqueue complete output units without waiting for the stream to accept them.
pub struct Queue<T>(Arc<Mutex<Option<mpsc::Sender<T>>>>);

impl<T> Queue<T> {
    /// Hand one unit to the writer. A closed stream ignores the unit.
    pub fn send(&self, unit: T) {
        let sender = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        if let Some(sender) = &*sender {
            let _ = sender.send(unit);
        }
    }

    fn close(&self) {
        self.0.lock().unwrap_or_else(PoisonError::into_inner).take();
    }
}

/// Close a writer's queue independently of any senders that still exist.
pub struct Drain<T> {
    queue: Queue<T>,
    finished: mpsc::Receiver<()>,
}

impl<T> Drain<T> {
    /// Close the queue and return whether the writer finished within the allowance.
    pub fn finish(self, allowance: Duration) -> bool {
        self.queue.close();
        self.finished.recv_timeout(allowance).is_ok()
    }
}

impl<T> Drop for Drain<T> {
    fn drop(&mut self) {
        self.queue.close();
    }
}

/// Start a thread that writes the queued units in order until the queue ends or a write fails.
pub fn spawn<T: Send + 'static>(
    name: &str,
    mut write: impl FnMut(T) -> io::Result<()> + Send + 'static,
) -> io::Result<(Queue<T>, Drain<T>)> {
    let (send, receive) = mpsc::channel();
    let (finished, done) = mpsc::channel();
    thread::Builder::new().name(name.into()).spawn(move || {
        for unit in receive {
            if write(unit).is_err() {
                break;
            }
        }
        let _ = finished.send(());
    })?;
    let sender = Arc::new(Mutex::new(Some(send)));
    Ok((
        Queue(sender.clone()),
        Drain {
            queue: Queue(sender),
            finished: done,
        },
    ))
}

/// Open the protocol writer. Each caller flush hands a complete line to stdout.
pub fn queued_stdout(
    mut output: impl Write + Send + 'static,
) -> io::Result<(impl Write + Send, Drain<Vec<u8>>)> {
    let (queue, drain) = spawn("mokly-host-stdout", move |line: Vec<u8>| {
        output.write_all(&line)?;
        output.flush()
    })?;
    Ok((
        QueuedStdout {
            queue,
            line: Vec::new(),
        },
        drain,
    ))
}

struct QueuedStdout {
    queue: Queue<Vec<u8>>,
    line: Vec<u8>,
}

impl Write for QueuedStdout {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        self.line.extend_from_slice(bytes);
        Ok(bytes.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        if !self.line.is_empty() {
            self.queue.send(std::mem::take(&mut self.line));
        }
        Ok(())
    }
}
