//! Platform names that the exchange protocol accepts.

use mokly_link::wire::exchange::Platform;

/// Map an operating system name to the exchange platform.
pub fn platform(os: &str) -> Option<Platform> {
    match os {
        "linux" => Some(Platform::Linux),
        "macos" => Some(Platform::Macos),
        _ => None,
    }
}

#[cfg(test)]
#[path = "_tests_/platform_tests.rs"]
mod platform_tests;
