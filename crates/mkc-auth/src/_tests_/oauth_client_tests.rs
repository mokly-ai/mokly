//! The committed approval fixture represents the server's registrations.

use super::known_clients;

#[test]
fn approval_fixture_matches_registered_clients() -> serde_json::Result<()> {
    let generated = serde_json::to_string_pretty(known_clients())?;
    assert_eq!(
        format!("{generated}\n"),
        include_str!("../oauth_clients.json")
    );
    Ok(())
}
