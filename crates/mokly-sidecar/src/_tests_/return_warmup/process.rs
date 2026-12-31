//! A journaled process mock answers every call that a warm-up scenario sends.

use std::sync::Arc;

use unimock::{MockFn, Unimock, matching};

use crate::compiled_fixture::compiled;
use crate::methods::{Call, RenderStory};
use crate::results;
use crate::wire::MethodResult;
use crate::workers::{ControlMock, WorkerMock};

use super::support::{Event, Hook, Journal};

/// A story can fail independently in a foreground render or in a replay.
pub(super) type StoryFails = fn(&RenderStory, bool) -> bool;

/// Each call, quiet flag, kill, and reap reaches the journal; the hook can fail a call or a reap.
pub(super) fn process(
    id: usize,
    events: &Arc<Journal>,
    hook: Hook,
    story_fails: StoryFails,
) -> Unimock {
    let calls = events.clone();
    let kills = events.clone();
    let reaps = events.clone();
    let reaped = hook.clone();
    Unimock::new((
        WorkerMock::handshake
            .each_call(matching!(_))
            .answers(&|_, _| Ok(())),
        WorkerMock::request
            .each_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, request, _| {
                let label = match &request.call {
                    Call::Bundle(params) => format!("bundle {}", params.params.entry_files[0]),
                    Call::ProcessCss(params) => params.context.clone(),
                    call => call.to_string(),
                };
                if request.quiet {
                    calls.emit(Event::Quiet(id, label.clone()));
                }
                let event = Event::Call(id, label);
                calls.emit(event.clone());
                hook(&event)?;
                Ok(match &request.call {
                    Call::Bundle(params) => MethodResult::Bundle(Box::new(results::Bundle {
                        read_states: None,
                        plan: None,
                        generation: params.params.entry_files[0].clone(),
                        epoch: 0,
                        already_described: false,
                        cache: None,
                        reused: false,
                        compiled: Arc::new(compiled(&params.params.entry_files[0])),
                        modules: Default::default(),
                        unmapped_dependency_directories: None,
                    })),
                    Call::RenderPage(_) => MethodResult::Page(results::Page {
                        html: "<!doctype html><p>Ready</p>".into(),
                        resources: vec![],
                        repository_loads: Default::default(),
                    }),
                    Call::RenderStory(params) => {
                        let story = if story_fails(params, request.quiet) {
                            results::StoryRender::Failed {
                                story_id: params.story_id.clone(),
                                name: "Menu".into(),
                                reason: "document is not defined".into(),
                                repository_loads: Default::default(),
                            }
                        } else {
                            results::StoryRender::Rendered(results::Render {
                                html: "<p>Ready</p>".into(),
                                styles: vec![],
                                markers: vec![],
                                resources: vec![],
                                instances: vec![],
                                slots: vec![],
                                repository_loads: Default::default(),
                            })
                        };
                        MethodResult::StoryRender(story)
                    }
                    _ => MethodResult::Empty,
                })
            })),
        WorkerMock::resident_bytes
            .each_call(matching!())
            .answers(&|_| Ok(0)),
        ControlMock::kill
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| {
                kills.emit(Event::Kill(id));
                Ok(())
            })),
        ControlMock::shutdown
            .each_call(matching!())
            .answers(&|_| Ok(())),
        ControlMock::finish
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                reaps.emit(Event::Reap(id));
                reaped(&Event::Reap(id))
            })),
    ))
    .no_verify_in_drop()
}
