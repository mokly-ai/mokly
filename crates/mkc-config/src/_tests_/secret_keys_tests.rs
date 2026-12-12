//! Secret key lists loaded through the environment boundary.

#![allow(clippy::panic, clippy::unwrap_used)]

use std::array;

use unimock::{MockFn, Unimock, matching};

use crate::secret_keys::{SecretKey, read_secret_keys};
use crate::settings::{EnvironmentMock, Error, Result};

const FIRST: &str = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8";
const SECOND: &str = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

fn key_list(value: Option<&str>) -> Result<Vec<SecretKey>> {
    let environment = Unimock::new(
        EnvironmentMock::get
            .some_call(matching!("MKC_SECRET_KEYS"))
            .returns(value.map(str::to_owned)),
    );
    read_secret_keys(&environment)
}

#[test]
fn absence_and_empty_input_disable_encryption() {
    for value in [None, Some("")] {
        assert!(key_list(value).unwrap().is_empty());
    }
}

#[test]
fn key_list_preserves_order_and_decodes_base64url() {
    let value = format!("new:{FIRST},old:{SECOND}=");
    let keys: Vec<_> = key_list(Some(&value))
        .unwrap()
        .into_iter()
        .map(SecretKey::into_parts)
        .collect();
    assert_eq!(
        keys,
        [
            ("new".into(), array::from_fn(|index| index as u8)),
            ("old".into(), [0; 32]),
        ]
    );
}

#[test]
fn malformed_key_lists_report_only_the_setting_name() {
    for value in [
        "secret-without-key-id".to_owned(),
        format!(":{FIRST}"),
        "new:truncated-key".to_owned(),
        format!("new:{FIRST},"),
        format!("new:{FIRST},new:{SECOND}"),
        format!("new key:{FIRST}"),
        format!("new:{FIRST}+"),
    ] {
        let Err(error) = key_list(Some(&value)) else {
            panic!("invalid key list accepted");
        };
        assert!(matches!(error, Error::Invalid("MKC_SECRET_KEYS")));
        assert!(!format!("{error:?} {error}").contains(&value));
    }
}
