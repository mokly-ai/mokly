//! Agent branch names from the existing runtime entropy boundary.

use mkc_auth::runtime::Runtime;

use crate::error::{ApiErrorResultExt, Result};

const CITIES: [&str; 12] = [
    "amsterdam",
    "berlin",
    "cairo",
    "dublin",
    "helsinki",
    "kyoto",
    "lisbon",
    "london",
    "oslo",
    "paris",
    "seoul",
    "tokyo",
];
const ALPHABET: &[u8; 36] = b"abcdefghijklmnopqrstuvwxyz0123456789";

pub(super) fn branch_name(login: &str, runtime: &dyn Runtime) -> Result<String> {
    let entropy = runtime.secret().context("generate agent branch name")?;
    let digits: String = entropy.chars().take(16).collect();
    let mut random = u64::from_str_radix(&digits, 16).context("decode branch name entropy")?;
    let city = CITIES[(random % CITIES.len() as u64) as usize];
    random /= CITIES.len() as u64;
    let mut suffix = String::with_capacity(4);
    for _ in 0..4 {
        suffix.push(char::from(ALPHABET[(random % 36) as usize]));
        random /= 36;
    }
    Ok(format!("{}/{city}-{suffix}", login.to_lowercase()))
}
