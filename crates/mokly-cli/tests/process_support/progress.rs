//! Exact stdout assertions allow the measured phase durations to vary.

pub const RENDERING: &str =
    "Loading configuration…\nLoading configuration (<duration>)\nRendering catalogue…\n";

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
