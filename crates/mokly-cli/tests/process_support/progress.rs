//! Exact stdout assertions allow phase durations and cache paths to vary.

use std::path::Path;

pub const RENDERING: &str = "Loading configuration…\nMokly cache: <directory>\nLoading configuration (<duration>)\nRendering catalogue…\n";

pub fn masked_stdout(stdout: &[u8]) -> String {
    let text = std::str::from_utf8(stdout).unwrap();
    let mut masked = String::new();
    for line in text.split_inclusive('\n') {
        if let Some((label, value)) = line
            .strip_suffix(")\n")
            .and_then(|line| line.rsplit_once(" ("))
            && duration(value)
        {
            masked.push_str(label);
            masked.push_str(" (<duration>)\n");
        } else if let Some(directory) = line
            .strip_prefix("Mokly cache: ")
            .and_then(|directory| directory.strip_suffix('\n'))
        {
            assert!(Path::new(directory).is_absolute(), "{line}");
            masked.push_str("Mokly cache: <directory>\n");
        } else {
            masked.push_str(line);
        }
    }
    masked
}

fn duration(value: &str) -> bool {
    if let Some(ms) = value.strip_suffix("ms") {
        return digits(ms);
    }
    let Some(seconds) = value.strip_suffix('s') else {
        return false;
    };
    if let Some((minutes, remainder)) = seconds.split_once("m ") {
        return digits(minutes) && remainder.len() == 2 && digits(remainder);
    }
    seconds
        .split_once('.')
        .is_some_and(|(whole, tenths)| digits(whole) && tenths.len() == 1 && digits(tenths))
}

fn digits(value: &str) -> bool {
    !value.is_empty() && value.bytes().all(|byte| byte.is_ascii_digit())
}
