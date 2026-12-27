//! A comparison failure that stays across rebuilds prints one error.

use std::sync::{Arc, Mutex};
use std::time::Duration;

use mokly_compare::comparison_types::ComparisonResult;
use mokly_compare::error::Error;
use mokly_graph::error::GraphError;
use mokly_html::diagnostic_code::Code;
use mokly_model::message_text::MessageText;
use mokly_server::changes::ChangeSource;
use mokly_server::error::ServerError;
use unimock::{MockFn, Unimock, matching};

use super::serve_changes_tests::{comparison_result, source};
use crate::allocator::PurgeDelayMock;
use crate::serve_changes::ChangeSources;
use crate::serve_warnings::WarningScopes;
use crate::serve_watch::serve_watch_tests::prepared;
use crate::terminal::TerminalMock;

/// Finish the comparison of one rebuild after another in one Serve command. Each call
/// returns what it printed to stderr and to stdout.
fn comparisons() -> impl FnMut(Result<&ComparisonResult, &ServerError>) -> (String, String) {
    let errors = Arc::new(Mutex::new(Vec::new()));
    let states = Arc::new(Mutex::new(Vec::new()));
    let (stderr, stdout) = (errors.clone(), states.clone());
    let terminal = Arc::new(Unimock::new((
        TerminalMock::stderr
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, text| {
                stderr.lock().unwrap().push(text.to_string());
            })),
        TerminalMock::stdout
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, text| {
                stdout.lock().unwrap().push(text.to_string());
            })),
    )));
    let (mut service, scopes) = source(terminal);
    service.services.purge_delay = Arc::new(
        Unimock::new(
            PurgeDelayMock::return_freed_memory_sooner
                .each_call(matching!())
                .returns(()),
        )
        .no_verify_in_drop(),
    );
    let services = service.services;
    move |result: Result<&ComparisonResult, &ServerError>| {
        let rebuilt = prepared("/repo", Unimock::new(()));
        let source = services.create(&rebuilt, scopes.begin());
        source.finished(result, Duration::ZERO);
        let printed =
            |lines: &Mutex<Vec<String>>| std::mem::take(&mut *lines.lock().unwrap()).concat();
        (printed(&errors), printed(&states))
    }
}

fn failed_render(message: &str) -> ServerError {
    ServerError::Comparison {
        source: Box::new(Error::Base {
            commit: "a".repeat(40),
            scripts_off: false,
            source: Box::new(Error::Graph {
                source: GraphError::Invalid {
                    route: "home/index.html".into(),
                    message: MessageText::new().input(message),
                    code: Code::BuildInvalid,
                },
            }),
        }),
    }
}

#[test]
fn an_equal_comparison_failure_prints_once_until_a_comparison_succeeds() {
    let mut finish = comparisons();
    let unavailable = finish(Err(&ServerError::ChangesUnavailable));
    let replaced = finish(Err(&ServerError::ChangesReplaced));
    assert!(unavailable.0.contains("Changes evidence is not ready."));
    assert!(replaced.0.contains("Comparison inputs were replaced."));
    assert!(replaced.1.contains("! Changes unavailable · "));

    let repeated = (String::new(), replaced.1.clone());
    assert_eq!(finish(Err(&ServerError::ChangesReplaced)), repeated);
    assert_eq!(finish(Err(&ServerError::ChangesReplaced)), repeated);
    assert_eq!(finish(Err(&ServerError::ChangesUnavailable)), unavailable);
    assert_eq!(finish(Ok(&comparison_result(vec![]))).0, "");
    assert_eq!(finish(Err(&ServerError::ChangesUnavailable)), unavailable);
}

#[test]
fn a_different_failure_prints_also_when_the_terminal_width_cuts_the_difference() {
    let mut finish = comparisons();
    let failure = |end: &str| failed_render(&format!("{}{end}", "x".repeat(120)));
    let first = finish(Err(&failure("a"))).0;
    assert!(first.contains("[mokly/review-invalid]"));
    assert_eq!(finish(Err(&failure("a"))).0, "");
    assert_eq!(finish(Err(&failure("b"))).0, first);
}
