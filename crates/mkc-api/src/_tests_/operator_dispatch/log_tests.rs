//! Each operator read writes one log line with its target IDs, and no email or search text.

use std::collections::HashMap;

use unimock::{MockFn, Unimock, matching};

use crate::dispatch::{DispatchOutcome, Dispatcher, Request};
use crate::log_capture::{Fields, capture};
use crate::operation::Operation;
use crate::operator::service::{
    OperatorOverviewMock, OperatorUserMock, OperatorUsersMock, OperatorWorkspaceMock,
};

use super::support::{
    OPERATOR, SUBJECT, WORKSPACE, dispatcher, overview, user_detail, user_page, workspace_detail,
};

#[test]
fn each_read_logs_one_line_with_its_targets_and_no_email_or_search_text() {
    let dispatcher = dispatcher(Unimock::new((
        OperatorUsersMock
            .some_call(matching!(_))
            .answers(&|_, _| Ok(user_page())),
        OperatorUserMock
            .some_call(matching!(_))
            .answers(&|_, _| Ok(user_detail())),
        OperatorWorkspaceMock
            .some_call(matching!(_))
            .answers(&|_, _| Ok(workspace_detail())),
        OperatorOverviewMock
            .some_call(matching!())
            .answers(&|_| Ok(overview())),
    )));
    let read = |operation, params: Vec<(&str, String)>, query: &str| {
        capture(|| {
            let outcome = dispatcher.dispatch(request(operation, params, query));
            assert!(matches!(outcome, Ok(DispatchOutcome::Reply(_))));
        })
    };
    assert_eq!(
        read(Operation::GetOperatorOverview, Vec::new(), ""),
        [line("GetOperatorOverview", None)]
    );
    assert_eq!(
        read(
            Operation::ListOperatorUsers,
            Vec::new(),
            "search=operator%40example.com"
        ),
        [line("ListOperatorUsers", None)]
    );
    assert_eq!(
        read(
            Operation::GetOperatorUser,
            vec![("userId", SUBJECT.to_string())],
            ""
        ),
        [line(
            "GetOperatorUser",
            Some(("target_user", SUBJECT.to_string()))
        )]
    );
    assert_eq!(
        read(
            Operation::GetOperatorWorkspace,
            vec![("workspaceId", WORKSPACE.to_string())],
            ""
        ),
        [line(
            "GetOperatorWorkspace",
            Some(("target_workspace", WORKSPACE.to_string()))
        )]
    );
}

/// The whole log line of one read: the operator, the operation and at most one target.
fn line(operation: &str, target: Option<(&'static str, String)>) -> Fields {
    let mut fields = Fields::from([
        ("message", "operator read".to_owned()),
        ("operator", OPERATOR.to_string()),
        ("operation", operation.to_owned()),
    ]);
    fields.extend(target);
    fields
}

fn request(operation: Operation, params: Vec<(&str, String)>, query: &str) -> Request {
    Request {
        operation,
        params: params
            .into_iter()
            .map(|(key, value)| (key.to_owned(), value))
            .collect::<HashMap<_, _>>(),
        body: Vec::new(),
        credential: Some("operator".to_owned()),
        csrf: None,
        origin: None,
        peer: "127.0.0.1".to_owned(),
        query: query.to_owned(),
        mutating: false,
        webhook: None,
        billing_signature: None,
    }
}
