//! A file time ahead of the clock does not pass the loop guard of a failed rebuild.

use std::path::Path;
use std::time::{Duration, SystemTime};

use super::{Attempts, Change};

fn at(seconds: u64) -> SystemTime {
    SystemTime::UNIX_EPOCH + Duration::new(seconds, 1)
}

/// The attempts after a rebuild from 60 to 70 that failed.
fn fail(attempts: &mut Attempts) {
    attempts.begin(at(60));
    attempts.fail(vec![], at(70));
}

#[test]
fn a_time_ahead_of_the_clock_counts_as_a_write_of_the_failed_rebuild() {
    let mut attempts = Attempts::default();
    assert_eq!(attempts.time(Some(at(900)), at(80)), Some(at(900)));
    fail(&mut attempts);
    for (time, expected) in [(50, 50), (65, 65), (75, 75), (900, 70)] {
        assert_eq!(attempts.time(Some(at(time)), at(80)), Some(at(expected)));
    }
    assert_eq!(attempts.time(None, at(80)), None);
}

#[test]
fn a_plugin_that_writes_a_time_ahead_of_the_clock_starts_one_more_rebuild() {
    let mut attempts = Attempts::default();
    let mut started = Vec::new();
    for _ in 0..2 {
        fail(&mut attempts);
        let change = Change {
            path: Path::new("/repo/cache/read.txt"),
            named: true,
            present: true,
            time: attempts.time(Some(at(900)), at(80)),
        };
        started.push(attempts.starts(&change));
    }
    assert_eq!(started, [true, false]);
}
