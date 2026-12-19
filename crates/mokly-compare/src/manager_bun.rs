//! Bun configuration that keeps a base out of tier two.
//!
//! Bun reads `bunfig.toml` only from the folder where it runs, the install
//! root, and from the user's own configuration. A security scanner that the
//! base file names in `install.security.scanner` runs code during the
//! install, also with lifecycle scripts off. Such a base uses the fallback
//! tier with the invalid-input reason, as a Yarn Berry plugin does. Bun reads
//! the file as TOML after a byte-order mark and refuses a repeated key or
//! table, and so does this check.

use toml::Spanned;
use toml::de::{DeTable, DeValue};

use crate::error::{Error, Result};

/// Check the `bunfig.toml` bytes of one install root, read from `path`.
pub(crate) fn validate(bytes: &[u8], path: &str) -> Result<()> {
    let invalid = || Error::InvalidInput {
        path: path.to_owned(),
    };
    let Ok(text) = str::from_utf8(bytes) else {
        return Err(invalid());
    };
    let Ok(document) = DeTable::parse(text) else {
        return Err(invalid());
    };
    let scanner = table(document.get_ref().get("install"))
        .and_then(|install| table(install.get("security")))
        .is_some_and(|security| security.contains_key("scanner"));
    if scanner {
        return Err(invalid());
    }
    Ok(())
}

fn table<'a, 'i>(value: Option<&'a Spanned<DeValue<'i>>>) -> Option<&'a DeTable<'i>> {
    value.and_then(|value| value.get_ref().as_table())
}
