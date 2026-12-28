//! Deadlines are captured once per call and do not grow with diagnostic traffic.
//! The reports of the host keep the words of Mokly fixed.

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, mpsc};

use mokly_model::fixed;
use mokly_model::message_text::MessagePart;
use mokly_platform::processes::ProcessGroupMock;
use unimock::{MockFn, Unimock, matching};

use crate::client::ClientMock;
use crate::error::Error;
use crate::methods::{Call, Empty, ProcessCss};
use crate::postcss_phase::PhaseState;
use crate::process_control::ProcessControl;
use crate::process_memory::MemoryMock;
use crate::process_transport::Deadlines;
use crate::process_worker::ProcessWorker;
use crate::wire::{MethodResult, Request};
use crate::workers::{ClockMock, DiagnosticsMock, Worker, WorkerControl};

#[test]
fn deadline_uses_the_injected_clock_and_the_method_duration() {
    let deadlines = Arc::new(Deadlines {
        absolute: AtomicU64::new(0),
        duration: AtomicU64::new(0),
    });
    let observed = deadlines.clone();
    let mock = Unimock::new((
        ClockMock::now_ms.next_call(matching!()).returns(100_u64),
        ClientMock::request
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                assert_eq!(observed.absolute.load(Ordering::SeqCst), 171);
                assert_eq!(observed.duration.load(Ordering::SeqCst), 71);
                Ok(MethodResult::Empty)
            })),
    ));
    let mut worker = ProcessWorker {
        diagnostics: Arc::new(Unimock::new(())),
        client: Box::new(mock.clone()),
        clock: Arc::new(mock),
        memory: Arc::new(Unimock::new(())),
        discover_memory: Arc::new(AtomicBool::new(false)),
        deadlines,
        phases: PhaseState::default(),
    };
    worker
        .request(
            &Request {
                id: 1,
                quiet: false,
                call: Call::Shutdown(Empty {}),
            },
            71,
        )
        .unwrap();
}

#[test]
fn admission_discovers_postcss_children_without_consuming_the_worker_scan() {
    let scans = Arc::new(Mutex::new(Vec::new()));
    let recorded = scans.clone();
    let mock = Unimock::new((
        ClockMock::now_ms.each_call(matching!()).returns(100_u64),
        ClientMock::request
            .some_call(matching!(_))
            .returns(Ok(MethodResult::Empty)),
        MemoryMock::resident_bytes
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, discover| {
                recorded.lock().unwrap().push(discover);
                Ok(200)
            })),
        ProcessGroupMock::kill
            .some_call(matching!())
            .returns(Ok(())),
    ));
    let discover_memory = Arc::new(AtomicBool::new(false));
    let (outgoing, _frames) = mpsc::sync_channel(1);
    let (_exited_sender, exited) = mpsc::sync_channel(1);
    let (_drained_sender, drained) = mpsc::sync_channel(1);
    let control = ProcessControl {
        memory: Arc::new(mock.clone()),
        discover_memory: discover_memory.clone(),
        startup: Default::default(),
        ended: AtomicBool::new(false),
        group: Arc::new(mock.clone()),
        outgoing,
        exited: Mutex::new(exited),
        drained: Mutex::new(drained),
        clock: Arc::new(mock.clone()),
    };
    let mut worker = ProcessWorker {
        diagnostics: Arc::new(Unimock::new(())),
        client: Box::new(mock.clone()),
        clock: Arc::new(mock.clone()),
        memory: Arc::new(mock.clone()),
        discover_memory,
        deadlines: Arc::new(Deadlines {
            absolute: AtomicU64::new(0),
            duration: AtomicU64::new(0),
        }),
        phases: PhaseState::default(),
    };
    worker
        .request(
            &Request {
                id: 1,
                quiet: false,
                call: Call::ProcessCss(ProcessCss {
                    repository_roots: vec![],
                    context: "stylesheet".into(),
                    source_root: "/source".into(),
                    module_resolution: Default::default(),
                    postcss: "postcss.cjs".into(),
                    source_path: "style.css".into(),
                    text: String::new(),
                }),
            },
            71,
        )
        .unwrap();
    control.resident_bytes().unwrap();
    control.resident_bytes().unwrap();
    worker.resident_bytes().unwrap();
    control.resident_bytes().unwrap();
    worker.resident_bytes().unwrap();
    assert_eq!(*scans.lock().unwrap(), [true, true, true, false, false]);
}

#[test]
fn the_memory_warning_reaches_the_terminal_as_one_fixed_sentence() {
    assert_eq!(
        reported(|worker| worker.memory_pressure()),
        [vec![MessagePart::Fixed(fixed!(
            "Sidecar replacement remains above 1 GiB resident memory; backing off memory checks up to 500 completed requests."
        ))]]
    );
}

#[test]
fn an_unconfirmed_exit_reaches_the_terminal_once_as_its_error() {
    let error = Error::Unavailable {
        part: "old sidecar".into(),
    };
    assert_eq!(
        reported(|worker| worker.exit_unconfirmed(&error)),
        [error.text().parts().to_vec()]
    );
}

/// The messages that a worker emits during `report`.
fn reported(report: impl FnOnce(&ProcessWorker)) -> Vec<Vec<MessagePart>> {
    let emitted = Arc::new(Mutex::new(Vec::new()));
    let recorded = emitted.clone();
    let diagnostics = Unimock::new(DiagnosticsMock::emit.some_call(matching!(_)).answers_arc(
        Arc::new(move |_, text| {
            recorded.lock().unwrap().push(text.parts().to_vec());
        }),
    ));
    let worker = ProcessWorker {
        diagnostics: Arc::new(diagnostics),
        client: Box::new(Unimock::new(())),
        clock: Arc::new(Unimock::new(())),
        memory: Arc::new(Unimock::new(())),
        discover_memory: Arc::new(AtomicBool::new(false)),
        deadlines: Arc::new(Deadlines {
            absolute: AtomicU64::new(0),
            duration: AtomicU64::new(0),
        }),
        phases: PhaseState::default(),
    };
    report(&worker);
    drop(worker);
    Arc::into_inner(emitted).unwrap().into_inner().unwrap()
}
