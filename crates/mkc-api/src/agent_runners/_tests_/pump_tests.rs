//! Order, replay and errors of a channel's command pump.

#![allow(clippy::unwrap_used)]

use std::pin::pin;
use std::sync::{Arc, Mutex};
use std::task::Poll;

use futures_util::poll;
use runner_receiver::Error;
use runner_receiver::transport::error::Error::WriteUnusable;
use tokio::sync::watch;
use unimock::{MockFn, Unimock, matching};

use super::super::fixtures::{SANDBOX, row};
use super::super::queue::CommandQueueMock;
use super::super::seal::CommandSealMock;
use super::CommandPump;
use super::fixture::{Sends, live_queue, open_message, open_stop, seal};

#[tokio::test]
async fn sends_in_queue_order_once_and_resends_on_a_new_channel() {
    let waiting = Arc::new(Mutex::new(vec![row(10, "c"), row(11, "a")]));
    let sends = Sends::default();
    let pump = CommandPump {
        sandbox: SANDBOX,
        queue: live_queue(waiting.clone()),
        seal: seal(open_message),
        sender: sends.recording(|_| Ok(())),
    };
    let wake = watch::Sender::new(());
    {
        let mut run = pin!(pump.run(wake.subscribe()));
        assert_eq!(poll!(run.as_mut()), Poll::Pending);
        assert_eq!(sends.take(), ["c", "a"]);
        waiting.lock().unwrap().push(row(12, "b"));
        wake.send_replace(());
        assert_eq!(poll!(run.as_mut()), Poll::Pending);
        assert_eq!(sends.take(), ["b"]);
    }
    let new_channel = watch::Sender::new(());
    assert_eq!(
        poll!(pin!(pump.run(new_channel.subscribe()))),
        Poll::Pending
    );
    assert_eq!(sends.take(), ["c", "a", "b"]);
}

#[tokio::test]
async fn removes_an_ended_command_and_sends_the_next_one() {
    let deleted = Arc::new(Mutex::new(Vec::new()));
    let queue = Arc::new(Unimock::new((
        CommandQueueMock::waiting
            .some_call(matching!(&SANDBOX))
            .returns(Ok(vec![row(10, "c"), row(11, "a")])),
        CommandQueueMock::delete
            .each_call(matching!(_, _))
            .answers_arc({
                let deleted = deleted.clone();
                Arc::new(move |_, sandbox, id| {
                    deleted.lock().unwrap().push((sandbox, id));
                    Ok(())
                })
            }),
    )));
    let sends = Sends::default();
    let pump = CommandPump {
        sandbox: SANDBOX,
        queue,
        seal: seal(open_stop),
        sender: sends.recording(|id| {
            if id == "c" {
                Err(Error::TurnEnded)
            } else {
                Ok(())
            }
        }),
    };
    let wake = watch::Sender::new(());
    assert_eq!(poll!(pin!(pump.run(wake.subscribe()))), Poll::Pending);
    let mut attempted = sends.take();
    attempted.sort();
    assert_eq!(attempted, ["a", "c"]);
    assert_eq!(*deleted.lock().unwrap(), [(SANDBOX, 10)]);
}

#[tokio::test]
async fn closes_the_pump_on_closed_or_transport_error() {
    for error in [Error::Closed, Error::Transport(WriteUnusable)] {
        let error = Mutex::new(Some(error));
        let sends = Sends::default();
        let pump = CommandPump {
            sandbox: SANDBOX,
            queue: Arc::new(Unimock::new(
                CommandQueueMock::waiting
                    .some_call(matching!(&SANDBOX))
                    .returns(Ok(vec![row(10, "c"), row(11, "a")])),
            )),
            seal: seal(open_message),
            sender: sends.recording(move |_| error.lock().unwrap().take().map_or(Ok(()), Err)),
        };
        let wake = watch::Sender::new(());
        assert_eq!(poll!(pin!(pump.run(wake.subscribe()))), Poll::Ready(()));
        assert_eq!(sends.take(), ["c"]);
    }
}

#[tokio::test]
async fn skips_unopenable_and_rejected_rows_for_the_rest_of_the_channel() {
    let sends = Sends::default();
    let opens = Arc::new(Mutex::new(Vec::new()));
    let seal = Arc::new(Unimock::new(
        CommandSealMock::open.each_call(matching!(_)).answers_arc({
            let opens = opens.clone();
            Arc::new(move |_, row| {
                opens.lock().unwrap().push(row.id);
                (row.id != 10).then(|| open_message(row))
            })
        }),
    ));
    let pump = CommandPump {
        sandbox: SANDBOX,
        queue: Arc::new(Unimock::new(
            CommandQueueMock::waiting
                .each_call(matching!(&SANDBOX))
                .answers(&|_, _| Ok(vec![row(10, "c"), row(11, "a"), row(12, "b")])),
        )),
        seal,
        sender: sends.recording(|id| {
            if id == "a" {
                Err(Error::CapabilityNotAccepted)
            } else {
                Ok(())
            }
        }),
    };
    let wake = watch::Sender::new(());
    let mut run = pin!(pump.run(wake.subscribe()));
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(sends.take(), ["a", "b"]);
    wake.send_replace(());
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert!(sends.take().is_empty());
    assert_eq!(*opens.lock().unwrap(), [10, 11, 12, 11, 12]);
}
