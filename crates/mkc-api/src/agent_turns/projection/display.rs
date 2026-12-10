//! Display labels for runner paths and branch names.

/// Show the runner's display copy when it provides one.
pub(crate) fn display_value(real: String, display: Option<String>) -> String {
    display.unwrap_or(real)
}
