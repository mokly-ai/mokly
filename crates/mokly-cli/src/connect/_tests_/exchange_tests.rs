//! Exchange refusals keep Mokly's words and the HTTP status for any secret.

use crate::output::{Mode, Style};
use crate::redaction::Redactor;

use super::ExchangeFailure;

#[test]
fn refusal_keeps_its_words_and_status_for_a_short_secret() {
    let plain = Style {
        mode: Mode::Plain,
        color: false,
        ascii: false,
        columns: 80,
    };
    for secret in ["e", "403"] {
        let redactor = Redactor::collect(&[], Some(secret));
        assert_eq!(
            ExchangeFailure::Status(403).diagnostic(&plain, &redactor),
            "[mokly/connect-refused] The host refused the exchange with status 403.\n",
            "{secret}"
        );
    }
}
