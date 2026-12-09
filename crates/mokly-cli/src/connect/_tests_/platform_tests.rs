//! Check the platform names used in an exchange.

use mokly_link::wire::exchange::Platform;

use super::platform;

#[test]
fn connect_maps_only_the_protocol_platforms() {
    assert_eq!(platform("linux"), Some(Platform::Linux));
    assert_eq!(platform("macos"), Some(Platform::Macos));
    assert_eq!(platform("windows"), None);
    assert_eq!(platform("freebsd"), None);
}
