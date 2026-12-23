//! An ordered rejection releases its own slot before earlier held slots can clear.

use std::sync::{Arc, Mutex};

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_model::message_text::MessageText;
use unimock::{MockFn, Unimock, matching};

use crate::collection::ComparisonCollector;
use crate::collection_input::{
    ComparisonEncoder, ComparisonEncoderMock, DocumentEncoder, EncodedComparisonDocument,
};
use crate::error::Result;
use crate::types::{ComparisonDocument, RenderGeneration};
use crate::workers::RenderWorkersMock;

use super::collection_support;

const KIB: usize = 1024;

#[test]
fn an_input_rejected_at_its_turn_releases_only_its_held_slot() {
    let mut probe = collection_support::probe(5);
    collection_support::warm(&probe);
    let releases = Arc::new(Mutex::new(Vec::new()));
    let observed = releases.clone();
    Arc::get_mut(&mut probe.session.state).unwrap().workers = Arc::new(Unimock::new((
        RenderWorkersMock::capture_parallelism
            .some_call(matching!())
            .returns(5_usize),
        RenderWorkersMock::capture_window
            .some_call(matching!(5, _, _))
            .answers_arc(Arc::new(move |_, _, task, consumer| {
                for index in 0..5 {
                    assert!(consumer.admit(index));
                }
                let mut releases = observed.lock().unwrap();
                for index in [3, 4, 1, 0] {
                    task.run(index);
                    releases.push((index, consumer.complete(index)));
                }
                // Recheck route 1 in route 0's pass while route 2 is still pending.
                let one_released = consumer.complete(1);
                releases.push((1, one_released));
                task.run(2);
                releases.push((2, consumer.complete(2)));
                releases.push((0, consumer.complete(0)));
                if !one_released {
                    consumer.complete(1);
                }
            })),
    )));
    let mut collector = Collector {
        room: 1000 * KIB,
        kept: Vec::new(),
        collected: Vec::new(),
    };
    probe.session.collect_comparison(&mut collector).unwrap();
    assert_eq!(
        collector.kept,
        [
            "page-000/index.html",
            "page-002/index.html",
            "page-003/index.html"
        ]
    );
    assert_eq!(
        collector.collected,
        [
            "page-000/index.html",
            "page-001/index.html",
            "page-002/index.html",
            "page-003/index.html",
            "page-004/index.html"
        ],
        "ordered rejection must still call the collector"
    );
    assert_eq!(
        *releases.lock().unwrap(),
        [
            (3, true),
            (4, true),
            (1, false),
            (0, false),
            (1, true),
            (2, true),
            (0, true)
        ],
        "route 1 must release in route 0's pass while two inputs wait behind route 2"
    );
}

struct Collector {
    room: usize,
    kept: Vec<String>,
    collected: Vec<String>,
}

impl ComparisonCollector for Collector {
    fn encoder(&self) -> Arc<dyn ComparisonEncoder> {
        Arc::new(Unimock::new(
            ComparisonEncoderMock::encode
                .each_call(matching!(_, _))
                .answers(&|_, route, input| {
                    let warning_kib = match route {
                        "page-000/index.html" => 448,
                        "page-001/index.html" => 768,
                        "page-002/index.html" => 192,
                        "page-003/index.html" | "page-004/index.html" => 320,
                        _ => panic!("unexpected route {route}"),
                    };
                    let mut artifact = input.artifact.as_ref().clone();
                    artifact.document.as_mut().unwrap().warnings.push(Warning {
                        code: "capture-slot-test",
                        subject: WarningSubject::Route(route.into()),
                        message: MessageText::new().input("x".repeat(warning_kib * KIB)),
                    });
                    DocumentEncoder.encode(
                        route,
                        &ComparisonDocument {
                            artifact: Arc::new(artifact),
                            closure: input.closure.clone(),
                        },
                    )
                }),
        ))
    }

    fn remaining(&self) -> usize {
        self.room
    }

    fn may_keep(&self, charge: usize) -> bool {
        charge <= self.room
    }

    fn collect(&mut self, route: &str, input: EncodedComparisonDocument) -> Result<()> {
        self.collected.push(route.into());
        let charge = input.retained_bytes(route);
        if self.may_keep(charge) {
            self.room -= charge;
            self.kept.push(route.into());
        }
        Ok(())
    }
}
