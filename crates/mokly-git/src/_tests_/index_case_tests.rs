//! A file takes the status of an index record that differs from its name only in case.

use std::collections::{BTreeMap, BTreeSet};
use std::ffi::OsString;
use std::io::{self, ErrorKind};
use std::path::Path;
use std::sync::{Arc, Mutex};

use unimock::{Clause, MockFn, Unimock, matching};

use crate::command::{Output, RunnerMock};
use crate::disk::{DiskMock, WorkingPath};
use crate::error::IoResult;
use crate::identity::RepoPath;
use crate::repository::{GitRepository, Repository, WorkingPathStatus};

const RECORDS: &str = "100644\ttheme/Skin.css\0\
    100644\ttheme/Skin.css\0\
    100644\ttwo/SKIN.css\0\
    100644\ttwo/Skin.css\0\
    100644\tboth/Skin.css\0\
    100644\tgone/Skin.css\0\
    100644\tunread/Skin.css\0\
    100644\tCAF\u{c9}/a.css\0\
    100644\ttheme/CAF\u{c9}.css\0\
    100644\tfolder\0\
    160000\tvendor/Theme\0";

/// The statuses with `core.ignoreCase` as `setting`. Git ignores each path that it lists.
fn statuses(setting: &'static str, folders: impl Clause, paths: &[&str]) -> Vec<WorkingPathStatus> {
    let disk = Unimock::new((
        DiskMock::working_path
            .each_call(matching!(_, _))
            .answers(&|_, _, path| {
                Ok(WorkingPath {
                    entry: path.clone(),
                    link: false,
                    checkout_candidate: None,
                })
            }),
        folders,
    ));
    let runner = Unimock::new((
        RunnerMock::checkpoint
            .each_call(matching!())
            .answers(&|_| Ok(())),
        RunnerMock::stream
            .each_call(matching!(_, _))
            .answers(&|_, _, output| {
                output.write_all(RECORDS.as_bytes()).unwrap();
                Ok(())
            }),
        RunnerMock::run
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, request| {
                let ignored = request.args.contains(&OsString::from("--ignored"));
                let stdout = if request.args.contains(&OsString::from("core.ignoreCase")) {
                    setting.to_owned()
                } else {
                    let paths = request.args.iter().skip_while(|arg| *arg != "--").skip(1);
                    paths
                        .filter(|_| ignored)
                        .map(|path| format!("{}\0", path.to_str().unwrap()))
                        .collect()
                };
                Ok(Output {
                    stdout: stdout.into_bytes(),
                    stderr: Vec::new(),
                })
            })),
    ));
    let repository = GitRepository {
        fetch_lock: Mutex::new(()),
        promisor_remotes: Vec::new(),
        unavailable: Mutex::new(BTreeMap::new()),
        timed_out: Mutex::new(BTreeSet::new()),
        directory: "/repo".into(),
        disk: Arc::new(disk),
        runner: Arc::new(runner),
    };
    let paths: Vec<_> = paths
        .iter()
        .map(|path| RepoPath::parse(path).unwrap())
        .collect();
    let classified = repository.working_path_statuses(&paths).unwrap();
    classified.into_iter().map(|path| path.status).collect()
}

#[test]
fn a_file_takes_the_only_record_in_another_case_that_names_it() {
    let submodule = WorkingPathStatus::Submodule(RepoPath::parse("vendor/Theme").unwrap());
    // Git for Windows compares the last part without the case of ASCII letters only.
    let letters = if cfg!(windows) {
        WorkingPathStatus::Ignored
    } else {
        WorkingPathStatus::Tracked
    };
    let folders = (
        DiskMock::names
            .each_call(matching!(_))
            .answers(&|_, folder| {
                let names: &[&str] = match folder.file_name().unwrap().to_str().unwrap() {
                    "both" => &["Skin.css", "skin.css"],
                    "unread" => &[],
                    _ => &["skin.css"],
                };
                names.iter().map(ToString::to_string).collect()
            }),
        DiskMock::canonicalize
            .each_call(matching!(_))
            .answers(&|_, path| {
                if path == Path::new("/repo/gone/Skin.css") {
                    return Err(io::Error::from(ErrorKind::NotFound)).git();
                }
                Ok(path.to_owned())
            }),
    );

    assert_eq!(
        statuses(
            "true",
            folders,
            &[
                "theme/skin.css",
                "caf\u{e9}/a.css",
                "theme/caf\u{e9}.css",
                "vendor/theme/a.css",
                "two/skin.css",
                "both/skin.css",
                "gone/skin.css",
                "unread/skin.css",
                "Folder/a.css",
            ]
        ),
        [
            WorkingPathStatus::Tracked,
            WorkingPathStatus::Tracked,
            letters,
            submodule,
            WorkingPathStatus::Ignored,
            WorkingPathStatus::Ignored,
            WorkingPathStatus::Ignored,
            WorkingPathStatus::Ignored,
            WorkingPathStatus::Ignored,
        ]
    );
}

#[test]
fn git_tells_two_cases_apart_when_ignore_case_is_off() {
    assert_eq!(
        statuses("false", (), &["theme/skin.css", "vendor/theme/a.css"]),
        [WorkingPathStatus::Ignored, WorkingPathStatus::Ignored]
    );
}
