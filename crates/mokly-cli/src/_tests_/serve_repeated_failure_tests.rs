//! A comparison failure that stays across rebuilds prints one error.

use std::sync::{Arc, Mutex};
use std::time::Duration;

use mokly_compare::comparison_types::ComparisonResult;
use mokly_server::changes::ChangeSource;
use mokly_server::error::ServerError;
use unimock::{MockFn, Unimock, matching};

use super::serve_changes_tests::{comparison_result, source};
use crate::allocator::PurgeDelayMock;
use crate::serve_warnings::WarningScopes;
use crate::terminal::TerminalMock;

#[test]
fn an_equal_comparison_failure_prints_once_until_a_comparison_succeeds() {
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
    service.services.purge_delay = Arc::new(Unimock::new(
        PurgeDelayMock::return_freed_memory_sooner
            .each_call(matching!())
            .returns(()),
    ));
    let mut finish = |result: Result<&ComparisonResult, &ServerError>| {
        service.warnings = scopes.begin();
        service.finished(result, Duration::ZERO);
        let printed =
            |lines: &Mutex<Vec<String>>| std::mem::take(&mut *lines.lock().unwrap()).concat();
        (printed(&errors), printed(&states))
    };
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
