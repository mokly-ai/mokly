//! Expected client rejections warn; server failures remain errors.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::collections::BTreeSet;

use rpc_error::{RpcError, Severity};

use crate::error::ApiError;
use crate::error_samples::samples;
use crate::response::reason_status;

#[test]
fn every_error_has_the_status_appropriate_logging_severity() {
    let mut tested = BTreeSet::new();
    for sample in samples() {
        let rpc = RpcError::from(sample.error);
        let status = reason_status(rpc.reason(), rpc.code());
        let expected = if status.is_server_error() {
            Severity::Error
        } else {
            Severity::Warn
        };
        assert_eq!(rpc.severity(), expected, "{}", rpc.reason());
        assert_eq!(rpc.log_record().severity, expected);
        tested.insert(rpc.reason().to_owned());
    }
    assert_eq!(
        tested,
        ApiError::reason_catalogs()
            .into_iter()
            .flatten()
            .map(|entry| entry.reason.to_owned())
            .collect()
    );
}
