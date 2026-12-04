//! Exchange field validation using the upload manifest's repository and path rules.

use semver::Version;

pub(super) fn code(value: &str) -> bool {
    (1..=256).contains(&value.len())
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
}

pub(super) fn mokly_version(value: &str) -> bool {
    value.len() <= 255 && Version::parse(value).is_ok()
}

pub(super) fn label(value: &str, max_bytes: usize) -> bool {
    !value.is_empty() && value.len() <= max_bytes && !value.chars().any(char::is_control)
}

pub(super) fn lower_hex(value: &str, length: usize) -> bool {
    value.len() == length
        && value
            .bytes()
            .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte))
}

pub(super) fn repository(host: &str, owner: &str, name: &str) -> bool {
    host.len() <= 253
        && host.split('.').all(|part| {
            let bytes = part.as_bytes();
            bytes.len() <= 63
                && bytes.first().is_some_and(u8::is_ascii_alphanumeric)
                && bytes.last().is_some_and(u8::is_ascii_alphanumeric)
                && bytes
                    .iter()
                    .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || *byte == b'-')
        })
        && owner.len() <= 255
        && owner.split('/').all(repository_segment)
        && name.len() <= 255
        && repository_segment(name)
}

fn repository_segment(value: &str) -> bool {
    !matches!(value, "" | "." | "..")
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'.' | b'_' | b'-'))
}

pub(super) fn config_path(value: &str) -> bool {
    value.len() <= 1024
        && value.split('/').count() <= 64
        && !value
            .chars()
            .any(|c| c.is_control() || matches!(c, '\\' | ':'))
        && value
            .split('/')
            .all(|part| !matches!(part, "" | "." | ".."))
}
