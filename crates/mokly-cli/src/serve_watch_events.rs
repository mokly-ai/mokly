//! Event classification and directory IO run outside the async serving task.

use std::sync::{Arc, Mutex};

use mokly_server::error::ServerError;
use mokly_watch::error::Error;
use mokly_watch::event::{Action, Event, Kind};
use mokly_watch::plan::Plan;

use crate::serve_watch::failure;
use crate::serve_watch_attempts::Change;
use crate::serve_watch_files::Observers;
use crate::serve_watch_state::{Retry, State};

type Accepted = Vec<(Event, Action)>;
pub(super) fn drain(
    state: Arc<Mutex<State>>,
    files: &dyn Observers,
) -> (Accepted, Vec<ServerError>, bool) {
    let (plan, observer, retry, resources) = {
        let mut state = state.lock().unwrap_or_else(|e| e.into_inner());
        let pending = std::mem::take(&mut state.pending);
        let refresh = std::mem::take(&mut state.refresh);
        state.plan.resources(&pending);
        (
            state.active_plan(),
            state.observer.clone(),
            state.retry(),
            !pending.is_empty() || refresh,
        )
    };
    let mut directories = false;
    let mut errors = Vec::new();
    let mut accepted = Vec::new();
    let mut rescan = false;
    for event in observer.take() {
        match event {
            Ok(event) => {
                directories |= event.kind == Kind::Directory
                    || plan.ancestors.contains_key(&event.path)
                    || plan.roots.contains(&event.path);
                let action = classify(&plan, &event, files).or_else(|| {
                    let retry = retry.as_ref()?;
                    retry.accepts(&event).then_some(Action::Rebuild)
                });
                let action = plan
                    .moved(&event)
                    .filter(|moved| Some(*moved) > action)
                    .filter(|_| retry.is_some() || moves(&state, &event, files))
                    .or(action);
                if let Some(action) = action
                    && retry
                        .as_ref()
                        .is_none_or(|retry| starts(&state, retry, &event, files))
                {
                    accepted.push((event, action));
                }
            }
            Err(Error::Rescan) => rescan = true,
            Err(error) => errors.push(failure(error)),
        }
    }
    let update = if directories {
        observer.rescan(&plan)
    } else if resources {
        observer.replace(&plan)
    } else {
        Ok(())
    };
    if let Err(error) = update {
        let mut state = state.lock().unwrap_or_else(|e| e.into_inner());
        if !state.attach_reported {
            errors.push(failure(error));
            state.attach_reported = true;
        }
    }
    (accepted, errors, rescan)
}

/// Whether the move of a folder at a root or above one starts the next rebuild after a success.
fn moves(state: &Mutex<State>, event: &Event, files: &dyn Observers) -> bool {
    let time = files.renamed(&event.path);
    let mut state = state.lock().unwrap_or_else(|e| e.into_inner());
    state.moves.starts(&event.path, time)
}

/// Whether an accepted event after a failure starts the next rebuild.
fn starts(state: &Mutex<State>, retry: &Retry, event: &Event, files: &dyn Observers) -> bool {
    let state = || state.lock().unwrap_or_else(|e| e.into_inner());
    if state().repeats(&event.path) {
        return false;
    }
    if retry.adopted(event) {
        state().attempts.input();
        return true;
    }
    let (touched, now) = (files.touched(&event.path), files.now());
    let change = Change {
        path: &event.path,
        named: retry.named(event),
        // Only a regular file has a time here, so a folder counts as present.
        present: event.kind == Kind::Directory || files.modified(&event.path).is_some(),
        time: state().attempts.time(touched, now),
    };
    state().attempts.starts(&change)
}

/// The action of an event by itself. A file that blocks the way to a folder needs a look at the
/// disk, because a new file there repairs nothing.
fn classify(plan: &Plan, event: &Event, files: &dyn Observers) -> Option<Action> {
    let action = plan.classify(event);
    let mut replaced = plan.replaced(event);
    if action < Some(Action::Rebuild) && replaced.any(|file| files.leads_on(file)) {
        return Some(Action::Rebuild);
    }
    action
}
