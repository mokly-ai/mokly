//! A file time that a plugin sets does not pass the loop guard of a failed rebuild.

use std::path::Path;
use std::time::{Duration, SystemTime};

use super::{Attempts, Change, Seen};

fn at(seconds: u64) -> SystemTime {
    SystemTime::UNIX_EPOCH + Duration::new(seconds, 1)
}

/// The attempts after a rebuild from 60 to 70 that failed.
fn fail(attempts: &mut Attempts) {
    attempts.begin(at(60));
    attempts.fail(vec![], at(70));
}

#[test]
fn a_change_during_a_failed_rebuild_counts_as_its_write_with_any_file_time() {
    let mut attempts = Attempts::default();
    let seen = |during, settable| Seen { during, settable };
    assert_eq!(attempts.time(at(900), at(80), seen(true, true)), at(900));
    fail(&mut attempts);
    for (time, seen, expected) in [
        (50, seen(true, false), 70),
        (65, seen(true, false), 70),
        (75, seen(true, false), 75),
        (75, seen(true, true), 70),
        (900, seen(true, false), 70),
        (50, seen(false, true), 50),
        (900, seen(false, true), 900),
    ] {
        assert_eq!(attempts.time(at(time), at(80), seen), at(expected));
    }
}

#[test]
fn a_plugin_that_sets_the_time_of_its_file_starts_one_more_rebuild() {
    let seen = Seen {
        during: true,
        settable: true,
    };
    for own in [0, 75, 900] {
        let mut attempts = Attempts::default();
        let mut started = Vec::new();
        for _ in 0..2 {
            fail(&mut attempts);
            started.push(attempts.starts(&Change {
                path: Path::new("/repo/cache/read.txt"),
                named: true,
                present: true,
                time: Some(attempts.time(at(own), at(80), seen)),
            }));
        }
        assert_eq!(started, [true, false], "{own}");
    }
}
