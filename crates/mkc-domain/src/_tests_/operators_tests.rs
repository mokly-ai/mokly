//! Operator list parsing and the operator rule.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use crate::operators::{Error, OperatorEmails};

#[test]
fn listed_accounts_are_operators_after_account_email_normalization() {
    let operators: OperatorEmails = " Operator@Example.COM ,second@example.com".parse().unwrap();
    assert!(operators.contains("operator@example.com"));
    assert!(operators.contains(" OPERATOR@example.com "));
    assert!(operators.contains("second@example.com"));
    assert!(!operators.contains("other@example.com"));
    assert!(!operators.contains("operator@example.org"));
}

#[test]
fn an_empty_list_names_no_operator() {
    for value in ["", " ", "\n"] {
        let operators = value.parse::<OperatorEmails>();
        assert!(
            operators.is_ok_and(|operators| !operators.contains("operator@example.com")),
            "{value:?}"
        );
    }
    assert!(!OperatorEmails::default().contains("operator@example.com"));
}

#[test]
fn a_malformed_entry_rejects_the_whole_list() {
    for value in [
        "operator",
        "operator@localhost",
        "operator@example.com,",
        "operator@example.com,,second@example.com",
        "operator@example.com;second@example.com",
        "operator@example.com, second@",
    ] {
        assert_eq!(
            value.parse::<OperatorEmails>().err(),
            Some(Error::MalformedEntry),
            "{value:?}"
        );
    }
}
