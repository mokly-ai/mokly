//! The rule for a URL host that names the computer itself, which login, publish, and connect share.

use url::Host;

/// Whether a URL host is `localhost`, an address in `127.0.0.0/8`, or `::1`.
///
/// The rule reads only the host and makes no DNS lookup.
pub fn is_loopback(host: Host<&str>) -> bool {
    match host {
        Host::Domain(name) => name == "localhost",
        Host::Ipv4(ip) => ip.is_loopback(),
        Host::Ipv6(ip) => ip.is_loopback(),
    }
}
