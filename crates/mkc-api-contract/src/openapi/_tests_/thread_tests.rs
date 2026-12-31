//! The scope that each thread route needs.

use mkc_domain::scopes::Scope;

use crate::error::ApiError;
use crate::operation::Operation;

#[test]
fn thread_routes_need_the_thread_scope_of_their_kind_alone() {
    for (operation, needed, other) in [
        (
            Operation::ListThreads,
            Scope::ThreadsRead,
            Scope::ThreadsWrite,
        ),
        (
            Operation::GetThread,
            Scope::ThreadsRead,
            Scope::ThreadsWrite,
        ),
        (
            Operation::CreateThread,
            Scope::ThreadsWrite,
            Scope::ThreadsRead,
        ),
        (
            Operation::OpenThread,
            Scope::ThreadsWrite,
            Scope::ThreadsRead,
        ),
        (
            Operation::UpdateThread,
            Scope::ThreadsWrite,
            Scope::ThreadsRead,
        ),
    ] {
        assert!(
            operation
                .require_scope([needed].into_iter().collect())
                .is_ok()
        );
        assert!(matches!(
            operation.require_scope([other].into_iter().collect()),
            Err(ApiError::ScopeMissing)
        ));
    }
}
