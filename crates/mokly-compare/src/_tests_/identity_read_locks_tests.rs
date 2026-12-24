//! No arena lock and no charged owner outlives a borrow while a view reads its inputs.

use std::sync::Arc;

use mokly_graph::head_validation::{ClosureProof, HeadProof, HeadValidation};

use self::identity_read_fixture::{BOUND, Fixture, VIEW, document, view, walk};

#[path = "identity_read_fixture.rs"]
mod identity_read_fixture;

#[test]
fn a_view_calls_its_generation_and_its_observer_with_every_arena_lock_free() {
    let fixture = Fixture::new();
    let kept = fixture.arena();
    fixture.keep(&kept);
    assert_eq!(
        fixture.calls(),
        [
            ("policy", true),
            ("stylesheet", true),
            ("membership", true),
            ("link", true),
            ("link", true),
        ],
        "a new walk and its link reads"
    );

    let proven = fixture.arena();
    let head = fixture.head(Some(&kept), Some(&proven));
    let proof = head.kept(VIEW, &fixture.builder());
    assert_eq!(
        fixture.calls(),
        [
            ("link", true),
            ("link", true),
            ("policy", true),
            ("observe", true),
            ("stylesheet", true),
            ("membership", true),
            ("adopt", true),
        ],
        "the proof of a kept view"
    );
    assert!(
        matches!(&proof, HeadProof::Kept(view) if view.links.len() == 2),
        "{proof:?}"
    );

    let shared =
        fixture
            .resident
            .with_optional([Some(kept.id), Some(proven.id)], |[previous, current]| {
                let (previous, current) = (previous.unwrap(), current.unwrap());
                let key = head.key(VIEW).unwrap();
                let (fact, outputs) = (previous.fact(VIEW, key), previous.outputs(VIEW, key));
                let reads = [fact.unwrap().reads.clone(), outputs.unwrap().reads.clone()].concat();
                reads
                    .iter()
                    .map(|read| {
                        let known = current.known(read.kind, &read.route).unwrap().unwrap();
                        Arc::ptr_eq(read, &known)
                    })
                    .collect::<Vec<_>>()
            });
    assert_eq!(shared, [true; 5], "equal reads keep one charge");
    let next = fixture.head(Some(&proven), None);
    let proof = next.kept(VIEW, &fixture.builder());
    assert!(
        matches!(proof, HeadProof::Kept(_)),
        "the next classification proves the view from the facts that this one kept: {proof:?}"
    );
    fixture.calls();

    for (case, previous, current, pass) in [
        ("the replay of a kept closure", Some(&kept), true, None),
        ("the replay of a background walk", None, true, Some(walk())),
        ("the same replay with no arena", None, false, Some(walk())),
    ] {
        let arena = current.then(|| fixture.arena());
        let head = fixture.head(previous, arena.as_ref());
        fixture.closure(&head, ClosureProof::Unknown, pass);
        assert_eq!(
            fixture.calls(),
            [
                ("policy", true),
                ("observe", true),
                ("stylesheet", true),
                ("membership", true),
            ],
            "{case}"
        );
        assert_eq!(head.reused.into_inner(), 1, "{case}");
    }
}

#[test]
fn a_reservation_during_a_call_out_of_the_validation_gets_the_complete_bound() {
    let replay = ["policy", "observe", "stylesheet"];
    let adopted = [
        "link",
        "link",
        "policy",
        "observe",
        "stylesheet",
        "membership",
        "adopt",
    ];
    let pass = ["policy", "observe", "stylesheet", "membership"];
    let cases: [(&str, &str, &[&str], usize); 6] = [
        ("cleared view", "link", &["link"], 0),
        ("kept view", "adopt", &adopted, 0),
        ("kept closure", "stylesheet", &replay, 1),
        ("background walk", "stylesheet", &pass, 0),
        ("new walk", "stylesheet", &["policy", "stylesheet"], 1),
        ("links", "link", &["link"], 1),
    ];
    for (case, call, calls, walks) in cases {
        let fixture = Fixture::new();
        let (kept, current) = (fixture.arena(), fixture.arena());
        fixture.keep(&kept);
        let head = fixture.head(Some(&kept), Some(&current));
        if case == "links" {
            fixture.closure(&head, ClosureProof::Changed, None);
            fixture.calls();
        }
        *fixture.reclaim.lock().unwrap() = Some(call);
        match case {
            "cleared view" | "kept view" => {
                let proof = head.kept(VIEW, &fixture.builder());
                assert_eq!(
                    matches!(proof, HeadProof::Kept(_)),
                    case == "kept view",
                    "only a proof that ended before the clear keeps its view: {proof:?}"
                );
            }
            "kept closure" => {
                fixture.closure(&head, ClosureProof::Unknown, None);
            }
            "background walk" => {
                fixture.closure(&head, ClosureProof::Changed, Some(walk()));
            }
            "new walk" => {
                fixture.closure(&head, ClosureProof::Changed, None);
            }
            _ => head.validated(VIEW, &document(), &view()),
        }
        assert_eq!(
            fixture.admitted.lock().unwrap().take(),
            Some(BOUND),
            "{case}: the arenas must release every charge while the call runs"
        );
        let called: Vec<_> = fixture.calls().into_iter().map(|(name, _)| name).collect();
        assert_eq!(called, calls, "{case}: no read serves a cleared arena");
        assert_eq!(head.walks.into_inner(), walks, "{case}: walks");
        assert_eq!(fixture.resident.fact_bytes(), 0, "{case}: fact bytes");
    }
}
