//! Release idle processes while keeping their slots available for later requests.

use crate::error::Result;
use crate::pool::Pool;
use crate::pool_state::State;

impl Pool {
    /// End idle processes and keep the pool open for later requests.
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
            let State {
                available,
                slots,
                controls,
                source_roots,
                ..
            } = &mut *state;
            available
                .iter()
                .filter_map(|&index| {
                    let slot = slots[index].take()?;
                    controls.remove(&index);
                    source_roots.remove(&index);
                    Some(slot)
                })
                .collect::<Vec<_>>()
        };
        let mut first_error = None;
        for slot in idle {
            if let Err(failure) = self.drain_worker(slot.control.as_ref()) {
                first_error.get_or_insert(failure.kill.map_or(failure.shutdown, |error| *error));
            }
        }
        first_error.map_or(Ok(()), Err)
    }
}

#[cfg(test)]
#[path = "_tests_/pool_idle_tests.rs"]
mod pool_idle_tests;
