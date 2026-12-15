//! The builder handles warnings delivered by the assembler's callback.

use std::path::Path;
use std::sync::{Arc, Mutex};

use mokly_catalogue::diagnostic::Warning;
use mokly_model::detail_encoding::EncodeError;
use mokly_model::output::artifact::Artifact;
use mokly_static::error::Error;

use crate::build::{BuildError, BuildSummary};
use crate::static_build::{Request, StaticBuild};

use super::mocks::mocks_with_reports;
use super::support::{Case, config, options};
use super::warning_support::{AssemblyCase, WarningReports, size_warning};

struct Run {
    result: Result<(Artifact, BuildSummary), BuildError>,
    reports: Vec<Warning>,
    abandons: usize,
    installs: usize,
}

fn build(assembly: AssemblyCase) -> Run {
    let events = Arc::new(Mutex::new(Vec::new()));
    let reports = WarningReports::default();
    let (builder, mut transaction) = mocks_with_reports(
        Case {
            assembly,
            ..Case::default()
        },
        events.clone(),
        reports.clone(),
    );
    let config = config();
    let mut options = options();
    options.strict = assembly != AssemblyCase::Warn;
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
    let events = events.lock().unwrap();
    let reports = reports.lock().unwrap().clone();
    Run {
        result,
        reports,
        abandons: events.iter().filter(|event| **event == "abandon").count(),
        installs: events.iter().filter(|event| **event == "install").count(),
    }
}

#[test]
fn strict_build_abandons_after_an_assembly_warning() {
    let run = build(AssemblyCase::StrictWarning);
    let error = run
        .result
        .expect_err("strict build must reject an assembly warning");
    let BuildError::Strict { warnings } = error else {
        panic!("expected strict warning error, got {error:?}");
    };
    assert_eq!(warnings, [size_warning()]);
    assert_eq!((run.abandons, run.installs), (1, 0));
}

#[test]
fn normal_build_reports_the_assembly_warning_and_installs() {
    let run = build(AssemblyCase::Warn);
    assert_eq!(run.result.unwrap().0.directory, Path::new("/repo/site"));
    assert_eq!(run.reports, [size_warning()]);
    assert_eq!((run.abandons, run.installs), (0, 1));
}

#[test]
fn strict_build_reports_the_warning_and_abandons_when_the_family_is_too_large() {
    let run = build(AssemblyCase::TooLarge);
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
    assert_eq!(run.reports, [size_warning()]);
    assert_eq!((run.abandons, run.installs), (1, 0));
}
