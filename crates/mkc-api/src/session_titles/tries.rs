//! The tries of one title call, and the waits between them.

use std::thread;
use std::time::Duration;

use mkc_title_model::model::{Answer, Error, TitleModel};

/// The waits before the second and the third try, when the failed answer asks for none.
const WAITS: [Duration; 2] = [Duration::from_secs(1), Duration::from_secs(2)];

/// The longest wait that a `retry-after` header can ask for, in seconds.
const LONGEST_WAIT: u64 = 10;

/// The waits between the tries of a title call.
#[cfg_attr(test, unimock::unimock(api = SleeperMock))]
pub(crate) trait Sleeper: Send + Sync {
    /// Block the worker for `duration`.
    fn sleep(&self, duration: Duration);
}

/// The blocking sleeper of the title worker, which runs off the async reactor.
pub(crate) struct ThreadSleeper;

impl Sleeper for ThreadSleeper {
    fn sleep(&self, duration: Duration) {
        thread::sleep(duration);
    }
}

/// How the tries of one title call ended.
pub(super) enum Ending {
    /// The model named the session.
    Title(String),
    /// The model refused, with the refusal category when it named one.
    Refusal(Option<String>),
    /// The last try failed, or a try failed in a way that no later try can survive.
    Failed(Error),
}

/// Ask the model at most three times. Only a failure that can try again leads to a wait and a
/// next try: one second, then two, or the `retry-after` seconds of the failed answer, at most
/// ten. A refusal and every other failure end the tries at once.
pub(super) fn ask(model: &dyn TitleModel, sleeper: &dyn Sleeper, message: &str) -> Ending {
    let mut waits = WAITS.iter();
    loop {
        let error = match model.title(message) {
            Ok(Answer::Title(title)) => return Ending::Title(title),
            Ok(Answer::Refusal(category)) => return Ending::Refusal(category),
            Err(error) => error,
        };
        match waits.next() {
            Some(wait) if error.can_retry() => sleeper.sleep(match error.retry_after() {
                Some(seconds) => Duration::from_secs(seconds.min(LONGEST_WAIT)),
                None => *wait,
            }),
            _ => return Ending::Failed(error),
        }
    }
}
