//! Print the OAuth client fixture that the API and app share.

fn main() -> serde_json::Result<()> {
    println!("{}", mkc_auth::oauth_clients::generate_fixture()?);
    Ok(())
}
