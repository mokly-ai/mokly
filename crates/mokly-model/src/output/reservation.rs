//! The names of the reservation folder that a build keeps beside its output.

/// The folder with the reservations of every build beside one output.
pub const NAMESPACE: &str = ".mokly-export-reservations";

/// The private name under which one build makes the folder before it moves it into place.
pub fn private_name(process: u32, number: u64) -> String {
    format!("{NAMESPACE}-{process}-{number}")
}

/// Whether a folder name is that of the reservation folder, or a private name of it.
pub fn is_reservation_name(name: &str) -> bool {
    name == NAMESPACE || is_private_name(name)
}

/// Whether a folder name has the exact form of [`private_name`].
pub fn is_private_name(name: &str) -> bool {
    let digits = |text: &str| !text.is_empty() && text.bytes().all(|byte| byte.is_ascii_digit());
    name.strip_prefix(NAMESPACE)
        .and_then(|rest| rest.strip_prefix('-')?.split_once('-'))
        .is_some_and(|(process, number)| digits(process) && digits(number))
}
