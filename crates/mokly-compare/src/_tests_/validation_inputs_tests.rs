//! An identity read holds no input lock, and one identity wins for each input.

use std::sync::{Arc, Mutex, mpsc};
use std::thread;
use std::time::Duration;

use mokly_graph::head_validation::ValidationRead;
use mokly_graph::types::RenderGenerationMock;
use unimock::{MockFn, Unimock, matching};

use crate::reuse_budget::Resident;
use crate::validation_inputs::arena_bytes;
use crate::validation_reads::{Inputs, Purpose};

const SHARED: &str = "static/shared.css";

#[test]
fn another_worker_reads_inputs_during_an_identity_read_and_its_identity_wins() {
    let resident = Resident::new(1024 * 1024);
    let owner = resident.register_optional(arena_bytes()).unwrap();
    let (entered, started) = mpsc::channel();
    let (finished, done) = mpsc::channel();
    let done = Mutex::new(done);
    let (report, during) = mpsc::channel();
    let slow = Unimock::new(
        RenderGenerationMock::validation_identity
            .some_call(matching!(
                ValidationRead::StaticContent,
                "static/shared.css"
            ))
            .answers_arc(Arc::new(move |_, _, _| {
                entered.send(()).unwrap();
                let worker = done.lock().unwrap().recv_timeout(Duration::from_secs(10));
                report.send(worker.is_ok()).unwrap();
                Some([1; 32])
            })),
    );
    let fast = Unimock::new((
        RenderGenerationMock::validation_identity
            .some_call(matching!(ValidationRead::Policy, ""))
            .returns(Some([3; 32])),
        RenderGenerationMock::validation_identity
            .some_call(matching!(
                ValidationRead::StaticContent,
                "static/shared.css"
            ))
            .returns(Some([2; 32])),
    ));
    let input = |generation: &Unimock, kind, route| {
        let inputs = Inputs {
            resident: &resident,
            generation,
            current: Some(owner.id),
        };
        let identity = inputs.read(kind, route, Purpose::Links);
        let read = resident.with_optional([Some(owner.id), None], |arenas| {
            arenas[0].unwrap().known(kind, route).unwrap().unwrap()
        });
        assert_eq!(identity, Some(read.identity));
        read
    };
    input(&fast, ValidationRead::Policy, "");
    let (input, fast) = (&input, &fast);
    let (kept, won, lost) = thread::scope(|scope| {
        let worker = scope.spawn(move || {
            started.recv().unwrap();
            let kept = input(fast, ValidationRead::Policy, "");
            let won = input(fast, ValidationRead::StaticContent, SHARED);
            finished.send(()).unwrap();
            (kept, won)
        });
        let lost = input(&slow, ValidationRead::StaticContent, SHARED);
        let (kept, won) = worker.join().unwrap();
        (kept, won, lost)
    });
    assert!(
        during.recv().unwrap(),
        "a worker must read a kept input and a new input while another identity read runs"
    );
    assert_eq!(kept.identity, [3; 32]);
    assert_eq!(won.identity, [2; 32]);
    assert!(
        Arc::ptr_eq(&won, &lost),
        "the slower read must use the identity that the arena already holds"
    );

    let serial = Resident::new(1024 * 1024);
    let serial_owner = serial.register_optional(arena_bytes()).unwrap();
    let _reads = serial.with_optional([Some(serial_owner.id), None], |arenas| {
        [
            (ValidationRead::Policy, ""),
            (ValidationRead::StaticContent, SHARED),
        ]
        .map(|(kind, route)| {
            arenas[0]
                .unwrap()
                .actual(&serial, kind, route, Some([2; 32]))
        })
    });
    assert_eq!(
        resident.fact_bytes(),
        serial.fact_bytes(),
        "two reads of one input must charge it once"
    );
}
