//! Context, generation, and head compilation affinity rank same-root slots.

use std::cmp::Reverse;
use std::path::Path;

use crate::methods::Call;
use crate::pool_cleanup::stale_generation;
use crate::pool_preparation::Prerequisites;
use crate::pool_requests::generation;
use crate::pool_state::{Affinity, Hold, Slot, State};

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Loaded {
    Ready,
    Generation,
    Missing,
}

fn loaded(state: &State, slot: &Slot, call: &Call) -> Loaded {
    let Some(generation) = generation(call) else {
        return Loaded::Missing;
    };
    if slot
        .generations
        .get(generation)
        .is_none_or(|epoch| stale_generation(state, generation, *epoch))
    {
        Loaded::Missing
    } else if Prerequisites::for_call(call).loaded(state, slot, generation) {
        Loaded::Ready
    } else {
        Loaded::Generation
    }
}

fn matching(state: &State, call: &Call, root: &Path, outside_pass: bool) -> Option<usize> {
    state
        .available
        .iter()
        .enumerate()
        .filter(|(_, index)| !outside_pass || !state.head.candidates.contains_key(*index))
        .filter_map(|(position, index)| {
            state.slots[*index]
                .as_ref()
                .filter(|slot| slot.source_root == root)
                .map(|slot| {
                    let compilation = match call {
                        Call::Bundle(_) | Call::TransformViteCss(_) => slot.last_compilation,
                        _ => None,
                    };
                    (position, loaded(state, slot, call), compilation)
                })
        })
        .min_by_key(|(position, rank, compilation)| (*rank, Reverse(*compilation), *position))
        .map(|(position, _, _)| position)
}

pub(super) fn acquire(
    state: &mut State,
    call: &Call,
    root: &Path,
    limit: usize,
    protected: Option<usize>,
) -> Option<usize> {
    let index = if let Some(index) = call
        .postcss_context()
        .and_then(|id| state.affinity.get(id))
        .map(|affinity| affinity.index)
    {
        let position = state
            .available
            .iter()
            .position(|candidate| *candidate == index)?;
        state.available.remove(position)?
    } else {
        let reused = (!state.head.candidates.is_empty())
            .then(|| matching(state, call, root, true))
            .flatten();
        let matching = matching(state, call, root, false);
        let unspawned = state
            .available
            .iter()
            .position(|index| state.slots[*index].is_none());
        if let Some(position) = reused.or(matching).or(unspawned) {
            state.available.remove(position)?
        } else if state.allocated() < limit {
            state.free.pop_first().unwrap_or_else(|| {
                state.slots.push(None);
                state.slots.len() - 1
            })
        } else {
            let position = state
                .available
                .iter()
                .position(|index| Some(*index) != protected)
                .unwrap_or(0);
            state.available.remove(position)?
        }
    };
    bind_context(state, call, index, root);
    Some(index)
}

/// Bind the PostCSS context of `call` to slot `index` when the slot is selected, on every
/// admission path. A later request of the context then waits for this slot, also while the
/// slot still starts.
pub(super) fn bind_context(state: &mut State, call: &Call, index: usize, root: &Path) {
    if let Some(context) = call.postcss_context() {
        let hold = state
            .affinity
            .get(context)
            .filter(|affinity| affinity.index == index && affinity.source_root == root)
            .map_or(Hold::Reserved, |affinity| affinity.hold);
        state.affinity.insert(
            context.into(),
            Affinity {
                index,
                source_root: root.into(),
                hold,
            },
        );
    }
}

impl State {
    /// The process of slot `index` answered a request of `context` and stays in the pool. A
    /// context that was released during the request has no entry, or a later one of another slot.
    pub(super) fn hold_context(&mut self, context: &str, index: usize) {
        if let Some(affinity) = self.affinity.get_mut(context)
            && affinity.index == index
        {
            affinity.hold = Hold::Live;
        }
    }

    /// The process of slot `index` ended, and its plugin state with it.
    pub(super) fn end_contexts(&mut self, index: usize) {
        for affinity in self.affinity.values_mut() {
            if affinity.index == index {
                affinity.hold = Hold::Reserved;
            }
        }
    }

    /// The caller released `context`. The eager call that reserved its slot can still take it, so
    /// the slot keeps it, without the plugin state of the released one.
    pub(super) fn release_context(&mut self, context: &str) {
        let claimed = self
            .eager
            .values()
            .any(|eager| !eager.taken && eager.context.as_deref() == Some(context));
        match self.affinity.get_mut(context) {
            Some(affinity) if claimed => affinity.hold = Hold::Reserved,
            _ => {
                self.affinity.remove(context);
            }
        }
    }

    /// Slot `index` gets no process, so another slot can take the contexts that no process
    /// holds. A live context keeps the slot, because a new process would lose its plugin state
    /// without an error.
    pub(super) fn free_reserved(&mut self, index: usize) {
        self.affinity
            .retain(|_, affinity| affinity.index != index || affinity.hold == Hold::Live);
    }
}

/// Select eligible work without reserving or changing a slot.
pub(super) fn runnable(state: &State, context: Option<&str>, limit: usize) -> bool {
    if let Some(affinity) = context.and_then(|id| state.affinity.get(id)) {
        state.available.contains(&affinity.index)
    } else {
        !state.available.is_empty() || state.allocated() < limit
    }
}

#[cfg(test)]
#[path = "_tests_/pool_root_selection_tests.rs"]
mod pool_root_selection_tests;

#[cfg(test)]
#[path = "_tests_/generation_affinity/mod.rs"]
mod generation_affinity_tests;

#[cfg(test)]
#[path = "_tests_/pool_postcss_preparation_tests.rs"]
mod pool_postcss_preparation_tests;
