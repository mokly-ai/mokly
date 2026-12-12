//! Print the registered OAuth clients for the approval page fixture.

fn main() -> serde_json::Result<()> {
    let json = serde_json::to_string_pretty(mkc_auth::oauth_clients::known_clients())?;
    println!("{json}");
    Ok(())
}
