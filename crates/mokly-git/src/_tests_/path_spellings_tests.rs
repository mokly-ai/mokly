//! A link that loads in another case asks Git for its stored name.

use std::collections::{BTreeMap, BTreeSet};
use std::ffi::OsString;
use std::sync::{Arc, Mutex};

use unimock::{MockFn, Unimock, matching};

use crate::command::{Output, RunnerMock};
use crate::disk::{DiskMock, WorkingPath};
use crate::identity::RepoPath;
use crate::repository::{ClassifiedPath, GitRepository, Repository, WorkingPathStatus};

#[test]
fn a_link_loaded_in_another_case_has_the_status_of_its_stored_name() {
    let path = |value: &str| RepoPath::parse(value).unwrap();
    let disk = Unimock::new((
        DiskMock::working_path
            .each_call(matching!(_, _))
            .answers(&|_, _, path| {
                let (folder, _) = path.as_str().rsplit_once('/').unwrap();
                Ok(WorkingPath {
                    entry: RepoPath::parse(folder).unwrap(),
                    link: true,
                    checkout_candidate: folder
                        .strip_suffix("/Link")
                        .map(|root| RepoPath::parse(root).unwrap()),
                })
            }),
        DiskMock::names
            .each_call(matching!(_))
            .answers(&|_, folder| {
                let names: &[&str] = match folder.to_str().unwrap() {
                    "/repo/" => &["theme", "vendor"],
                    "/repo/theme" => &["a.css", "b.css"],
                    "/repo/vendor" => &["nested"],
                    "/repo/vendor/nested" => &["link"],
                    _ => &["skin.css"],
                };
                names.iter().map(ToString::to_string).collect()
            })
            .n_times(5),
    ));
    let runner = Unimock::new((
        RunnerMock::checkpoint
            .each_call(matching!())
            .answers(&|_| Ok(())),
        RunnerMock::stream
            .next_call(matching!(_, _))
            .answers(&|_, _, output| {
                output.write_all(b"100644\tstyle.css\0").unwrap();
                Ok(())
            }),
        RunnerMock::run
            .each_call(matching!(_))
            .answers(&|_, request| {
                let paths = request.args.iter().skip_while(|arg| *arg != "--").skip(1);
                let ignored = request.args.contains(&OsString::from("--ignored"));
                let stdout = paths
                    .filter_map(|path| match (path.to_str().unwrap(), ignored) {
                        ("theme", true) => Some("theme\0"),
                        ("vendor/nested", false) => Some("vendor/nested/\0"),
                        _ => None,
                    })
                    .collect::<String>();
                Ok(Output {
                    stdout: stdout.into_bytes(),
                    stderr: Vec::new(),
                })
            }),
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

    assert_eq!(
        repository
            .working_path_statuses(&[
                path("Theme/a.css"),
                path("Theme/B.css"),
                path("Vendor/Nested/Link/skin.css"),
            ])
            .unwrap(),
        [
            ("theme/a.css", WorkingPathStatus::Ignored),
            ("theme/b.css", WorkingPathStatus::Ignored),
            (
                "vendor/nested/link/skin.css",
                WorkingPathStatus::NestedRepository(path("vendor/nested")),
            ),
        ]
        .map(|(name, status)| ClassifiedPath {
            name: path(name),
            status,
        })
    );
}
