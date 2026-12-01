//! Independent sink delivery and the last acknowledged publish file positions.

use std::sync::Arc;
use std::time::Duration;

use mkc_build_interface::error::Error;
use mkc_build_interface::log::{BuildLogChunk, BuildLogSink, BuildStream};
use tokio::sync::mpsc::{UnboundedReceiver, UnboundedSender, unbounded_channel};
use tokio::sync::oneshot;
use tokio::task::JoinHandle;
use tokio::time::{Instant, timeout_at};

use crate::failure::Failure;

pub(crate) const SINK_DRAIN_GRACE: Duration = Duration::from_secs(1);

pub(crate) enum Delivery {
    Drained,
    Conflict {
        stream: BuildStream,
        current_offset: u64,
        offsets: [u64; 2],
    },
}

/// Cancels its writer on drop. An explicit stop lets the current write settle.
pub(crate) struct SinkTask {
    join: JoinHandle<Result<Delivery, Failure>>,
    stop: Option<oneshot::Sender<()>>,
}

impl SinkTask {
    pub(crate) fn start(
        sink: Arc<dyn BuildLogSink>,
        offsets: [u64; 2],
    ) -> (UnboundedSender<BuildLogChunk>, Self) {
        let (sender, receiver) = unbounded_channel();
        let (stop, stopped) = oneshot::channel();
        let join = tokio::spawn(deliver(sink, receiver, stopped, offsets));
        (
            sender,
            Self {
                join,
                stop: Some(stop),
            },
        )
    }

    pub(crate) fn stop(&mut self) {
        if let Some(stop) = self.stop.take() {
            let _ = stop.send(());
        }
    }

    pub(crate) async fn wait(&mut self) -> Result<Delivery, Failure> {
        match (&mut self.join).await {
            Ok(result) => result,
            Err(_) => Err(Failure::Sink),
        }
    }

    pub(crate) async fn finish(&mut self, cutoff: Instant) -> Result<Delivery, Failure> {
        match timeout_at(cutoff.max(Instant::now()) + SINK_DRAIN_GRACE, self.wait()).await {
            Ok(result) => result,
            Err(_) => Err(Failure::SinkBackpressure),
        }
    }
}

impl Drop for SinkTask {
    fn drop(&mut self) {
        self.join.abort();
    }
}

async fn deliver(
    sink: Arc<dyn BuildLogSink>,
    mut receiver: UnboundedReceiver<BuildLogChunk>,
    mut stopped: oneshot::Receiver<()>,
    mut offsets: [u64; 2],
) -> Result<Delivery, Failure> {
    loop {
        let chunk = tokio::select! {
            biased;
            _ = &mut stopped => None,
            chunk = receiver.recv() => chunk,
        };
        let Some(chunk) = chunk else {
            return Ok(Delivery::Drained);
        };
        let stream = chunk.stream;
        let position = chunk.file_offsets.as_ref().and_then(|range| match stream {
            BuildStream::Stdout => Some((0, range.end)),
            BuildStream::Stderr => Some((1, range.end)),
            BuildStream::System => None,
        });
        match (sink.write(chunk).await, position) {
            (Ok(()), Some((index, end))) => offsets[index] = end,
            (Ok(()), None) => {}
            (Err(Error::PublishOffsetMismatch { current_offset }), Some((index, _))) => {
                offsets[index] = current_offset;
                return Ok(Delivery::Conflict {
                    stream,
                    current_offset,
                    offsets,
                });
            }
            (Err(_), _) => return Err(Failure::Sink),
        }
    }
}
