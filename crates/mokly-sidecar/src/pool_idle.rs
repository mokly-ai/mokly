//! Release idle processes while keeping their slots available for later requests.

use crate::error::Result;
use crate::pool::Pool;
use crate::pool_retirement::Signal;

impl Pool {
    /// End idle processes and keep the pool open for later requests. Every process gets
    /// its shutdown first, and one grace period bounds them all. Each slot takes requests
    /// again after the confirmed exit of its process.
    pub fn release_idle(&self) -> Result<()> {
        let idle = {
            let _starting = self
                .starting
                .lock()
                .unwrap_or_else(|error| error.into_inner());
            let mut state = self.lock();
            if state.stopped {
                return Ok(());
            }
            let available = std::mem::take(&mut state.available);
            let mut idle = Vec::new();
            for index in available {
                match state.slots[index].take() {
                    Some(slot) => idle.push((index, slot.into_process())),
                    None => state.available.push_back(index),
                }
            }
            idle
        };
        if idle.is_empty() {
            return Ok(());
        }
        let ending = idle
            .into_iter()
            .map(|(index, process)| {
                let sent = Signal::Shutdown.send(process.control.as_ref());
                (index, process, sent)
            })
            .collect::<Vec<_>>();
        let deadline = self.exit_deadline(Signal::Shutdown);
        let mut first_error = None;
        for (index, process, sent) in ending {
            if let Err(failure) =
                self.confirm_exit(index, process, Signal::Shutdown, sent, deadline)
            {
                first_error.get_or_insert(failure.error);
            }
            self.release(index, None, None);
        }
        first_error.map_or(Ok(()), Err)
    }
}

#[cfg(test)]
#[path = "_tests_/pool_idle_tests.rs"]
mod pool_idle_tests;
