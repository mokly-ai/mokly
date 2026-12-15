//! A side permit covers the read and releases on every kind of exit.

use std::panic::{AssertUnwindSafe, catch_unwind};

use mokly_model::review_affected::ReviewSide;

use super::SideReadLimit;

#[test]
fn nested_same_side_read_reuses_the_threads_permit() {
    let limit = SideReadLimit::new(0);
    let value = limit.read(ReviewSide::Before, || {
        assert_eq!(*limit.active.lock().unwrap(), [1, 0]);
        let nested = limit.read(ReviewSide::Before, || {
            assert_eq!(
                *limit.active.lock().unwrap(),
                [1, 0],
                "a nested read must not take a second permit"
            );
            41
        });
        assert_eq!(*limit.active.lock().unwrap(), [1, 0]);
        nested + 1
    });
    assert_eq!(value, 42);
    assert_eq!(*limit.active.lock().unwrap(), [0, 0]);
}

#[test]
fn failed_or_panicked_reads_release_their_side_permit() {
    let limit = SideReadLimit::new(0);
    let error = limit.read(ReviewSide::Before, || {
        assert_eq!(
            *limit.active.lock().unwrap(),
            [1, 0],
            "a read must hold its side permit"
        );
        Err::<(), _>("base read failed")
    });
    assert_eq!(error, Err("base read failed"));
    assert_eq!(*limit.active.lock().unwrap(), [0, 0]);
    let panic = catch_unwind(AssertUnwindSafe(|| {
        limit.read(ReviewSide::After, || {
            assert_eq!(*limit.active.lock().unwrap(), [0, 1]);
            panic!("head read panicked")
        })
    }));
    let message = panic.unwrap_err().downcast::<&str>().unwrap();
    assert_eq!(*message, "head read panicked");
    assert_eq!(
        *limit.active.lock().unwrap(),
        [0, 0],
        "a panicked read must release its side permit"
    );
    assert_eq!(
        limit.read(ReviewSide::After, || {
            assert_eq!(*limit.active.lock().unwrap(), [0, 1]);
            7
        }),
        7
    );
    assert_eq!(*limit.active.lock().unwrap(), [0, 0]);
}
