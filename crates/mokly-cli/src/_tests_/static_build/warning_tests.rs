//! One attempt prints and counts one warning list, whatever its outcome.

use std::path::Path;
use std::sync::{Arc, Mutex};

use mokly_catalogue::diagnostic::Warning;
use mokly_model::detail_encoding::EncodeError;
use mokly_model::output::artifact::Artifact;
use mokly_static::error::Error;

use crate::build::BuildError;
use crate::static_build::{Request, StaticBuild};

use super::mocks::mocks_with_reports;
use super::support::{Case, config, options, warning};
use super::warning_support::{AssemblyCase, WarningReports, size_warning};

struct Run {
    result: Result<Artifact, BuildError>,
    reports: Vec<Warning>,
    events: Vec<&'static str>,
}

impl Run {
    fn count(&self, name: &str) -> usize {
        self.events.iter().filter(|event| **event == name).count()
    }

    fn position(&self, name: &str) -> usize {
        self.events.iter().position(|event| *event == name).unwrap()
    }
}

fn build(case: Case) -> Run {
    let events = Arc::new(Mutex::new(Vec::new()));
    let reports = WarningReports::default();
    let (builder, mut transaction) = mocks_with_reports(case, events.clone(), reports.clone());
    let config = config();
    let mut options = options();
    options.strict = case.strict;
    let result = builder.build(
        Request {
            cwd: Path::new("/repo"),
            config: &config,
            options: &options,
            viewer: vec![],
            repository: Path::new("/repo"),
            publication: None,
        },
        &mut transaction,
    );
    let events = events.lock().unwrap().clone();
    let reports = reports.lock().unwrap().clone();
    Run {
        result,
        reports,
        events,
    }
}

#[test]
fn strict_build_abandons_after_an_assembly_warning() {
    let run = build(Case {
        strict: true,
        assembly: AssemblyCase::Warn,
        ..Case::default()
    });
    assert_eq!((run.count("abandon"), run.count("install")), (1, 0));
    assert_eq!(run.reports, [size_warning()]);
    let error = run
        .result
        .expect_err("strict build must reject an assembly warning");
    let BuildError::Strict { warnings } = error else {
        panic!("expected strict warning error, got {error:?}");
    };
    assert_eq!(warnings, [size_warning()]);
}

#[test]
fn normal_build_reports_the_assembly_warning_and_installs() {
    let run = build(Case {
        assembly: AssemblyCase::Warn,
        ..Case::default()
    });
    assert_eq!((run.count("abandon"), run.count("install")), (0, 1));
    assert_eq!(run.reports, [size_warning()]);
    assert_eq!(run.result.unwrap().directory, Path::new("/repo/site"));
}

#[test]
fn normal_build_prints_the_preparation_and_assembly_warnings_in_one_sorted_list() {
    let run = build(Case {
        warnings: true,
        assembly: AssemblyCase::Warn,
        ..Case::default()
    });
    assert_eq!(run.count("warnings"), 1);
    assert_eq!(run.reports, [size_warning(), warning()]);
    assert!(run.position("warnings") < run.position("install"));
    assert!(run.result.is_ok());
}

#[test]
fn strict_build_counts_the_preparation_and_assembly_warnings_together() {
    let run = build(Case {
        strict: true,
        warnings: true,
        assembly: AssemblyCase::Warn,
        ..Case::default()
    });
    assert_eq!((run.count("abandon"), run.count("install")), (1, 0));
    assert_eq!(run.count("warnings"), 1);
    assert_eq!(run.reports, [size_warning(), warning()]);
    assert_eq!(
        run.result.unwrap_err().to_string(),
        "[mokly-cli/build] 2 build warning(s) with --strict"
    );
}

#[test]
fn strict_build_reports_the_warning_and_abandons_when_the_family_is_too_large() {
    let run = build(Case {
        strict: true,
        warnings: true,
        assembly: AssemblyCase::TooLarge,
        ..Case::default()
    });
    assert_eq!((run.count("abandon"), run.count("install")), (1, 0));
    assert_eq!(run.reports, [size_warning(), warning()]);
    let error = run.result.unwrap_err();
    assert!(
        matches!(
            error,
            BuildError::Static {
                source: Error::FamilyTooLarge {
                    source: EncodeError::TooLarge { ref path }
                }
            } if path == "home"
        ),
        "{error:?}"
    );
}

#[test]
fn each_failure_after_preparation_prints_the_warnings_once() {
    let failures = ["render", "protect", "stage", "assemble", "verify"]
        .map(|fail| Case {
            fail,
            ..Case::default()
        })
        .into_iter()
        .chain([
            Case {
                input_changes: true,
                ..Case::default()
            },
            Case {
                stop_fails: true,
                ..Case::default()
            },
            Case {
                fail: "assemble",
                abandon_fails: true,
                ..Case::default()
            },
        ]);
    for case in failures {
        let run = build(Case {
            warnings: true,
            ..case
        });
        let text = format!("{:?} after {:?}", run.result, run.events);
        assert!(run.result.is_err(), "{text}");
        assert_eq!(run.reports, [warning()], "{text}");
        assert_eq!(run.count("warnings"), 1, "{text}");
        assert!(run.position("warnings") < run.position("stop"), "{text}");
    }
}

#[test]
fn an_attempt_without_warnings_or_a_cancelled_attempt_prints_no_list() {
    for case in [
        Case {
            fail: "render",
            ..Case::default()
        },
        Case {
            warnings: true,
            cancelled: true,
            ..Case::default()
        },
        Case {
            fail: "render",
            warnings: true,
            cancelled: true,
            ..Case::default()
        },
    ] {
        let run = build(case);
        assert_eq!(run.count("warnings"), 0, "{:?}", run.events);
        assert!(run.result.is_err());
    }
}
