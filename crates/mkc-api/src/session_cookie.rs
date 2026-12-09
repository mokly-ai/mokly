//! The `Set-Cookie` value of the session cookie for the admitted client origin.

use mkc_domain::client_origins::ClientOrigin;

/// Write the session cookie, `SameSite=None` for the desktop origin and `Lax` for the app.
pub(crate) fn cookie(credential: &str, max_age: i64, client: ClientOrigin) -> String {
    let same_site = match client {
        ClientOrigin::App => "Lax",
        ClientOrigin::Desktop => "None",
    };
    format!(
        "mkc_session={credential}; Path=/; Secure; HttpOnly; SameSite={same_site}; Max-Age={max_age}"
    )
}
