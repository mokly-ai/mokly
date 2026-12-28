//! An unobserved file replays when it lost the state that its own preparation read, although its
//! modification time is old.

use std::path::Path;
use std::sync::{Arc, Mutex};

use mokly_cli::serve::PreparedServe;
use mokly_source_interface::read_states::{FileState, FileStatesMock, ReadStates};
use mokly_watch::observer::ObserverMock;
use unimock::{MockFn, Unimock, matching};

use super::WatchInputs;
use super::serve_watch_coverage_tests::adoptable;
use super::serve_watch_stale_tests::{at, generation_of, replayed};
use super::serve_watch_tests::{catalogue, prepared, watch};
use crate::serve_watch_files::ObserversMock;

const FILE: &str = "/repo/src/new.ts";

/// The record of a preparation that read the version `read` of the file, which now has the
/// version `now`.
fn reads(read: &str, now: &str) -> Option<Arc<ReadStates>> {
    let version = Arc::new(Mutex::new(read.to_owned()));
    let current = version.clone();
    let files = Unimock::new(
        FileStatesMock::state
            .each_call(matching!((path) if *path == Path::new(FILE)))
            .answers_arc(Arc::new(move |_, _| {
                Ok(Some(FileState::new(&current.lock().unwrap(), 4, 100)))
            })),
    );
    let reads = ReadStates::new(Arc::new(files));
    reads.observe(Path::new(FILE));
    now.clone_into(&mut version.lock().unwrap());
    Some(Arc::new(reads))
}

/// The number of events of two preparations with equal plan inputs. `src/new.ts` is the one
/// exact target. `observed` says whether the observer reports its directory.
fn replays(observed: bool, first: PreparedServe, second: PreparedServe) -> [usize; 2] {
    let events = Arc::new(Mutex::new(Vec::new()));
    let observer = Unimock::new((
        ObserverMock::observes
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, directory| {
                observed || directory != Path::new("/repo/src")
            })),
        ObserverMock::replace
            .next_call(matching!(_))
            .returns(Ok(())),
        replayed(events.clone()),
    ))
    .no_verify_in_drop();
    let factory = Unimock::new((
        ObserversMock::now.each_call(matching!()).returns(at(100)),
        ObserversMock::modified
            .each_call(matching!(_))
            .returns(Some(at(1))),
    ))
    .no_verify_in_drop();
    let watch = watch(Arc::new(observer), factory);
    let taken = || std::mem::take(&mut *events.lock().unwrap()).len();
    watch.begin();
    let candidate = watch.candidate(&first).unwrap();
    let started = taken();
    watch.clone().adopt(candidate, &first);
    watch.begin();
    watch.candidate(&second).unwrap();
    [started, taken()]
}

fn first(reads: Option<Arc<ReadStates>>) -> PreparedServe {
    PreparedServe {
        read_states: reads,
        ..prepared("specs", Unimock::new(adoptable()))
    }
}

fn second(reads: Option<Arc<ReadStates>>) -> PreparedServe {
    PreparedServe {
        read_states: reads,
        ..prepared("specs", generation_of(catalogue()))
    }
}

#[test]
fn a_replaced_file_with_an_old_time_replays_for_the_preparation_that_read_it() {
    let same = || reads("1:1", "1:1");
    let replaced = || reads("1:1", "1:2");
    assert_eq!(replays(false, first(same()), second(same())), [0, 0]);
    assert_eq!(replays(false, first(replaced()), second(same())), [1, 0]);
    assert_eq!(replays(false, first(same()), second(replaced())), [0, 1]);
    assert_eq!(replays(true, first(replaced()), second(replaced())), [0, 0]);
}
