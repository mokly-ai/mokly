//! Receipt projection warnings that omit receipt and error content.

use base64::Engine;
use base64::engine::general_purpose::STANDARD_NO_PAD;
use mkc_store_interface::agent_receipt_projection::ReceiptRunner;
use mkc_store_interface::error::Error;

pub(in super::super) fn failed(runner: &ReceiptRunner, error: &Error, phase: &'static str) {
    let error_kind = match error {
        Error::SlugTaken => "slug-taken",
        Error::Internal(error)
            if error
                .source_chain()
                .any(|source| source.is::<serde_json::Error>()) =>
        {
            "receipt-decode"
        }
        Error::Internal(_) => "store",
    };
    tracing::warn!(
        sandbox_id = %runner.sandbox_id,
        runner_id = %short_id(&runner.id),
        error_kind,
        phase,
        "runner receipt projection failed"
    );
}

pub(in super::super) fn unknown_threads(runner: &ReceiptRunner) {
    tracing::warn!(
        sandbox_id = %runner.sandbox_id,
        runner_id = %short_id(&runner.id),
        "dropped receipt events from an unknown thread"
    );
}

fn short_id(id: &[u8]) -> String {
    STANDARD_NO_PAD.encode(&id[..id.len().min(6)])
}
