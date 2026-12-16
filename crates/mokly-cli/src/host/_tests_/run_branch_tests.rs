//! Check the branch updates that the running host sends after a Git poll.

use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use mokly_link::wire::Branch;
use tokio::sync::{mpsc, oneshot};
use unimock::{MockFn, Unimock, matching};

use crate::connect::backoff::Pause;
use crate::connect::checkout::{BranchValue, CheckoutReaderMock};
use crate::connect::stop::Stop;
use crate::host::protocol_capture::Capture;
use crate::host::run::{HostRun, Services};

use super::run_fixture::{Fixture, prepared};

#[tokio::test(start_paused = true)]
async fn host_publishes_changed_and_invalid_branches() {
    let output = Capture::default();
    let (fixture, mut starts) = Fixture::new(&output);
    let (send, input) = mpsc::channel(1);
    let (poll, mut polls) = mpsc::unbounded_channel();
    let pause = ControlledPause(poll);
    let checkout_reader = Unimock::new((
        CheckoutReaderMock::head.stub(|each| {
            each.call(matching!(_))
                .answers(&|_, _| Ok(b"ref: refs/heads/feature\n".to_vec()))
                .once()
                .then()
                .answers(&|_, _| Ok(b"ref: refs/heads/\xff\n".to_vec()))
                .once();
        }),
        CheckoutReaderMock::branch.stub(|each| {
            each.call(matching!(_))
                .answers(&|_, _| Ok(BranchValue::Named(Branch::new("feature").unwrap())))
                .once()
                .then()
                .answers(&|_, _| Ok(BranchValue::Invalid(b"\xff".to_vec())))
                .once();
        }),
    ));
    let services = Services {
        checkout_reader: Arc::new(checkout_reader),
        branch_pause: &pause,
        ..fixture.services()
    };
    let prepared = prepared();
    let stop = Stop::default();
    let run = services.run(&prepared, input, Box::new(output.clone()), &stop);
    let drive = async {
        let child = starts.recv().await.unwrap();
        let first = polls.recv().await.unwrap();
        output.take();

        first.send(()).unwrap();
        let second = polls.recv().await.unwrap();
        assert_eq!(
            output.take(),
            ["{\"type\":\"branch\",\"branch\":\"feature\"}\n"]
        );

        second.send(()).unwrap();
        let _waiting = polls.recv().await.unwrap();
        assert_eq!(output.take(), ["{\"type\":\"branch\",\"branch\":null}\n"]);

        drop(send);
        child.goodbye_at_stop.await.unwrap();
        child.release.send(()).unwrap();
    };

    let (status, ()) = tokio::join!(run, drive);
    assert_eq!(status, 0);
}

struct ControlledPause(mpsc::UnboundedSender<oneshot::Sender<()>>);

#[async_trait]
impl Pause for ControlledPause {
    async fn wait(&self, _: Duration) {
        let (release, waiting) = oneshot::channel();
        self.0.send(release).unwrap();
        let _ = waiting.await;
    }
}
