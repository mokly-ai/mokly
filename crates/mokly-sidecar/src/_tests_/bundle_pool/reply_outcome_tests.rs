//! The reply names the outcome of a bundle request, and operation events only report work.

use std::collections::VecDeque;
use std::sync::atomic::{AtomicBool, AtomicU64};
use std::sync::{Arc, Mutex};

use serde_json::json;
use serde_json::value::to_raw_value;
use unimock::{MockFn, Unimock, matching};

use crate::bundle_outcomes::CacheOutcome;
use crate::bundle_store::{BundleStoreMock, ReadMiss, ReadOutcome, WriteOutcome};
use crate::client::{Client, TransportMock};
use crate::methods::{Bundle, BundleRequest, Call};
use crate::operations::Operation;
use crate::pool::SidecarPool;
use crate::postcss_phase::PhaseState;
use crate::process_memory::MemoryMock;
use crate::process_transport::Deadlines;
use crate::process_worker::{ForwardEvents, ProcessWorker};
use crate::wire::{Event, Frame, Response};
use crate::workers::{ClockMock, DiagnosticsMock};

use super::{compilation, params, pool};

fn reply(reused: bool) -> Frame {
    Frame::Response(Response::Success {
        id: 1,
        result: to_raw_value(&json!({
            "generation": "bundle",
            "compiled": compilation("bundle", true),
            "modules": [],
            "reused": reused,
        }))
        .unwrap(),
    })
}

fn operation(operation: Operation) -> Frame {
    Frame::Event(Event::Operation { operation, pid: 7 })
}

fn worker(frames: Vec<Frame>, forwarded: Arc<Mutex<Vec<Operation>>>) -> ProcessWorker {
    let frames = Mutex::new(VecDeque::from(frames));
    let mock = Unimock::new((
        ClockMock::now_ms.each_call(matching!()).returns(100_u64),
        TransportMock::send
            .each_call(matching!(_))
            .answers(&|_, _| Ok(())),
        TransportMock::receive
            .each_call(matching!())
            .answers_arc(Arc::new(move |_| {
                Ok(frames.lock().unwrap().pop_front().unwrap())
            })),
        DiagnosticsMock::operation
            .each_call(matching!(_, 7))
            .answers_arc(Arc::new(move |_, operation, _| {
                forwarded.lock().unwrap().push(operation);
            })),
        MemoryMock::resident_bytes
            .each_call(matching!(_))
            .answers(&|_, _| Ok(0)),
    ));
    let phases = PhaseState::default();
    ProcessWorker {
        diagnostics: Arc::new(mock.clone()),
        client: Box::new(Client::new(
            Box::new(mock.clone()),
            Box::new(ForwardEvents {
                diagnostics: Arc::new(mock.clone()),
                phases: phases.clone(),
            }),
            "fixture".into(),
        )),
        clock: Arc::new(mock.clone()),
        memory: Arc::new(mock),
        discover_memory: Arc::new(AtomicBool::new(false)),
        deadlines: Arc::new(Deadlines {
            absolute: AtomicU64::new(0),
            duration: AtomicU64::new(0),
        }),
        phases,
    }
}

#[test]
fn a_compile_without_events_ranks_and_a_reuse_with_events_does_not() {
    for vite in [false, true] {
        let forwarded = Arc::new(Mutex::new(Vec::new()));
        let frames = vec![
            reply(false),
            operation(Operation::Esbuild),
            operation(Operation::Vite),
            reply(true),
        ];
        let store = Unimock::new((
            BundleStoreMock::load
                .some_call(matching!(_))
                .returns(ReadOutcome::Miss(ReadMiss::Absent)),
            BundleStoreMock::save
                .each_call(matching!(_))
                .returns(WriteOutcome::Unchanged),
        ));
        let pool = pool(store, Unimock::new(()));
        {
            let mut state = pool.lock();
            state.available = [0].into();
            state.slots[0].as_mut().unwrap().worker = Box::new(worker(frames, forwarded.clone()));
        }
        let mut outcomes = Vec::new();
        for _ in 0..2 {
            let result = pool
                .request(Call::Bundle(BundleRequest {
                    preparation: None,
                    plan: None,
                    params: Bundle { vite, ..params() },
                    capture: None,
                    end_service: false,
                    expected_writes: None,
                    main_folders: None,
                }))
                .unwrap()
                .into_bundle();
            let rank = pool.lock().slots[0].as_ref().unwrap().last_compilation;
            outcomes.push((result.cache, rank));
        }
        assert_eq!(
            outcomes,
            [
                (Some(CacheOutcome::NoRecord), Some(1)),
                (Some(CacheOutcome::Memory), Some(1)),
            ],
            "vite={vite}"
        );
        assert_eq!(
            *forwarded.lock().unwrap(),
            [Operation::Esbuild, Operation::Vite]
        );
    }
}
