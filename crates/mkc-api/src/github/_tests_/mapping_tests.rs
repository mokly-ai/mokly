//! The generic API answers of the GitHub provider outcomes that no other test
//! covers.

use mkc_github_interface::error::Error;
use rpc_error::RpcError;

use crate::error::ApiError;

#[test]
fn provider_outcomes_get_their_generic_api_answers() {
    let outcomes = [
        ("an unhandled client error", Error::Http { status: 409 }),
        ("a forbidden call", Error::Forbidden),
        ("an invalid OAuth code", Error::InvalidCode),
        ("a refused credential", Error::Unauthorized),
    ];

    let errors = outcomes.map(|(case, outcome)| (case, RpcError::from(ApiError::from(outcome))));

    let answers: Vec<_> = errors
        .iter()
        .map(|(case, error)| (*case, error.status_code_u16(), error.reason()))
        .collect();
    assert_eq!(
        answers,
        [
            ("an unhandled client error", 500, "internal-error"),
            ("a forbidden call", 403, "permission-denied"),
            ("an invalid OAuth code", 400, "github-auth-invalid"),
            ("a refused credential", 503, "unavailable"),
        ]
    );
}
