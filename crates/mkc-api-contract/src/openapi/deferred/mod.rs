//! Schema-only types for approval operations that currently return 503.

#![expect(
    dead_code,
    reason = "Approval handlers are deferred and currently return 503."
)]

pub(crate) mod approval_input;
pub(crate) mod approvals;
pub(crate) mod audit;
pub(crate) mod sync;
