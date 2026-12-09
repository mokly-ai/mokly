//! Order, replay, errors and retry of a channel's command pump.

#![allow(clippy::panic, clippy::unwrap_used)]

use std::pin::pin;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::task::Poll;
use std::time::Duration;
use std::{future, mem};

use futures_util::poll;
use mkc_store_interface::agent_runner_commands::QueuedRunnerCommand;
use mkc_store_interface::error;
use runner_protocol::commands::{BuiltinCommand, Command};
use runner_receiver::transport::error::Error::WriteUnusable;
use runner_receiver::{Error, StoreError};
use tokio::sync::watch;
use tokio::time;
use unimock::{MockFn, Unimock, matching};

use super::super::fixtures::{SANDBOX, control, row};
use super::super::queue::CommandQueueMock;
use super::super::seal::CommandSealMock;
use super::super::sender::{RunnerSender, RunnerSenderMock};
use super::CommandPump;

fn open_stop(row: &QueuedRunnerCommand) -> Command {
    Command::Builtin(BuiltinCommand::Stop(control(&row.command_id, &row.turn_id)))
}

fn seal() -> Arc<Unimock> {
    Arc::new(Unimock::new(
        CommandSealMock::open
            .each_call(matching!(_))
            .answers(&|_, row| Some(open_stop(row))),
    ))
}

#[derive(Default)]
struct Sends(Arc<Mutex<Vec<String>>>);

impl Sends {
    fn recording(
        &self,
        answer: impl Fn(&str) -> Result<(), Error> + Send + Sync + 'static,
    ) -> Arc<dyn RunnerSender> {
        let calls = self.0.clone();
        Arc::new(Unimock::new(
            RunnerSenderMock::send
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, command| {
                    let Command::Builtin(BuiltinCommand::Stop(control)) = command else {
                        panic!("expected a stop command");
                    };
                    let id = control.command_id.as_str();
                    calls.lock().unwrap().push(id.to_owned());
                    Box::pin(future::ready(answer(id)))
                })),
        ))
    }

    fn take(&self) -> Vec<String> {
        mem::take(&mut *self.0.lock().unwrap())
    }
}

#[tokio::test]
async fn sends_in_queue_order_once_and_resends_on_a_new_channel() {
    let waiting = Arc::new(Mutex::new(vec![row(10, "c"), row(11, "a")]));
    let queue = Arc::new(Unimock::new(
        CommandQueueMock::waiting
            .each_call(matching!(&SANDBOX))
            .answers_arc({
                let waiting = waiting.clone();
                Arc::new(move |_, _| Ok(waiting.lock().unwrap().clone()))
            }),
    ));
    let sends = Sends::default();
    let pump = CommandPump {
        sandbox: SANDBOX,
        queue,
        seal: seal(),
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
        seal: seal(),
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
    assert_eq!(sends.take(), ["c", "a"]);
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
            seal: seal(),
            sender: sends.recording(move |_| error.lock().unwrap().take().map_or(Ok(()), Err)),
        };
        let wake = watch::Sender::new(());
        assert_eq!(poll!(pin!(pump.run(wake.subscribe()))), Poll::Ready(()));
        assert_eq!(sends.take(), ["c"]);
    }
}

#[tokio::test(start_paused = true)]
async fn retries_a_failed_send_and_continues_on_the_next_wake() {
    let sends = Sends::default();
    let retries = AtomicUsize::new(0);
    let pump = CommandPump {
        sandbox: SANDBOX,
        queue: Arc::new(Unimock::new(
            CommandQueueMock::waiting
                .each_call(matching!(&SANDBOX))
                .answers(&|_, _| Ok(vec![row(10, "c"), row(11, "a"), row(12, "b")])),
        )),
        seal: seal(),
        sender: sends.recording(move |id| {
            if id == "a" && retries.fetch_add(1, Ordering::Relaxed) == 0 {
                Err(Error::Store(StoreError))
            } else {
                Ok(())
            }
        }),
    };
    let wake = watch::Sender::new(());
    let mut run = pin!(pump.run(wake.subscribe()));
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(sends.take(), ["c", "a"]);
    wake.send_replace(());
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    assert_eq!(sends.take(), ["a", "b"]);
}

#[tokio::test(start_paused = true)]
async fn doubles_failed_read_retry_delays_up_to_thirty_seconds() {
    let reads = Arc::new(AtomicUsize::new(0));
    let queue = Arc::new(Unimock::new(
        CommandQueueMock::waiting
            .each_call(matching!(&SANDBOX))
            .answers_arc({
                let reads = reads.clone();
                Arc::new(move |_, _| {
                    if reads.fetch_add(1, Ordering::Relaxed) < 7 {
                        Err(error::Error::internal_message("test read failure"))
                    } else {
                        Ok(vec![row(10, "c")])
                    }
                })
            }),
    ));
    let sends = Sends::default();
    let pump = CommandPump {
        sandbox: SANDBOX,
        queue,
        seal: seal(),
        sender: sends.recording(|_| Ok(())),
    };
    let wake = watch::Sender::new(());
    let mut run = pin!(pump.run(wake.subscribe()));
    assert_eq!(poll!(run.as_mut()), Poll::Pending);
    for (i, delay) in [1, 2, 4, 8, 16, 30, 30].into_iter().enumerate() {
        time::advance(Duration::from_secs(delay - 1)).await;
        assert_eq!(poll!(run.as_mut()), Poll::Pending);
        assert_eq!(reads.load(Ordering::Relaxed), i + 1);
        time::advance(Duration::from_secs(1)).await;
        assert_eq!(poll!(run.as_mut()), Poll::Pending);
        assert_eq!(reads.load(Ordering::Relaxed), i + 2);
    }
    assert_eq!(sends.take(), ["c"]);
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
                (row.id != 10).then(|| open_stop(row))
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
