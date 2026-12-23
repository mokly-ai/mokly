//! Page size validation on the publication's thread list.

use crate::comments::query::ThreadQuery;
use crate::error::ApiError;

#[test]
fn thread_list_accepts_an_omitted_limit_or_a_limit_from_one_to_100() {
    for (limit, valid) in [
        (None, true),
        (Some(0), false),
        (Some(1), true),
        (Some(100), true),
        (Some(101), false),
    ] {
        let result = ThreadQuery {
            limit,
            ..ThreadQuery::default()
        }
        .validate();
        let actual = result.map_err(|error| matches!(error, ApiError::ValidationFailed));
        assert_eq!(actual, if valid { Ok(()) } else { Err(true) }, "{limit:?}");
    }
}
